package com.gymsynk.checkin

import com.gymsynk.checkin.dto.CheckInOtpRequestResponse
import com.gymsynk.checkin.dto.CheckInResponse
import com.gymsynk.checkin.entity.CheckIn
import com.gymsynk.checkin.repository.CheckInRepository
import com.gymsynk.common.email.EmailService
import com.gymsynk.common.exception.BusinessException
import com.gymsynk.common.exception.ErrorCodes
import com.gymsynk.location.repository.OperatingHoursRepository
import com.gymsynk.member.entity.User
import com.gymsynk.member.entity.UserRole
import com.gymsynk.member.repository.UserRepository
import com.gymsynk.membership.entity.Membership
import com.gymsynk.membership.repository.MembershipRepository
import org.springframework.data.redis.core.StringRedisTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.security.SecureRandom
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.UUID

@Service
class CheckInService(
    private val qrTokenService: QrTokenService,
    private val userRepository: UserRepository,
    private val membershipRepository: MembershipRepository,
    private val checkInRepository: CheckInRepository,
    private val operatingHoursRepository: OperatingHoursRepository,
    private val emailService: EmailService,
    private val redis: StringRedisTemplate,
) {
    private val rng = SecureRandom()

    @Transactional
    fun validateQrAndRecord(token: String, cashierOrgId: UUID, locationId: UUID): CheckInResponse {
        // 1. Consume token — atomic GETDEL, single-use guaranteed
        val userId = qrTokenService.validateAndConsume(token)
            ?: throw BusinessException(ErrorCodes.TOKEN_INVALID, "QR token is invalid or expired", 422)

        val member = loadMemberForOrg(userId, cashierOrgId, "Cross-gym QR not allowed")
        return performMemberCheckIn(member, locationId, "QR_SCAN")
    }

    @Transactional
    fun selfCheckIn(userId: UUID, deskTokenOrUrl: String): CheckInResponse {
        val (deskOrgId, locationId) = qrTokenService.resolveDeskToken(deskTokenOrUrl)
            ?: throw BusinessException(ErrorCodes.TOKEN_INVALID, "Desk QR code is invalid or expired", 422)

        val member = loadMemberForOrg(userId, deskOrgId, "This QR code belongs to a different gym")
        return performMemberCheckIn(member, locationId, "QR_SCAN")
    }

    @Transactional(readOnly = true)
    fun requestCheckInOtp(cashierOrgId: UUID, identifier: String): CheckInOtpRequestResponse {
        val clean = identifier.trim()
        val member = userRepository.findByMemberNumber(clean.uppercase()).orElse(null)
            ?: userRepository.findByEmailIgnoreCase(clean.lowercase()).orElseThrow {
                BusinessException(ErrorCodes.MEMBER_NOT_FOUND, "Member not found", 404)
            }

        if (member.org.id != cashierOrgId || member.role != UserRole.MEMBER) {
            throw BusinessException(ErrorCodes.MEMBER_NOT_FOUND, "Member not found", 404)
        }

        val email = member.email?.takeIf { it.isNotBlank() }
            ?: throw BusinessException("NO_EMAIL", "Member has no email address on file for OTP check-in", 422)

        val code = "%06d".format(rng.nextInt(1_000_000))
        redis.opsForValue().set("checkin_otp:${member.id}", code, Duration.ofMinutes(5))
        emailService.sendCheckInOtp(email, "${member.firstName} ${member.lastName}", code, 5)

        return CheckInOtpRequestResponse(
            memberId = member.id,
            memberName = "${member.firstName} ${member.lastName}",
            memberNumber = member.memberNumber ?: "",
            maskedEmail = maskEmail(email),
        )
    }

    @Transactional
    fun verifyCheckInOtp(cashierOrgId: UUID, memberId: UUID, locationId: UUID, code: String): CheckInResponse {
        val key = "checkin_otp:$memberId"
        val stored = redis.opsForValue().get(key)
            ?: throw BusinessException(ErrorCodes.TOKEN_EXPIRED, "Check-in OTP expired or not requested", 401)

        if (stored != code.trim()) {
            throw BusinessException(ErrorCodes.TOKEN_INVALID, "Invalid check-in OTP", 401)
        }
        redis.delete(key)

        val member = loadMemberForOrg(memberId, cashierOrgId, "Cross-gym check-in not allowed")
        return performMemberCheckIn(member, locationId, "OTP")
    }

    private fun loadMemberForOrg(userId: UUID, expectedOrgId: UUID, crossOrgMessage: String): User {
        val member = userRepository.findById(userId).orElseThrow {
            BusinessException(ErrorCodes.MEMBER_NOT_FOUND, "Member not found", 404)
        }
        if (member.org.id != expectedOrgId) {
            throw BusinessException(ErrorCodes.UNAUTHORIZED, crossOrgMessage, 403)
        }
        return member
    }

    private fun performMemberCheckIn(member: User, locationId: UUID, method: String): CheckInResponse {
        // Load active membership
        val membership = membershipRepository.findActiveByUserAndLocation(member.id, locationId)
            ?: return writeAndBroadcast(member, null, locationId, "EXPIRED_PLAN", method, null, null)

        // Check expiry
        val orgTz = ZoneId.of(member.org.timezone)
        val today = LocalDate.now(orgTz)
        if (membership.endDate.isBefore(today)) {
            return writeAndBroadcast(member, membership, locationId, "EXPIRED_PLAN", method, null, null)
        }

        // Compute current session from operating hours
        val session = computeSession(locationId, LocalTime.now(orgTz))
            ?: throw BusinessException(ErrorCodes.WRONG_SESSION, "Outside operating hours", 422)

        // Validate plan allows this session and day
        if (!membership.plan.allowedSessions.contains(session)) {
            throw BusinessException(ErrorCodes.WRONG_SESSION, "Plan not valid for $session", 422)
        }
        if (!membership.plan.allowedDays.contains(today.dayOfWeek.value % 7)) {
            throw BusinessException(ErrorCodes.WRONG_DAY, "Plan not valid today", 422)
        }

        // Duplicate check — same user, location, session, day
        if (checkInRepository.existsByUserIdAndLocationIdAndSessionTypeAndDate(member.id, locationId, session, today)) {
            throw BusinessException(ErrorCodes.ALREADY_CHECKED_IN, "Already checked in for $session", 422)
        }

        return writeAndBroadcast(member, membership, locationId, "VALID", method, session, null)
    }

    private fun maskEmail(email: String): String {
        val parts = email.split("@")
        if (parts.size != 2) return "***"
        val local = parts[0]
        val maskedLocal = if (local.length <= 2) "${local.first()}*" else "${local.take(2)}***"
        return "$maskedLocal@${parts[1]}"
    }

    @Transactional
    fun manualCheckIn(memberId: UUID, locationId: UUID, cashierOrgId: UUID, overrideReason: String? = null): CheckInResponse {
        val member = userRepository.findById(memberId).orElseThrow {
            BusinessException(ErrorCodes.MEMBER_NOT_FOUND, "Member not found", 404)
        }

        if (member.org.id != cashierOrgId)
            throw BusinessException(ErrorCodes.UNAUTHORIZED, "Cross-gym check-in not allowed", 403)

        val membership = membershipRepository.findActiveByUserAndLocation(memberId, locationId)
        val status = when {
            overrideReason != null -> "OVERRIDE"
            membership == null     -> "EXPIRED_PLAN"
            else                   -> "VALID"
        }
        return writeAndBroadcast(member, membership, locationId, status, "MANUAL", null, overrideReason)
    }

    private fun writeAndBroadcast(
        member: User,
        membership: Membership?,
        locationId: UUID,
        status: String,
        method: String,
        session: String?,
        overrideReason: String?,
    ): CheckInResponse {
        val checkIn = checkInRepository.save(
            CheckIn(
                userId        = member.id,
                membershipId  = membership?.id,
                locationId    = locationId,
                orgId         = member.org.id,
                sessionType   = session ?: "MORNING",
                checkInMethod = method,
                status        = status,
                overrideReason = overrideReason,
                checkInTime   = Instant.now(),
            )
        )
        val event = """{"checkInId":"${checkIn.id}","memberId":"${member.id}","name":"${member.firstName} ${member.lastName}","memberNumber":"${member.memberNumber}","status":"$status","session":"${session ?: ""}","method":"$method"}"""
        redis.convertAndSend("checkin:${member.org.id}", event)
        return CheckInResponse(
            checkInId    = checkIn.id,
            memberId     = member.id,
            memberName   = "${member.firstName} ${member.lastName}",
            memberNumber = member.memberNumber ?: "",
            planName     = membership?.plan?.name ?: "Unknown",
            session      = session ?: "",
            status       = status,
        )
    }

    private fun computeSession(locationId: UUID, time: LocalTime): String? {
        val hours = operatingHoursRepository.findByLocationId(locationId)
        return when {
            hours.any { it.sessionType == "MORNING" && time >= it.openTime && time < it.closeTime } -> "MORNING"
            hours.any { it.sessionType == "EVENING" && time >= it.openTime && time < it.closeTime } -> "EVENING"
            else -> null
        }
    }
}
