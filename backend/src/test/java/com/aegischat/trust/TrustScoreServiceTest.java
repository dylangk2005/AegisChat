package com.aegischat.trust;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.entity.TrustScoreLogEntity;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountStatus;
import com.aegischat.common.enums.TrustLogStatus;
import com.aegischat.common.enums.TrustReasonType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class TrustScoreServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private TrustScoreLogRepository logRepository;

    private TrustScoreService trustScoreService;

    @BeforeEach
    void setUp() {
        trustScoreService = new TrustScoreService(userRepository, logRepository);
    }

    @Test
    void escalating24hPenaltiesHitTempBannedOnFourthViolation() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();

        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setTrustScore(100);
        user.setAccountStatus(AccountStatus.GOOD);

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(logRepository.save(any(TrustScoreLogEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        when(logRepository.countByUserIdAndReasonTypeAndLogStatusAndCreatedAtAfter(
                eq(userId), eq(TrustReasonType.AUTO_BLOCKED), eq(TrustLogStatus.APPLIED), any()
        )).thenReturn(0L, 1L, 2L, 3L);

        TrustScoreLogEntity l1 = trustScoreService.applyAutoBlockedPenalty(userId, roomId, "m1", "Weapon_Threat");
        assertEquals(-15, l1.getDeltaScore());
        assertEquals(85, user.getTrustScore());
        assertEquals(AccountStatus.GOOD, user.getAccountStatus());

        TrustScoreLogEntity l2 = trustScoreService.applyAutoBlockedPenalty(userId, roomId, "m2", "Weapon_Threat");
        assertEquals(-25, l2.getDeltaScore());
        assertEquals(60, user.getTrustScore());
        assertEquals(AccountStatus.WARNED, user.getAccountStatus());

        TrustScoreLogEntity l3 = trustScoreService.applyAutoBlockedPenalty(userId, roomId, "m3", "Blood_Gore");
        assertEquals(-30, l3.getDeltaScore());
        assertEquals(30, user.getTrustScore());
        assertEquals(AccountStatus.MONITORED, user.getAccountStatus());

        TrustScoreLogEntity l4 = trustScoreService.applyAutoBlockedPenalty(userId, roomId, "m4", "Blood_Gore");
        assertEquals(-30, l4.getDeltaScore());
        assertEquals(0, user.getTrustScore());
        assertEquals(AccountStatus.TEMP_BANNED, user.getAccountStatus());
        assertNotNull(user.getBannedUntil());
    }

    @Test
    void thresholdTransitionsSetMediaRestrictedBelow20() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setTrustScore(35);
        user.setAccountStatus(AccountStatus.MONITORED);

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(logRepository.save(any(TrustScoreLogEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        trustScoreService.applyAdminConfirmedViolation(userId, roomId, "m-admin", "Blood_Gore");

        assertEquals(10, user.getTrustScore());
        assertEquals(AccountStatus.MEDIA_RESTRICTED, user.getAccountStatus());
        assertNotNull(user.getMediaRestrictedUntil());
    }

    @Test
    void refundPenaltyForMessageRestores100PercentAndClearsTempBan() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setTrustScore(0);
        user.setAccountStatus(AccountStatus.TEMP_BANNED);

        TrustScoreLogEntity penaltyLog = new TrustScoreLogEntity();
        penaltyLog.setUserId(userId);
        penaltyLog.setMongoMessageId("m-appeal");
        penaltyLog.setDeltaScore(-30);
        penaltyLog.setLogStatus(TrustLogStatus.APPLIED);

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(logRepository.findByUserIdAndMongoMessageIdAndLogStatus(
                userId, "m-appeal", TrustLogStatus.APPLIED
        )).thenReturn(List.of(penaltyLog));
        when(logRepository.save(any(TrustScoreLogEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        int refunded = trustScoreService.refundPenaltyForMessage(userId, roomId, "m-appeal");

        assertEquals(30, refunded);
        assertEquals(30, user.getTrustScore());
        assertEquals(AccountStatus.MONITORED, user.getAccountStatus());
        assertNull(user.getBannedUntil());
        assertEquals(TrustLogStatus.REFUNDED, penaltyLog.getLogStatus());
    }
}
