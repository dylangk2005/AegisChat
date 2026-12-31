"""Động cơ Ngưỡng Động theo ngữ cảnh điểm uy tín người gửi (Context-aware Dynamic Threshold).

Công thức (F03):
    S_viol         = min(1.0, max(1 - P_Safe, max_{c in C_viol}(w_c * P_c)))
    Delta_trust    = 0 nếu T_u >= 80; ngược lại 0.25 * min(1, (80 - T_u) / 60)
    theta_blur(u)  = clip(base_theta_blur  - Delta_trust, 0.20, 0.45)
    theta_block(u) = clip(base_theta_block - Delta_trust, 0.55, 0.80)

[SECURITY] Chốt chống kẹt oan (False-hold guard):
    Nếu P_Safe >= 0.70, ép action = "SAFE" để ảnh bình thường không bị giữ oan vào PREMOD_HOLD
    chỉ vì người gửi có điểm uy tín thấp làm co ngưỡng động.

[POLICY] Phân cấp chặn cứng theo nhãn (Class-tiered hard blocking):
    - Khi S_viol >= theta_block: chỉ Blood_Gore (máu me rùng rợn) hoặc người gửi uy tín thấp
      (sender_trust_score < 50) mới bị chặn cứng BLOCKED (mediaUrl = null).
    - Với người gửi uy tín >= 50, Fighting_Assault và Weapon_Threat được giới hạn ở BLURRED
      để tài khoản ADULT có thể chủ động bấm "Xem ảnh"/"Xem video", còn MINOR vẫn bị khóa chặt.
"""

from __future__ import annotations

from dataclasses import dataclass

from schemas import (
    ClassProbabilities,
    GlobalConfigPayload,
    ModerationAction,
    ModerationClass,
    ViolationClass,
)

VIOLATION_CLASSES: tuple[ViolationClass, ...] = (
    "Blood_Gore",
    "Weapon_Threat",
    "Fighting_Assault",
)
HARD_BLOCK_CLASSES: tuple[ViolationClass, ...] = ("Blood_Gore",)


@dataclass(frozen=True)
class ThresholdDecision:
    """Output of dynamic threshold evaluation on a 4-class probability vector."""

    action: ModerationAction
    predicted_class: ModerationClass
    dominant_violation_class: ViolationClass | None
    violation_score: float
    dynamic_theta_blur: float
    dynamic_theta_block: float


def compute_violation_score(
    probs: ClassProbabilities,
    config: GlobalConfigPayload,
) -> tuple[float, ModerationClass, ViolationClass | None]:
    """Compute weighted violation score S_viol and separate top-1 class from c*."""
    prob_map: dict[ModerationClass, float] = {
        "Safe": probs.Safe,
        "Blood_Gore": probs.Blood_Gore,
        "Weapon_Threat": probs.Weapon_Threat,
        "Fighting_Assault": probs.Fighting_Assault,
    }
    predicted_class: ModerationClass = max(prob_map, key=lambda c: prob_map[c])

    weights = config.classSeverityWeights
    weighted_violations: dict[ViolationClass, float] = {
        "Blood_Gore": weights.Blood_Gore * probs.Blood_Gore,
        "Weapon_Threat": weights.Weapon_Threat * probs.Weapon_Threat,
        "Fighting_Assault": weights.Fighting_Assault * probs.Fighting_Assault,
    }
    dominant_violation: ViolationClass = max(
        weighted_violations, key=lambda c: weighted_violations[c]
    )
    max_weighted = weighted_violations[dominant_violation]
    s_viol = min(1.0, max(1.0 - probs.Safe, max_weighted))
    dominant_out: ViolationClass | None = (
        None if predicted_class == "Safe" and max_weighted < 0.15 else dominant_violation
    )
    return round(float(s_viol), 6), predicted_class, dominant_out


def compute_dynamic_thresholds(
    sender_trust_score: int,
    config: GlobalConfigPayload,
) -> tuple[float, float]:
    """Return ``(theta_blur, theta_block)`` tightened linearly when trust_score < 80."""
    t_u = max(0, min(100, int(sender_trust_score)))
    if t_u >= 80:
        delta_trust = 0.0
    else:
        delta_trust = 0.25 * min(1.0, (80.0 - t_u) / 60.0)

    theta_blur = max(0.20, min(max(0.45, config.baseThetaBlur), config.baseThetaBlur - delta_trust))
    theta_block = max(0.55, min(max(0.80, config.baseThetaBlock), config.baseThetaBlock - delta_trust))
    return round(theta_blur, 3), round(theta_block, 3)


def evaluate_dynamic_decision(
    probs: ClassProbabilities,
    sender_trust_score: int,
    config: GlobalConfigPayload,
) -> ThresholdDecision:
    """Resolve final ``ModerationAction`` from probabilities and sender trust score."""
    s_viol, predicted_class, dominant_violation = compute_violation_score(probs, config)
    theta_blur, theta_block = compute_dynamic_thresholds(sender_trust_score, config)

    # Guard against holding/blurring clearly safe images when trust_score is low.
    if probs.Safe >= 0.70:
        action: ModerationAction = "SAFE"
    elif s_viol >= theta_block:
        if dominant_violation in HARD_BLOCK_CLASSES or sender_trust_score < 50:
            action = "BLOCKED"
        else:
            action = "BLURRED"
    elif s_viol >= theta_blur:
        action = "PREMOD_HOLD" if sender_trust_score < 50 else "BLURRED"
    else:
        action = "SAFE"

    return ThresholdDecision(
        action=action,
        predicted_class=predicted_class,
        dominant_violation_class=dominant_violation,
        violation_score=round(s_viol, 4),
        dynamic_theta_blur=theta_blur,
        dynamic_theta_block=theta_block,
    )
