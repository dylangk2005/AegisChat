package com.aegischat.common.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Thực thể mẫu dữ liệu Active Learning ({@code training_samples}) được Admin gán nhãn chuẩn.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "training_samples")
public class TrainingSampleEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "ticket_id")
    private UUID ticketId;

    @Column(name = "mongo_message_id", nullable = false, length = 64)
    private String mongoMessageId;

    @Column(name = "media_object_key", nullable = false, length = 255)
    private String mediaObjectKey;

    @Column(name = "ground_truth_label", nullable = false, length = 40)
    private String groundTruthLabel;

    @Column(name = "sample_source", nullable = false, length = 30)
    private String sampleSource;

    @Builder.Default
    @Column(name = "sample_weight", nullable = false, precision = 5, scale = 2)
    private BigDecimal sampleWeight = BigDecimal.ONE;

    @Builder.Default
    @Column(nullable = false, length = 24)
    private String status = "PENDING_CURATION";

    @Column(name = "trained_in_version_id")
    private UUID trainedInVersionId;

    @Builder.Default
    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
