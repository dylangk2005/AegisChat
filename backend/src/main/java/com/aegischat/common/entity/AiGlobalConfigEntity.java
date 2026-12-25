package com.aegischat.common.entity;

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
 * Thực thể cấu hình ngưỡng AI toàn cục ({@code ai_global_configs}) do Super Admin điều chỉnh.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "ai_global_configs")
public class AiGlobalConfigEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Builder.Default
    @Column(name = "base_theta_blur", nullable = false, precision = 4, scale = 3)
    private BigDecimal baseThetaBlur = new BigDecimal("0.450");

    @Builder.Default
    @Column(name = "base_theta_block", nullable = false, precision = 4, scale = 3)
    private BigDecimal baseThetaBlock = new BigDecimal("0.800");

    @Builder.Default
    @Column(name = "uncertainty_entropy_tau", nullable = false, precision = 4, scale = 3)
    private BigDecimal uncertaintyEntropyTau = new BigDecimal("0.750");

    @Builder.Default
    @Column(name = "uncertainty_margin_tau", nullable = false, precision = 4, scale = 3)
    private BigDecimal uncertaintyMarginTau = new BigDecimal("0.150");

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "class_severity_weights", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> classSeverityWeights;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "trust_penalty_params", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> trustPenaltyParams;

    @Column(name = "updated_by")
    private UUID updatedBy;

    @Builder.Default
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();
}
