package com.gymsynk.payment

import com.gymsynk.auth.requireAuthContext
import com.gymsynk.payment.dto.PaymentPageResponse
import org.springframework.http.ContentDisposition
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.access.prepost.PreAuthorize
import org.springframework.security.core.Authentication
import org.springframework.web.bind.annotation.*
import java.util.UUID

@RestController
@RequestMapping("/payments")
class PaymentController(
    private val paymentQueryService: PaymentQueryService,
    private val paymentService: PaymentService,
) {

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'CASHIER')")
    fun listPayments(
        auth: Authentication,
        @RequestParam(defaultValue = "0") page: Int,
        @RequestParam(defaultValue = "20") size: Int,
        @RequestParam(required = false) status: String?,
    ): ResponseEntity<PaymentPageResponse> {
        val orgId = auth.requireAuthContext().orgId
        return ResponseEntity.ok(paymentQueryService.listPayments(orgId, page, size, status))
    }

    @GetMapping("/{id}/receipt")
    @PreAuthorize("hasAnyRole('ADMIN', 'CASHIER')")
    fun downloadReceipt(
        @PathVariable id: UUID,
        auth: Authentication,
    ): ResponseEntity<ByteArray> {
        val orgId = auth.requireAuthContext().orgId
        val (receiptNo, pdfBytes) = paymentService.generateReceiptPdf(orgId, id)
        val headers = HttpHeaders().apply {
            contentType = MediaType.APPLICATION_PDF
            contentDisposition = ContentDisposition.attachment().filename("$receiptNo.pdf").build()
        }
        return ResponseEntity.ok().headers(headers).body(pdfBytes)
    }
}
