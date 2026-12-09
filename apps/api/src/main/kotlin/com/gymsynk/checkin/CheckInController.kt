package com.gymsynk.checkin

import com.gymsynk.checkin.dto.*
import com.gymsynk.auth.requireAuthContext
import com.gymsynk.common.util.QrCodeGenerator
import jakarta.validation.Valid
import org.springframework.http.ResponseEntity
import org.springframework.security.access.prepost.PreAuthorize
import org.springframework.security.core.Authentication
import org.springframework.web.bind.annotation.*
import java.util.UUID

@RestController
@RequestMapping("/checkin")
class CheckInController(
    private val checkInService: CheckInService,
    private val qrTokenService: QrTokenService,
    private val qrCodeGenerator: QrCodeGenerator,
) {
    @PostMapping("/qr-token")
    @PreAuthorize("hasRole('MEMBER')")
    fun generateQrToken(auth: Authentication): ResponseEntity<QrTokenResponse> {
        val userId  = UUID.fromString(auth.name)
        val token   = qrTokenService.generateToken(userId)
        val qrBytes = qrCodeGenerator.generate(token)
        val base64  = "data:image/png;base64,${java.util.Base64.getEncoder().encodeToString(qrBytes)}"
        return ResponseEntity.ok(QrTokenResponse(token, base64, 120))
    }

    @PostMapping("/validate")
    @PreAuthorize("hasAnyRole('CASHIER', 'ADMIN')")
    fun validateQr(@RequestBody @Valid req: QrValidateRequest, auth: Authentication): ResponseEntity<CheckInResponse> {
        val orgId = auth.requireAuthContext().orgId
        return ResponseEntity.ok(checkInService.validateQrAndRecord(req.token, orgId, req.locationId))
    }

    @GetMapping("/desk-qr")
    @PreAuthorize("hasAnyRole('CASHIER', 'ADMIN')")
    fun generateDeskQr(
        @RequestParam locationId: UUID,
        @RequestParam(required = false) origin: String?,
        auth: Authentication,
    ): ResponseEntity<DeskQrResponse> {
        val orgId = auth.requireAuthContext().orgId
        val token = qrTokenService.generateDeskToken(orgId, locationId)
        val cleanOrigin = origin?.trimEnd('/')?.takeIf { it.isNotBlank() }
        val qrContent = if (cleanOrigin != null) "$cleanOrigin/member/checkin?t=$token" else token
        val qrBytes = qrCodeGenerator.generate(qrContent)
        val base64 = "data:image/png;base64,${java.util.Base64.getEncoder().encodeToString(qrBytes)}"
        return ResponseEntity.ok(DeskQrResponse(token, qrContent, base64, 120))
    }

    @PostMapping("/self")
    @PreAuthorize("hasRole('MEMBER')")
    fun selfCheckIn(
        @RequestBody @Valid req: SelfCheckInRequest,
        auth: Authentication,
    ): ResponseEntity<CheckInResponse> {
        val userId = UUID.fromString(auth.name)
        return ResponseEntity.ok(checkInService.selfCheckIn(userId, req.token))
    }

    @PostMapping("/otp/request")
    @PreAuthorize("hasAnyRole('CASHIER', 'ADMIN')")
    fun requestCheckInOtp(
        @RequestBody @Valid req: CheckInOtpRequest,
        auth: Authentication,
    ): ResponseEntity<CheckInOtpRequestResponse> {
        val orgId = auth.requireAuthContext().orgId
        return ResponseEntity.ok(checkInService.requestCheckInOtp(orgId, req.identifier))
    }

    @PostMapping("/otp/verify")
    @PreAuthorize("hasAnyRole('CASHIER', 'ADMIN')")
    fun verifyCheckInOtp(
        @RequestBody @Valid req: CheckInOtpVerifyRequest,
        auth: Authentication,
    ): ResponseEntity<CheckInResponse> {
        val orgId = auth.requireAuthContext().orgId
        return ResponseEntity.ok(checkInService.verifyCheckInOtp(orgId, req.memberId, req.locationId, req.code))
    }

    @PostMapping("/manual")
    @PreAuthorize("hasAnyRole('CASHIER', 'ADMIN')")
    fun manualCheckIn(
        @RequestBody @Valid req: ManualCheckInRequest,
        @RequestHeader(value = "X-Override", required = false) override: Boolean?,
        auth: Authentication,
    ): ResponseEntity<CheckInResponse> {
        val orgId = auth.requireAuthContext().orgId
        val reason = if (override == true) req.overrideReason else null
        return ResponseEntity.ok(checkInService.manualCheckIn(req.memberId, req.locationId, orgId, reason))
    }
}
