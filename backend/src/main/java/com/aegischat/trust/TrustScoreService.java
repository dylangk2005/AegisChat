package com.aegischat.trust;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.entity.TrustScoreLogEntity;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountStatus;
import com.aegischat.common.enums.TrustLogStatus;
import com.aegischat.common.enums.TrustReasonType;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Động cơ tính điểm uy tín TrustScore (0..100) răn đe lũy tiến trong 24 giờ (F02, L1-01).
 *
 * <p>Quy tắc phạt/thưởng: vi phạm AI chặn tự động trong 24h ({@code -15 / -25 / -30 / -30 -> 0 TEMP_BANNED 24h});
 * Admin xác nhận vi phạm ({@code -25}); bác bỏ khiếu nại ({@code -10}); khiếu nại đúng hoàn 100%; hồi phục {@code +5}/tuần.
 */
@Slf4j
@RequiredArgsConstructor
@Service
public class TrustScoreService {

    private static final int[] ESCALATION_24H_PENALTIES = {-15, -25, -30, -30};
    private static final int ADMIN_VIOLATION_PENALTY = -25;
    private static final int APPEAL_REJECTED_PENALTY = -10;

    private final UserRepository userRepository;
    private final TrustScoreLogRepository logRepository;

    /**
     * Trừ điểm lũy tiến theo số lần bị AI chặn trong 24 giờ gần nhất ({@code -15 / -25 / -30 / -30}).
     */
    @Transactional
    public TrustScoreLogEntity applyAutoBlockedPenalty(
            UUID userId,
            UUID roomId,
            String mongoMessageId,
            String predictedLabel
    ) {
        Instant windowStart = Instant.now().minus(24, ChronoUnit.HOURS);
        long count24h = logRepository.countByUserIdAndReasonTypeAndLogStatusAndCreatedAtAfter(
                userId, TrustReasonType.AUTO_BLOCKED, TrustLogStatus.APPLIED, windowStart
        );
        int idx = (int) Math.min(count24h, ESCALATION_24H_PENALTIES.length - 1);
        int delta = ESCALATION_24H_PENALTIES[idx];
        return applyDelta(userId, roomId, mongoMessageId, TrustReasonType.AUTO_BLOCKED, predictedLabel, delta);
    }

    @Transactional
    public TrustScoreLogEntity applyAdminConfirmedViolation(UUID userId, UUID roomId, String mongoMessageId, String label) {
        return applyDelta(userId, roomId, mongoMessageId, TrustReasonType.ADMIN_CONFIRMED_VIOLATION, label, ADMIN_VIOLATION_PENALTY);
    }

    @Transactional
    public TrustScoreLogEntity applyAppealRejected(UUID userId, UUID roomId, String mongoMessageId, String label) {
        return applyDelta(userId, roomId, mongoMessageId, TrustReasonType.APPEAL_REJECTED, label, APPEAL_REJECTED_PENALTY);
    }

    @Transactional
    public int refundPenaltyForMessage(UUID userId, UUID roomId, String mongoMessageId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));

        List<TrustScoreLogEntity> appliedLogs = logRepository.findByUserIdAndMongoMessageIdAndLogStatus(
                userId, mongoMessageId, TrustLogStatus.APPLIED
        );
        int refundedTotal = 0;
        for (TrustScoreLogEntity log : appliedLogs) {
            if (log.getDeltaScore() < 0) {
                log.setLogStatus(TrustLogStatus.REFUNDED);
                logRepository.save(log);
                refundedTotal += Math.abs(log.getDeltaScore());
            }
        }
        if (refundedTotal == 0) {
            return 0;
        }

        int newScore = clampScore(user.getTrustScore() + refundedTotal);
        user.setTrustScore(newScore);
        if (newScore >= 20 && user.getAccountStatus() == AccountStatus.TEMP_BANNED) {
            user.setBannedUntil(null);
            user.setBanReason(null);
        }
        if (newScore >= 20) {
            user.setMediaRestrictedUntil(null);
        }
        recomputeAccountStatus(user);
        userRepository.save(user);

        TrustScoreLogEntity refundLog = new TrustScoreLogEntity();
        refundLog.setUserId(userId);
        refundLog.setRoomId(roomId);
        refundLog.setMongoMessageId(mongoMessageId);
        refundLog.setReasonType(TrustReasonType.APPEAL_APPROVED);
        refundLog.setPredictedLabel("Safe");
        refundLog.setDeltaScore(refundedTotal);
        refundLog.setScoreAfter(newScore);
        refundLog.setLogStatus(TrustLogStatus.APPLIED);
        logRepository.save(refundLog);

        return refundedTotal;
    }

    @Transactional
    public TrustScoreLogEntity adjustScoreManually(UUID userId, int newTrustScore, boolean liftMediaRestriction) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));
        int clamped = clampScore(newTrustScore);
        int delta = clamped - user.getTrustScore();
        user.setTrustScore(clamped);
        if (liftMediaRestriction || clamped >= 20) {
            user.setMediaRestrictedUntil(null);
        }
        recomputeAccountStatus(user);
        userRepository.save(user);

        TrustScoreLogEntity log = new TrustScoreLogEntity();
        log.setUserId(userId);
        log.setReasonType(TrustReasonType.ADMIN_ADJUST);
        log.setDeltaScore(delta);
        log.setScoreAfter(clamped);
        log.setLogStatus(TrustLogStatus.APPLIED);
        return logRepository.save(log);
    }

    @Transactional
    public int runWeeklyRecovery() {
        Instant sevenDaysAgo = Instant.now().minus(7, ChronoUnit.DAYS);
        int updated = 0;
        for (UserEntity user : userRepository.findAll()) {
            if (!user.isActive() || user.getTrustScore() >= 100 || user.getAccountStatus() == AccountStatus.BANNED || user.getAccountStatus() == AccountStatus.TEMP_BANNED) {
                continue;
            }
            long recentViolations = logRepository.countByUserIdAndLogStatusAndDeltaScoreLessThanAndCreatedAtAfter(
                    user.getId(), TrustLogStatus.APPLIED, 0, sevenDaysAgo
            );
            if (recentViolations == 0) {
                int newScore = clampScore(user.getTrustScore() + 5);
                user.setTrustScore(newScore);
                recomputeAccountStatus(user);
                userRepository.save(user);

                TrustScoreLogEntity log = new TrustScoreLogEntity();
                log.setUserId(user.getId());
                log.setReasonType(TrustReasonType.WEEKLY_RECOVERY);
                log.setDeltaScore(5);
                log.setScoreAfter(newScore);
                log.setLogStatus(TrustLogStatus.APPLIED);
                logRepository.save(log);
                updated++;
            }
        }
        return updated;
    }

    private TrustScoreLogEntity applyDelta(
            UUID userId,
            UUID roomId,
            String mongoMessageId,
            TrustReasonType reasonType,
            String predictedLabel,
            int delta
    ) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));
        int newScore = clampScore(user.getTrustScore() + delta);
        user.setTrustScore(newScore);

        Instant now = Instant.now();
        if (newScore == 0) {
            user.setAccountStatus(AccountStatus.TEMP_BANNED);
            user.setBannedUntil(now.plus(24, ChronoUnit.HOURS));
            user.setBanReason("Trust score reached 0 after repeated violations.");
        } else if (newScore < 20) {
            user.setAccountStatus(AccountStatus.MEDIA_RESTRICTED);
            user.setMediaRestrictedUntil(now.plus(24, ChronoUnit.HOURS));
        } else {
            recomputeAccountStatus(user);
        }
        userRepository.save(user);

        TrustScoreLogEntity log = new TrustScoreLogEntity();
        log.setUserId(userId);
        log.setRoomId(roomId);
        log.setMongoMessageId(mongoMessageId);
        log.setReasonType(reasonType);
        log.setPredictedLabel(predictedLabel);
        log.setDeltaScore(delta);
        log.setScoreAfter(newScore);
        log.setLogStatus(TrustLogStatus.APPLIED);
        return logRepository.save(log);
    }

    public static void recomputeAccountStatus(UserEntity user) {
        if (user.getAccountStatus() == AccountStatus.BANNED) {
            return;
        }
        int s = user.getTrustScore();
        if (s == 0) {
            user.setAccountStatus(AccountStatus.TEMP_BANNED);
        } else if (s < 20) {
            user.setAccountStatus(AccountStatus.MEDIA_RESTRICTED);
        } else if (s < 50) {
            user.setAccountStatus(AccountStatus.MONITORED);
        } else if (s < 80) {
            user.setAccountStatus(AccountStatus.WARNED);
        } else {
            user.setAccountStatus(AccountStatus.GOOD);
        }
    }

    public static int clampScore(int value) {
        return Math.max(0, Math.min(100, value));
    }
}
