"""Unit tests for XAI Dynamic Threshold, Safe-vs-Violent Uncertainty, and Grad-CAM."""

from __future__ import annotations

import io

from PIL import Image

from schemas import ClassProbabilities, GlobalConfigPayload
from xai.dynamic_threshold import compute_dynamic_thresholds, evaluate_dynamic_decision
from xai.gradcam_engine import GradCamEngine
from xai.uncertainty_metrics import evaluate_uncertainty


def test_dynamic_thresholds_match_f03_reference_table() -> None:
    cfg = GlobalConfigPayload()
    assert compute_dynamic_thresholds(100, cfg) == (0.45, 0.80)
    assert compute_dynamic_thresholds(60, cfg) == (0.367, 0.717)
    assert compute_dynamic_thresholds(35, cfg) == (0.263, 0.613)

    # S_viol = 0.65 across trust_score 100 / 60 / 35
    probs = ClassProbabilities(Safe=0.35, Blood_Gore=0.10, Weapon_Threat=0.10, Fighting_Assault=0.45)
    assert evaluate_dynamic_decision(probs, 100, cfg).action == "BLURRED"
    assert evaluate_dynamic_decision(probs, 60, cfg).action == "BLURRED"
    assert evaluate_dynamic_decision(probs, 35, cfg).action == "BLOCKED"


def test_safe_73_percent_guard_prevents_false_hold_at_low_trust() -> None:
    cfg = GlobalConfigPayload()
    probs = ClassProbabilities(Safe=0.73, Blood_Gore=0.27, Weapon_Threat=0.0, Fighting_Assault=0.0)
    decision = evaluate_dynamic_decision(probs, sender_trust_score=35, config=cfg)
    assert decision.action == "SAFE"
    assert decision.predicted_class == "Safe"


def test_uncertainty_metrics_distinguish_safe_vs_violent_and_violent_overlap() -> None:
    cfg = GlobalConfigPayload()

    confident_safe = ClassProbabilities(Safe=0.95, Blood_Gore=0.02, Weapon_Threat=0.02, Fighting_Assault=0.01)
    assert evaluate_uncertainty(confident_safe, cfg).is_uncertain is False

    ambiguous_boundary = ClassProbabilities(Safe=0.46, Blood_Gore=0.43, Weapon_Threat=0.07, Fighting_Assault=0.04)
    assert evaluate_uncertainty(ambiguous_boundary, cfg).is_uncertain is True

    # Clearly violent (P_Safe = 0.04 < 0.20), even though Blood & Fighting are close -> NOT uncertain, BLOCKED!
    violent_overlap = ClassProbabilities(Safe=0.04, Blood_Gore=0.48, Weapon_Threat=0.02, Fighting_Assault=0.46)
    assert evaluate_uncertainty(violent_overlap, cfg).is_uncertain is False
    assert evaluate_dynamic_decision(violent_overlap, 100, cfg).action == "BLOCKED"


def test_gradcam_engine_mock_overlay_and_bbox_within_bounds() -> None:
    img = Image.new("RGB", (200, 150), color=(90, 90, 90))
    # Draw high-contrast target patch in center
    for x in range(80, 120):
        for y in range(50, 100):
            img.putpixel((x, y), (240, 20, 20))
    buf = io.BytesIO()
    img.save(buf, format="PNG")

    engine = GradCamEngine(minio_client=None)
    out = engine.generate_and_upload(buf.getvalue(), object_key="test_cam.webp", upload=False)
    assert out.gradcam_key == "test_cam.webp"
    assert out.bbox_valid if hasattr(out, "bbox_valid") else out.activation_bbox is not None
    x1, y1, x2, y2 = out.activation_bbox  # type: ignore[misc]
    assert 0 <= x1 < x2 < 200
    assert 0 <= y1 < y2 < 150


def test_class_tiered_blocking_for_trusted_vs_untrusted_senders() -> None:
    cfg = GlobalConfigPayload()

    fighting_high = ClassProbabilities(Safe=0.06, Blood_Gore=0.0, Weapon_Threat=0.0, Fighting_Assault=0.94)
    assert evaluate_dynamic_decision(fighting_high, sender_trust_score=81, config=cfg).action == "BLURRED"
    assert evaluate_dynamic_decision(fighting_high, sender_trust_score=35, config=cfg).action == "BLOCKED"

    weapon_high = ClassProbabilities(Safe=0.04, Blood_Gore=0.0, Weapon_Threat=0.96, Fighting_Assault=0.0)
    assert evaluate_dynamic_decision(weapon_high, sender_trust_score=81, config=cfg).action == "BLURRED"

    blood_high = ClassProbabilities(Safe=0.08, Blood_Gore=0.92, Weapon_Threat=0.0, Fighting_Assault=0.0)
    assert evaluate_dynamic_decision(blood_high, sender_trust_score=81, config=cfg).action == "BLOCKED"
