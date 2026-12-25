"""Đo độ bất định mô hình bằng Shannon Entropy chuẩn hóa H_norm và biên an toàn-vi phạm M_sv.

Công thức (F03):
    H_norm(P) = -(1 / ln 4) * sum(P_c * ln(P_c + 1e-12)) thuộc [0, 1]
    M_sv(P)   = |P_Safe - max_{c in C_viol} P_c|  (chỉ đánh dấu bất định khi P_Safe >= 0.20)

Vì sao dùng M_sv thay vì chênh lệch top-2 giữa 4 lớp:
    Nếu ảnh chắc chắn 96% bạo lực ([Safe=0.04, Blood=0.48, Weapon=0.02, Fighting=0.46]),
    top-2 chênh lệch chỉ 0.02 nhưng không hề "bất định giữa An toàn và Vi phạm" -> chặn luôn không cần hỏi Admin.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from schemas import ClassProbabilities, GlobalConfigPayload

_EPS = 1e-12
_LN_4 = math.log(4.0)


@dataclass(frozen=True)
class UncertaintyResult:
    """Computed uncertainty metrics and boolean acquisition trigger."""

    entropy: float
    margin: float
    is_uncertain: bool


def evaluate_uncertainty(
    probs: ClassProbabilities,
    config: GlobalConfigPayload,
) -> UncertaintyResult:
    """Compute ``H_norm``, ``M_sv``, and ``is_uncertain``."""
    vec = (probs.Safe, probs.Blood_Gore, probs.Weapon_Threat, probs.Fighting_Assault)
    raw_entropy = -sum(p * math.log(max(0.0, p) + _EPS) for p in vec)
    h_norm = max(0.0, min(1.0, raw_entropy / _LN_4))

    max_viol_prob = max(probs.Blood_Gore, probs.Weapon_Threat, probs.Fighting_Assault)
    m_sv = abs(probs.Safe - max_viol_prob)

    is_uncertain = (probs.Safe >= 0.20) and (
        h_norm >= config.uncertaintyEntropyTau or m_sv <= config.uncertaintyMarginTau
    )
    return UncertaintyResult(
        entropy=round(h_norm, 4),
        margin=round(m_sv, 4),
        is_uncertain=is_uncertain,
    )
