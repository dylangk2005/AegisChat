package com.aegischat.common.entity;

import com.aegischat.common.enums.TrustLogStatus;
import com.aegischat.common.enums.TrustReasonType;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Thực thể nhật ký biến động điểm uy tín ({@code trust_score_logs}), dùng tra cứu lịch sử phạt/hoàn điểm 24h.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "trust_score_logs")
public class TrustScoreLogEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "room_id")
    private UUID roomId;

    @Column(name = "mongo_message_id", length = 64)
    private String mongoMessageId;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason_type", nullable = false, length = 30)
    private TrustReasonType reasonType;

    @Column(name = "predicted_label", length = 40)
    private String predictedLabel;

    @Column(name = "delta_score", nullable = false)
    private int deltaScore;

    @Column(name = "score_after", nullable = false)
    private int scoreAfter;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "log_status", nullable = false, length = 20)
    private TrustLogStatus logStatus = TrustLogStatus.APPLIED;

    @Builder.Default
    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
