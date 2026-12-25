package com.aegischat.trust;

import com.aegischat.common.entity.TrustScoreLogEntity;
import com.aegischat.common.enums.TrustLogStatus;
import com.aegischat.common.enums.TrustReasonType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrustScoreLogRepository extends JpaRepository<TrustScoreLogEntity, UUID> {

    List<TrustScoreLogEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);

    long countByUserIdAndReasonTypeAndLogStatusAndCreatedAtAfter(
            UUID userId,
            TrustReasonType reasonType,
            TrustLogStatus logStatus,
            Instant since
    );

    List<TrustScoreLogEntity> findByUserIdAndMongoMessageIdAndLogStatus(
            UUID userId,
            String mongoMessageId,
            TrustLogStatus logStatus
    );

    long countByUserIdAndLogStatusAndDeltaScoreLessThanAndCreatedAtAfter(
            UUID userId,
            TrustLogStatus logStatus,
            int deltaCeiling,
            Instant since
    );
}
