package com.gymsynk.payment.gateway

import com.gymsynk.common.exception.BusinessException
import com.gymsynk.organization.dto.GatewayTestResponse
import com.gymsynk.organization.dto.PaymentGatewayConfig
import org.springframework.stereotype.Service
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration

@Service
class PaymentGatewayService {

    private val httpClient: HttpClient = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(8))
        .build()

    fun validateConfig(config: PaymentGatewayConfig) {
        when (config.provider.uppercase()) {
            "PAYSTACK" -> {
                if (config.publicKey.isNullOrBlank() || config.secretKey.isNullOrBlank()) {
                    throw BusinessException("INVALID_GATEWAY_CONFIG", "Paystack requires both Public Key and Secret Key", 400)
                }
            }
            "FLUTTERWAVE" -> {
                if (config.publicKey.isNullOrBlank() || config.secretKey.isNullOrBlank()) {
                    throw BusinessException("INVALID_GATEWAY_CONFIG", "Flutterwave requires both Public Key and Secret Key", 400)
                }
            }
            "LEMONSQUEEZY" -> {
                if (config.secretKey.isNullOrBlank() || config.storeId.isNullOrBlank()) {
                    throw BusinessException("INVALID_GATEWAY_CONFIG", "LemonSqueezy requires both API Key and Store ID", 400)
                }
            }
            else -> throw BusinessException("INVALID_GATEWAY_CONFIG", "Unsupported gateway provider: ${config.provider}", 400)
        }
    }

    fun testConnection(config: PaymentGatewayConfig): GatewayTestResponse {
        validateConfig(config)
        val provider = config.provider.uppercase()
        val secret = config.secretKey!!.trim()

        return runCatching {
            val requestBuilder = HttpRequest.newBuilder().timeout(Duration.ofSeconds(8))
            when (provider) {
                "PAYSTACK" -> {
                    requestBuilder
                        .uri(URI.create("https://api.paystack.co/bank?perPage=1"))
                        .header("Authorization", "Bearer $secret")
                        .GET()
                }
                "FLUTTERWAVE" -> {
                    requestBuilder
                        .uri(URI.create("https://api.flutterwave.com/v3/balances"))
                        .header("Authorization", "Bearer $secret")
                        .GET()
                }
                "LEMONSQUEEZY" -> {
                    val storeId = config.storeId!!.trim()
                    requestBuilder
                        .uri(URI.create("https://api.lemonsqueezy.com/v1/stores/$storeId"))
                        .header("Authorization", "Bearer $secret")
                        .header("Accept", "application/vnd.api+json")
                        .GET()
                }
                else -> throw IllegalArgumentException("Unsupported provider")
            }

            val response = httpClient.send(requestBuilder.build(), HttpResponse.BodyHandlers.ofString())
            if (response.statusCode() in 200..299) {
                GatewayTestResponse(
                    success = true,
                    provider = provider,
                    message = "$provider credentials verified successfully.",
                )
            } else {
                val hint = when (response.statusCode()) {
                    401, 403 -> "Authentication failed (HTTP ${response.statusCode()}). Check your API / Secret key."
                    404 -> "Resource not found (HTTP 404). Check your Store ID or endpoint."
                    else -> "Gateway returned HTTP ${response.statusCode()}."
                }
                GatewayTestResponse(
                    success = false,
                    provider = provider,
                    message = hint,
                )
            }
        }.getOrElse { ex ->
            GatewayTestResponse(
                success = false,
                provider = provider,
                message = "Could not reach $provider API: ${ex.message ?: "network error"}",
            )
        }
    }
}
