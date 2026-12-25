"""Unit tests for Live Head-Retrain Evaluation Gate and synchronized ONNX+PTH reload."""

from __future__ import annotations

from pathlib import Path

import pytest

from core.config import Settings
from retrain.head_retrainer import (
    EvaluationSnapshot,
    HeadRetrainer,
    InsufficientSamplesError,
    mix_experience_replay,
)
from retrain.model_registry_loader import ModelRegistryLoader
from schemas import RetrainRequest, RetrainSampleInput


def _samples(n: int, prefix: str = "new") -> list[RetrainSampleInput]:
    return [
        RetrainSampleInput(
            sampleId=f"{prefix}-{i}",
            objectKey=f"active-learning/{prefix}_{i}.jpg",
            groundTruthLabel="Blood_Gore" if i % 2 else "Safe",
            sampleWeight=2.0,
        )
        for i in range(n)
    ]


def test_experience_replay_mix_70_30() -> None:
    mixed, core_cnt, new_cnt = mix_experience_replay(_samples(14, "new"), _samples(20, "core"), new_ratio=0.70)
    assert new_cnt == 14
    assert core_cnt == 6
    assert len(mixed) == 20


def test_retrain_rejects_under_minimum_samples(tmp_path: Path) -> None:
    settings = Settings(ai_model_path=str(tmp_path / "model_v1.0.onnx"), ai_pth_model_path=str(tmp_path / "model_v1.0.pth"))
    loader = ModelRegistryLoader(settings=settings)
    retrainer = HeadRetrainer(registry_loader=loader, settings=settings, min_new_samples=10)

    with pytest.raises(InsufficientSamplesError):
        retrainer.run_retrain(RetrainRequest(targetVersionTag="v1.1.0", samples=_samples(5)))


def test_evaluation_gate_rejects_f1_drop_or_low_violation_recall(tmp_path: Path) -> None:
    settings = Settings(ai_model_path=str(tmp_path / "model_v1.0.onnx"), ai_pth_model_path=str(tmp_path / "model_v1.0.pth"))
    loader = ModelRegistryLoader(settings=settings)
    retrainer = HeadRetrainer(registry_loader=loader, settings=settings, baseline_f1=0.90)
    req = RetrainRequest(targetVersionTag="v1.1.0", samples=_samples(10))

    # Case 1: F1 drops below baseline
    res_low_f1 = retrainer.run_retrain(
        req,
        evaluated_override=EvaluationSnapshot(0.88, 0.92, 0.04, 30.0, {}),
    )
    assert res_low_f1.status == "REJECTED_KEEP_CURRENT"
    assert loader.active_version == "v1.0.0"

    # Case 2: F1 >= baseline (0.91) BUT violent class Recall drops to 0.78 (< 0.85) -> REJECTED!
    res_low_recall = retrainer.run_retrain(
        req,
        evaluated_override=EvaluationSnapshot(0.91, 0.78, 0.02, 30.0, {}),
    )
    assert res_low_recall.status == "REJECTED_KEEP_CURRENT"
    assert loader.active_version == "v1.0.0"

    # Case 3: Empty Golden Test Set -> REJECTED!
    res_empty = retrainer.run_retrain(req, golden_test_empty=True)
    assert res_empty.status == "REJECTED_KEEP_CURRENT"


def test_retrain_deploy_and_rollback_sync_both_onnx_and_pth(tmp_path: Path) -> None:
    settings = Settings(ai_model_path=str(tmp_path / "model_v1.0.onnx"), ai_pth_model_path=str(tmp_path / "model_v1.0.pth"))
    loader = ModelRegistryLoader(settings=settings)
    retrainer = HeadRetrainer(registry_loader=loader, settings=settings, baseline_f1=0.90)

    req = RetrainRequest(targetVersionTag="v1.1.0", samples=_samples(10))
    res = retrainer.run_retrain(
        req,
        evaluated_override=EvaluationSnapshot(0.925, 0.91, 0.03, 32.0, {"matrix": []}),
    )
    assert res.status == "DEPLOYED"
    assert res.onnxObjectKey == "active-learning/models/model_v1.1.0.onnx"
    assert res.pthObjectKey == "active-learning/models/model_v1.1.0.pth"
    assert loader.active_version == "v1.1.0"
    assert loader.active_pth_key == "active-learning/models/model_v1.1.0.pth"

    # Rollback to v1.0.0 updates both ONNX & PTH keys atomically
    rb = loader.reload_models(
        version_tag="v1.0.0",
        onnx_object_key="active-learning/models/model_v1.0.onnx",
        pth_object_key="active-learning/models/model_v1.0.pth",
    )
    assert rb.status == "RELOADED"
    assert loader.active_version == "v1.0.0"
    assert loader.active_onnx_key == "active-learning/models/model_v1.0.onnx"
    assert loader.active_pth_key == "active-learning/models/model_v1.0.pth"
