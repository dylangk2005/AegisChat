"""Unit tests for dataset group split, image preprocessing, MockClassifier, and ImagePlugin."""

from __future__ import annotations

import io
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from core.base_plugin import InvalidMediaException, ModerationContext
from dataset.scripts.prepare_dataset import assign_group_splits, scan_dataset
from retrain.model_registry_loader import ModelRegistryLoader
from schemas import GlobalConfigPayload
from vision.image_plugin import ImageModerationPlugin
from vision.mock_classifier import MockClassifier
from vision.preprocess import preprocess_batch, preprocess_image
from xai.gradcam_engine import GradCamEngine


def _make_png_bytes(rgb: tuple[int, int, int] = (40, 120, 200), size: tuple[int, int] = (160, 90), mode: str = "RGB") -> bytes:
    img = Image.new(mode, size, color=rgb)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_preprocess_letterbox_shape_and_dtype() -> None:
    raw = _make_png_bytes(size=(320, 160), mode="RGBA")
    tensor = preprocess_image(raw)
    assert tensor.shape == (1, 3, 224, 224)
    assert tensor.dtype == np.float32

    gray_arr = np.full((100, 120), 128, dtype=np.uint8)
    batch = preprocess_batch([raw, gray_arr])
    assert batch.shape == (2, 3, 224, 224)
    assert batch.dtype == np.float32


def test_preprocess_exif_transpose_vertical() -> None:
    # Wide 120x60 image tagged with EXIF Orientation=6 (Rotate 90 CW) -> should become portrait 60x120.
    img = Image.new("RGB", (120, 60), color=(10, 200, 30))
    exif = img.getexif()
    exif[274] = 6
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif.tobytes())
    tensor = preprocess_image(buf.getvalue())
    assert tensor.shape == (1, 3, 224, 224)


def test_preprocess_corrupt_and_empty_raises_invalid_media() -> None:
    with pytest.raises(InvalidMediaException):
        preprocess_image(b"")
    with pytest.raises(InvalidMediaException):
        preprocess_image(b"not-an-image-payload")


def test_mock_classifier_probabilities_sum_to_one() -> None:
    clf = MockClassifier()
    safe_bytes = _make_png_bytes(rgb=(30, 160, 80))
    blood_bytes = _make_png_bytes(rgb=(220, 20, 20))
    p_safe = clf.predict_probs(safe_bytes)
    p_blood = clf.predict_probs(blood_bytes)

    assert abs((p_safe.Safe + p_safe.Blood_Gore + p_safe.Weapon_Threat + p_safe.Fighting_Assault) - 1.0) < 1e-5
    assert abs((p_blood.Safe + p_blood.Blood_Gore + p_blood.Weapon_Threat + p_blood.Fighting_Assault) - 1.0) < 1e-5
    assert p_blood.Blood_Gore > 0.70

    batch_out = clf.predict_batch_probs([safe_bytes, blood_bytes])
    assert len(batch_out) == 2
    assert batch_out[0] == p_safe


def test_prepare_dataset_group_split_zero_leakage(tmp_path: Path) -> None:
    raw_dir = tmp_path / "raw"
    # Create 4 distinct video groups under Fighting_Assault with 2 frames each, plus Safe images.
    for grp in range(4):
        for frame_idx in range(2):
            p = raw_dir / "Fighting_Assault" / f"clip_{grp}" / f"f_{frame_idx}.png"
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(_make_png_bytes(rgb=(grp * 40 + 10, frame_idx * 50 + 20, 100)))

    for i in range(6):
        p = raw_dir / "Safe" / f"safe_{i}.png"
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(_make_png_bytes(rgb=(20, 100 + i * 20, 180)))

    records, stats = scan_dataset(raw_dir)
    assert stats["accepted"] == 14
    assigned = assign_group_splits(records, seed=7)

    split_groups: dict[str, set[str]] = {"train": set(), "val": set(), "golden_test": set()}
    for rec, split in assigned:
        split_groups[split].add(rec.source_group)

    assert split_groups["train"].isdisjoint(split_groups["val"])
    assert split_groups["train"].isdisjoint(split_groups["golden_test"])
    assert split_groups["val"].isdisjoint(split_groups["golden_test"])


def test_image_plugin_cache_hit_triggers_ondemand_gradcam() -> None:
    class InMemoryCache:
        def __init__(self) -> None:
            self.store: dict[str, dict] = {}

        def get_raw_entry(self, sha256: str, model_version: str):
            return self.store.get(f"{sha256}:{model_version}")

        def set_raw_entry(self, sha256: str, model_version: str, payload: dict, ttl_sec=None) -> None:
            self.store[f"{sha256}:{model_version}"] = payload

    class MidRiskClassifier(MockClassifier):
        def predict_probs(self, image_bytes_or_array):
            from schemas import ClassProbabilities

            return ClassProbabilities(Safe=0.62, Blood_Gore=0.35, Weapon_Threat=0.02, Fighting_Assault=0.01)

    class StubGradCam(GradCamEngine):
        def generate_and_upload(self, image_bytes, object_key, target_class_idx=1, upload=True):
            return super().generate_and_upload(image_bytes, object_key, target_class_idx, upload=False)

    cache = InMemoryCache()
    plugin = ImageModerationPlugin(
        classifier=MidRiskClassifier(),
        redis_cache=cache,  # type: ignore[arg-type]
        gradcam_engine=StubGradCam(),
        registry_loader=ModelRegistryLoader(),
    )
    img_bytes = _make_png_bytes(rgb=(100, 100, 100))

    # First upload by high-trust user (100): theta_blur=0.45 -> S_viol=0.4025 -> SAFE (no Grad-CAM cached).
    res_high = plugin.analyze(
        img_bytes,
        ModerationContext("m1", "r1", "u_high", "raw/1.png", 100, "v1.0.0", GlobalConfigPayload()),
    )
    assert res_high.action == "SAFE"
    assert res_high.gradcamKey is None

    # Second upload of identical image by low-trust user (30): Cache Hit, theta_blur=0.242 -> PREMOD_HOLD,
    # and on-demand fallback generates Grad-CAM cleanly!
    res_low = plugin.analyze(
        img_bytes,
        ModerationContext("m2", "r1", "u_low", "raw/1.png", 30, "v1.0.0", GlobalConfigPayload()),
    )
    assert res_low.cacheHit is True
    assert res_low.action == "PREMOD_HOLD"
    assert res_low.gradcamKey is not None
    assert res_low.bbox is not None
