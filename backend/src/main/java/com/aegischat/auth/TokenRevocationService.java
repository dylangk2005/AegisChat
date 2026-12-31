package com.aegischat.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

/**
 * Lưu mốc thời gian đổi/đặt lại mật khẩu trên Redis để thu hồi tức thì mọi Access/Refresh JWT cũ.
 */
@Slf4j
@Service
public class TokenRevocationService {

    private static final String KEY_PWD_CHANGED_PREFIX = "aegis:auth:pwd-changed:";
    private static final Duration REVOCATION_TTL = Duration.ofDays(31);

    private final StringRedisTemplate redisTemplate;

    public TokenRevocationService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    public void markPasswordChanged(UUID userId, Instant changedAt) {
        if (userId == null || changedAt == null || redisTemplate == null) {
            return;
        }
        try {
            redisTemplate.opsForValue().set(
                    KEY_PWD_CHANGED_PREFIX + userId,
                    String.valueOf(changedAt.toEpochMilli()),
                    REVOCATION_TTL
            );
        } catch (Exception ex) {
            log.warn("Unable to write password revocation marker for user {}: {}", userId, ex.getMessage());
        }
    }

    public boolean isTokenRevoked(UUID userId, long tokenIssuedAtMs) {
        if (userId == null || redisTemplate == null) {
            return false;
        }
        try {
            String raw = redisTemplate.opsForValue().get(KEY_PWD_CHANGED_PREFIX + userId);
            if (raw == null || raw.isBlank()) {
                return false;
            }
            long revokedAtMs = Long.parseLong(raw.trim());
            return tokenIssuedAtMs < revokedAtMs;
        } catch (Exception ex) {
            log.warn("Unable to check password revocation marker for user {}: {}", userId, ex.getMessage());
            return false;
        }
    }
}
