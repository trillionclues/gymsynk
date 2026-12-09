package com.gymsynk.organization

import com.gymsynk.auth.requireAuthContext
import com.gymsynk.common.exception.BusinessException
import com.gymsynk.common.exception.ErrorCodes
import com.gymsynk.organization.dto.GatewayTestResponse
import com.gymsynk.organization.dto.PaymentGatewayConfig
import com.gymsynk.organization.repository.OrganizationRepository
import com.gymsynk.payment.gateway.PaymentGatewayService
import org.springframework.http.ResponseEntity
import org.springframework.security.access.prepost.PreAuthorize
import org.springframework.security.core.Authentication
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

data class OrganizationSummaryResponse(
    val id: UUID,
    val name: String,
    val slug: String,
    val defaultCurrency: String,
    val timezone: String,
    val paymentMode: String,
    val gatewayProvider: String? = null,
)

@RestController
@RequestMapping("/organization")
class OrganizationController(
    private val orgRepository: OrganizationRepository,
    private val paymentGatewayService: PaymentGatewayService,
) {
    @PostMapping("/gateway/test")
    @PreAuthorize("hasRole('ADMIN')")
    fun testGateway(@RequestBody config: PaymentGatewayConfig): ResponseEntity<GatewayTestResponse> =
        ResponseEntity.ok(paymentGatewayService.testConnection(config))
    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    fun getMyOrganization(auth: Authentication): ResponseEntity<OrganizationSummaryResponse> {
        val orgId = auth.requireAuthContext().orgId
        val org = orgRepository.findById(orgId).orElseThrow {
            BusinessException(ErrorCodes.UNAUTHORIZED, "Organization not found", 404)
        }
        return ResponseEntity.ok(
            OrganizationSummaryResponse(
                id = org.id,
                name = org.name,
                slug = org.slug,
                defaultCurrency = org.defaultCurrency,
                timezone = org.timezone,
                paymentMode = org.paymentMode,
                gatewayProvider = org.gatewayProvider,
            )
        )
    }
}
