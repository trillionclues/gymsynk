
package com.gymsynk.checkin

import org.springframework.beans.factory.annotation.Value
import org.springframework.data.redis.core.StringRedisTemplate
import org.springframework.stereotype.Service
import java.security.SecureRandom
import java.time.Duration
import java.util.UUID

@Service
class QrTokenService(
    private val redis: StringRedisTemplate,
    @Value("\${app.qr.token-ttl-seconds}") private val ttlSeconds: Long,
) {
    private val rng = SecureRandom()

    fun generateToken(userId: UUID): String {
        val bytes = ByteArray(32).also { rng.nextBytes(it) }
        val token = bytes.joinToString("") { "%02x".format(it) }   // 64-char hex, no PII
        redis.opsForValue().set("qr:$token", userId.toString(), Duration.ofSeconds(ttlSeconds))
        return token
    }

    /**
     * Atomically gets and deletes the token in one Redis command.
     * If two cashiers scan simultaneously, only one gets the userId — the other gets null.
     */
    fun validateAndConsume(token: String): UUID? =
        redis.opsForValue().getAndDelete("qr:$token")
            ?.let { runCatching { UUID.fromString(it) }.getOrNull() }

    /**
     * Generates a rotating location-scoped desk QR token (multi-member readable during TTL).
     */
    fun generateDeskToken(orgId: UUID, locationId: UUID): String {
        val bytes = ByteArray(24).also { rng.nextBytes(it) }
        val token = bytes.joinToString("") { "%02x".format(it) }
        redis.opsForValue().set("desk_qr:$token", "$orgId:$locationId", Duration.ofSeconds(ttlSeconds))
        return token
    }

    /**
     * Resolves a desk QR token (or URL containing ?t=<token>) without consuming it,
     * so multiple members can scan the desk QR while duplicate check-in rules prevent abuse.
     */
    fun resolveDeskToken(tokenOrUrl: String): Pair<UUID, UUID>? {
        val raw = extractTokenParam(tokenOrUrl.trim())
        val value = redis.opsForValue().get("desk_qr:$raw") ?: return null
        val parts = value.split(":")
        if (parts.size != 2) return null
        return runCatching { UUID.fromString(parts[0]) to UUID.fromString(parts[1]) }.getOrNull()
    }

    private fun extractTokenParam(input: String): String {
        val idx = input.indexOf("t=")
        if (idx == -1) return input
        return input.substring(idx + 2).substringBefore("&").trim()
    }
}