package com.aegischat.admin;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountStatus;
import com.aegischat.common.enums.Role;
import com.aegischat.common.exception.ApiException;
import com.aegischat.trust.TrustScoreService;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nghiệp vụ quản trị người dùng dành cho Admin: điều chỉnh điểm uy tín, khóa tạm/vĩnh viễn và mở khóa tài khoản.
 *
 * <p>Tác động phụ: cập nhật bảng {@code users} và ghi {@code audit_logs}.
 */
@Slf4j
@RequiredArgsConstructor
@Service
public class AdminUserService {

    private final UserRepository userRepository;
    private final TrustScoreService trustScoreService;
    private final AuditLogService auditLogService;

    /**
     * Điều chỉnh thủ công {@code trustScore} của người dùng và tùy chọn gỡ hạn chế media.
     */
    @Transactional
    public Map<String, Object> adjustTrustScore(
            UUID adminId,
            Role adminRole,
            UUID targetUserId,
            int newTrustScore,
            boolean liftMediaRestriction,
            String reason
    ) {
        var scoreLog = trustScoreService.adjustScoreManually(targetUserId, newTrustScore, liftMediaRestriction);
        auditLogService.record(
                adminId,
                adminRole,
                "ADJUST_TRUST_SCORE",
                targetUserId.toString(),
                Map.of("newTrustScore", scoreLog.getScoreAfter(), "reason", reason != null ? reason : "")
        );
        log.info("Admin {} adjusted trustScore userId={} -> {}", adminId, targetUserId, scoreLog.getScoreAfter());
        return Map.of("userId", targetUserId, "trustScore", scoreLog.getScoreAfter());
    }

    /**
     * Khóa tài khoản tạm thời (khi {@code durationHours != null}) hoặc vĩnh viễn ({@code BANNED}).
     *
     * @throws ApiException 404 nếu không tìm thấy tài khoản mục tiêu
     */
    @Transactional
    public Map<String, Object> banUser(
            UUID adminId,
            Role adminRole,
            UUID targetUserId,
            Integer durationHours,
            String reason
    ) {
        UserEntity user = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));

        if (durationHours == null) {
            user.setAccountStatus(AccountStatus.BANNED);
            user.setBannedUntil(null);
        } else {
            user.setAccountStatus(AccountStatus.TEMP_BANNED);
            user.setBannedUntil(Instant.now().plus(durationHours, ChronoUnit.HOURS));
        }
        user.setBanReason(reason);
        userRepository.save(user);

        auditLogService.record(
                adminId,
                adminRole,
                "BAN_USER",
                targetUserId.toString(),
                Map.of("status", user.getAccountStatus().name(), "reason", reason != null ? reason : "")
        );
        return Map.of("userId", targetUserId, "accountStatus", user.getAccountStatus());
    }

    /**
     * Mở khóa tài khoản và đảm bảo {@code trustScore >= 20} để người dùng không bị khóa lại ngay lập tức.
     *
     * @throws ApiException 404 nếu không tìm thấy tài khoản mục tiêu
     */
    @Transactional
    public Map<String, Object> unbanUser(
            UUID adminId,
            Role adminRole,
            UUID targetUserId,
            String reason
    ) {
        UserEntity user = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));

        if (user.getTrustScore() < 20) {
            user.setTrustScore(20);
        }
        user.setBannedUntil(null);
        user.setBanReason(null);
        user.setAccountStatus(AccountStatus.MONITORED);
        TrustScoreService.recomputeAccountStatus(user);
        userRepository.save(user);

        auditLogService.record(
                adminId,
                adminRole,
                "UNBAN_USER",
                targetUserId.toString(),
                Map.of("reason", reason != null ? reason : "")
        );
        return Map.of("userId", targetUserId, "trustScore", user.getTrustScore(), "accountStatus", user.getAccountStatus());
    }
}
