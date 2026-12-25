package com.aegischat.common.entity;

import com.aegischat.common.enums.DeployStatus;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * Thực thể quản lý phiên bản mô hình AI ({@code model_versions}), lưu cả artifact ONNX và checkpoint .pth để retrain/rollback.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "model_versions")
public class ModelVersionEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "version_tag", nullable = false, unique = true, length = 32)
    private String versionTag;

    @Column(name = "onnx_object_key", nullable = false, length = 255)
    private String onnxObjectKey;

    @Column(name = "pth_object_key", length = 255)
    private String pthObjectKey;

    @Column(name = "core_sample_count", nullable = false)
    private int coreSampleCount;

    @Column(name = "new_sample_count", nullable = false)
    private int newSampleCount;

    @Column(name = "macro_f1_score", precision = 5, scale = 4)
    private BigDecimal macroF1Score;

    @Column(name = "false_positive_rate", precision = 5, scale = 4)
    private BigDecimal falsePositiveRate;

    @Column(name = "avg_latency_ms", precision = 8, scale = 2)
    private BigDecimal avgLatencyMs;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "confusion_matrix", columnDefinition = "jsonb")
    private Map<String, Object> confusionMatrix;

    @Column(name = "is_active", nullable = false)
    private boolean isActive;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "deploy_status", nullable = false, length = 20)
    private DeployStatus deployStatus = DeployStatus.DEPLOYED;

    @Column(name = "triggered_by")
    private UUID triggeredBy;

    @Builder.Default
    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
