package com.aegischat.config;

import com.aegischat.common.enums.Role;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * Lightweight HS256 JWT token issuer/verifier using JDK JCA + Jackson 3.
 */
@Component
public class JwtTokenProvider {

    private final byte[] secretBytes;
    private final long accessExpirationMs;
    private final long refreshExpirationMs;
    private final ObjectMapper objectMapper;

    public JwtTokenProvider(
            @Value("${aegis.jwt.secret}") String secret,
            @Value("${aegis.jwt.access-expiration-ms:900000}") long accessExpirationMs,
            @Value("${aegis.jwt.refresh-expiration-ms:604800000}") long refreshExpirationMs,
            ObjectMapper objectMapper
    ) {
        this.secretBytes = secret.getBytes(StandardCharsets.UTF_8);
        this.accessExpirationMs = accessExpirationMs;
        this.refreshExpirationMs = refreshExpirationMs;
        this.objectMapper = objectMapper;
    }

    public String generateAccessToken(UUID userId, String username, Role role) {
        return signToken(userId, username, role, "access", accessExpirationMs);
    }

    public String generateRefreshToken(UUID userId, String username, Role role) {
        return signToken(userId, username, role, "refresh", refreshExpirationMs);
    }

    public JwtClaims parseAndVerify(String token) {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("Empty JWT");
        }
        String[] parts = token.split("\\.");
        if (parts.length != 3) {
            throw new IllegalArgumentException("Malformed JWT");
        }
        String signingInput = parts[0] + "." + parts[1];
        byte[] expectedSig = hmacSha256(signingInput.getBytes(StandardCharsets.UTF_8));
        byte[] actualSig = Base64.getUrlDecoder().decode(parts[2]);
        if (!MessageDigest.isEqual(expectedSig, actualSig)) {
            throw new IllegalArgumentException("Invalid JWT signature");
        }

        byte[] payloadBytes = Base64.getUrlDecoder().decode(parts[1]);
        Map<String, Object> claims = objectMapper.readValue(payloadBytes, new TypeReference<>() {});
        long exp = ((Number) claims.get("exp")).longValue();
        if (Instant.now().getEpochSecond() >= exp) {
            throw new IllegalArgumentException("Expired JWT");
        }
        return new JwtClaims(
                UUID.fromString(String.valueOf(claims.get("sub"))),
                String.valueOf(claims.get("username")),
                Role.valueOf(String.valueOf(claims.get("role"))),
                String.valueOf(claims.get("type"))
        );
    }

    private String signToken(UUID userId, String username, Role role, String type, long ttlMs) {
        long nowSec = Instant.now().getEpochSecond();
        long expSec = nowSec + Math.max(1L, ttlMs / 1000L);
        String headerJson = "{\"alg\":\"HS256\",\"typ\":\"JWT\"}";
        Map<String, Object> payload = Map.of(
                "sub", userId.toString(),
                "username", username,
                "role", role.name(),
                "type", type,
                "iat", nowSec,
                "exp", expSec
        );
        String headerB64 = b64(headerJson.getBytes(StandardCharsets.UTF_8));
        String payloadB64 = b64(objectMapper.writeValueAsBytes(payload));
        String signingInput = headerB64 + "." + payloadB64;
        String sigB64 = b64(hmacSha256(signingInput.getBytes(StandardCharsets.UTF_8)));
        return signingInput + "." + sigB64;
    }

    private byte[] hmacSha256(byte[] data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secretBytes, "HmacSHA256"));
            return mac.doFinal(data);
        } catch (Exception ex) {
            throw new IllegalStateException("HMAC-SHA256 failure", ex);
        }
    }

    private static String b64(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public record JwtClaims(UUID userId, String username, Role role, String type) {}
}
