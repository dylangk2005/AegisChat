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

try:
    import torch
    import torch.nn as nn

    class _MiniRetrainNet(nn.Module):
        def __init__(self) -> None:
            super().__init__()
            self.features = nn.Sequential(nn.Conv2d(3, 8, kernel_size=3, padding=1), nn.ReLU())
            self.avgpool = nn.AdaptiveAvgPool2d(1)
            self.classifier = nn.Sequential(nn.Linear(8, 4))

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            return self.classifier(torch.flatten(self.avgpool(self.features(x)), 1))
except ImportError:  # pragma: no cover
    _MiniRetrainNet = None  # type: ignore[assignment,misc]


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


def test_real_pytorch_head_retrain_freezes_backbone_and_exports_onnx(tmp_path: Path) -> None:
    torch = pytest.importorskip("torch")
    import csv
    from PIL import Image

    # Build tiny local manifest + synthetic images for all 4 classes
    img_dir = tmp_path / "imgs"
    img_dir.mkdir()
    manifest = tmp_path / "manifest.csv"
    colors = {
        "Safe": (40, 180, 60),
        "Blood_Gore": (220, 20, 20),
        "Weapon_Threat": (40, 40, 220),
        "Fighting_Assault": (220, 180, 20),
    }
    rows = []
    new_samples = []
    for lbl, rgb in colors.items():
        for i in range(3):
            p = img_dir / f"{lbl}_{i}.png"
            Image.new("RGB", (64, 64), rgb).save(p)
            rows.append([str(p), lbl, "train", f"h{lbl}{i}", f"g{lbl}{i}"])
            rows.append([str(p), lbl, "golden_test", f"hg{lbl}{i}", f"gg{lbl}{i}"])
            new_samples.append(
                RetrainSampleInput(
                    sampleId=f"n-{lbl}-{i}",
                    objectKey=str(p),
                    groundTruthLabel=lbl,
                    sampleWeight=1.5,
                )
            )
    with manifest.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["filepath", "label", "split", "sha256", "source_group"])
        w.writerows(rows)

    base_model = _MiniRetrainNet().eval()
    # Save original backbone weight snapshot to verify backbone stays strictly frozen
    base_conv_w = base_model.features[0].weight.detach().clone()
    base_pth = tmp_path / "model_v1.0.pth"
    torch.save(base_model, base_pth)

    settings = Settings(
        ai_inference_mode="onnx",
        ai_model_path=str(tmp_path / "model_v1.0.onnx"),
        ai_pth_model_path=str(base_pth),
        ai_dataset_manifest_path=str(manifest),
    )
    loader = ModelRegistryLoader(settings=settings)
    retrainer = HeadRetrainer(
        registry_loader=loader,
        settings=settings,
        min_new_samples=10,
        min_violation_recall_threshold=0.0,
        baseline_f1=0.0,
        head_epochs=2,
    )
    res = retrainer.run_retrain(
        RetrainRequest(targetVersionTag="v1.1.0", samples=new_samples, baselineF1=0.0)
    )
    assert res.status == "DEPLOYED"
    assert (tmp_path / "model_v1.1.0.onnx").exists()
    assert (tmp_path / "model_v1.1.0.pth").exists()
    promoted = torch.load(tmp_path / "model_v1.1.0.pth", map_location="cpu", weights_only=False)
    assert torch.equal(promoted.features[0].weight.detach(), base_conv_w)
    assert len(res.confusionMatrix["matrix"]) == 4


def test_resolve_or_download_matches_local_basename_and_minio_fallback(tmp_path: Path) -> None:
    class _FakeMinio:
        def __init__(self, payload: bytes) -> None:
            self.payload = payload
            self.calls: list[str] = []

        def download_bytes(self, object_key: str, default_bucket: str | None = None) -> bytes:
            self.calls.append(object_key)
            return self.payload

    fake_minio = _FakeMinio(b"downloaded-onnx")
    loader = ModelRegistryLoader(
        settings=Settings(ai_inference_mode="mock"),
        minio_client=fake_minio,  # type: ignore[arg-type]
    )

    local_existing = tmp_path / "model_v1.0.onnx"
    local_existing.write_bytes(b"local-v10")
    resolved_local = loader._resolve_or_download(
        "active-learning/models/model_v1.0.onnx",
        tmp_path / "model_v1.0.0.onnx",
    )
    assert resolved_local == local_existing
    assert fake_minio.calls == []

    dest_missing = tmp_path / "model_v1.2.0.onnx"
    resolved_remote = loader._resolve_or_download(
        "active-learning/models/model_v1.2.0.onnx",
        dest_missing,
    )
    assert resolved_remote == dest_missing
    assert dest_missing.read_bytes() == b"downloaded-onnx"
    assert fake_minio.calls == ["active-learning/models/model_v1.2.0.onnx"]
