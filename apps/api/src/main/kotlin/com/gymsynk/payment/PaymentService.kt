package com.gymsynk.payment

import com.gymsynk.common.email.EmailService
import com.gymsynk.common.exception.BusinessException
import com.gymsynk.common.exception.ErrorCodes
import com.gymsynk.location.repository.LocationRepository
import com.gymsynk.member.repository.UserRepository
import com.gymsynk.membership.repository.MembershipRepository
import com.gymsynk.organization.repository.OrganizationRepository
import com.gymsynk.payment.receipt.PdfReceiptGenerator
import com.gymsynk.payment.repository.PaymentRepository
import com.gymsynk.payment.strategy.PaymentRequest
import com.gymsynk.payment.strategy.PaymentResult
import com.gymsynk.payment.strategy.PaymentStrategy
import org.slf4j.LoggerFactory
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.text.DecimalFormat
import java.util.UUID

@Service
class PaymentService(
    private val paymentStrategy: PaymentStrategy,
    private val paymentRepository: PaymentRepository,
    private val orgRepository: OrganizationRepository,
    private val locationRepository: LocationRepository,
    private val userRepository: UserRepository,
    private val membershipRepository: MembershipRepository,
    private val pdfReceiptGenerator: PdfReceiptGenerator,
    private val emailService: EmailService,
) {
    private val log = LoggerFactory.getLogger(PaymentService::class.java)

    fun collectCashPayment(request: PaymentRequest): PaymentResult {
        val result = paymentStrategy.processPayment(request)

        val org = orgRepository.findById(request.orgId).orElse(null) ?: return result
        if (org.paymentMode == "TRACK_AND_RECEIPT" || org.paymentMode == "FULL_PROCESSING") {
            val payment = paymentRepository.findById(result.paymentId).orElse(null) ?: return result
            val member = userRepository.findById(request.userId).orElse(null) ?: return result
            val membership = membershipRepository.findById(request.membershipId).orElse(null) ?: return result

            val email = member.email?.takeIf { it.isNotBlank() }
            if (email == null) {
                log.warn("Skipping receipt email for payment {} — member {} has no email", payment.id, member.id)
                return result
            }
            val location = locationRepository.findById(membership.locationId).orElse(null)
            runCatching {
                val pdfBytes = pdfReceiptGenerator.generate(org, location, member, membership, payment)
                val receiptNo = pdfReceiptGenerator.receiptNumber(org, payment)
                val amountDisplay = "${payment.currency} ${DecimalFormat("#,##0.00").format(payment.amount)}"

                emailService.sendPaymentReceipt(
                    toEmail = email,
                    orgName = org.name,
                    memberName = "${member.firstName} ${member.lastName}",
                    receiptNumber = receiptNo,
                    amountDisplay = amountDisplay,
                    planName = membership.plan.name,
                    pdfBytes = pdfBytes,
                )
            }.onFailure { ex ->
                log.error("Failed to generate/send receipt for payment {}: {}", payment.id, ex.message, ex)
            }
        } else {
            log.info("Skipping receipt email for payment {} — org {} paymentMode is {}", result.paymentId, org.id, org.paymentMode)
        }

        return result
    }

    @Transactional(readOnly = true)
    fun generateReceiptPdf(orgId: UUID, paymentId: UUID): Pair<String, ByteArray> {
        val payment = paymentRepository.findById(paymentId).orElseThrow {
            BusinessException(ErrorCodes.MEMBER_NOT_FOUND, "Payment not found", 404)
        }
        if (payment.orgId != orgId) {
            throw BusinessException(ErrorCodes.UNAUTHORIZED, "Cross-gym access not allowed", 403)
        }
        val org = orgRepository.findById(orgId).orElseThrow {
            BusinessException(ErrorCodes.UNAUTHORIZED, "Organization not found", 404)
        }
        val member = userRepository.findById(payment.userId).orElseThrow {
            BusinessException(ErrorCodes.MEMBER_NOT_FOUND, "Member not found", 404)
        }
        val membership = membershipRepository.findById(payment.membershipId).orElseThrow {
            BusinessException(ErrorCodes.MEMBER_NOT_FOUND, "Membership not found", 404)
        }
        val location = locationRepository.findById(membership.locationId).orElse(null)
        val receiptNo = pdfReceiptGenerator.receiptNumber(org, payment)
        return receiptNo to pdfReceiptGenerator.generate(org, location, member, membership, payment)
    }
}
