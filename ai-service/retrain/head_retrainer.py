"""Động cơ Live Head-Retrain (khóa backbone, trộn Experience Replay 70% mẫu mới / 30% mẫu lõi) + Chốt kiểm định (F04).

Các chốt an toàn bắt buộc:
    1. Cờ khóa luồng (mutex) trả HTTP 409 Conflict nếu đang có phiên train chạy song song.
    2. Yêu cầu tối thiểu ``min_new_samples`` (mặc định >= 10) mẫu mới để tránh overfit cục bộ.
    3. Cổng Golden Test: chỉ DEPLOYED khi đồng thời đạt ``F1_new >= F1_old`` VÀ ``min_violation_recall >= 0.85``.
    4. Deploy thành công đồng bộ cả ``.onnx`` và ``.pth`` thông qua ``ModelRegistryLoader``.
    5. Khi chạy chế độ ``onnx`` có ``torch`` + ``.pth`` + ``manifest.csv``, huấn luyện PyTorch thật trên CPU
       và chấm thật bằng ONNX Runtime trên toàn bộ tập ``golden_test`` (705 ảnh).
"""

from __future__ import annotations

import copy
import csv
import logging
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

import numpy as np

from core.config import Settings, get_settings
from core.minio_client import MinioStorageClient
from retrain.model_registry_loader import ModelRegistryLoader
from schemas import RetrainRequest, RetrainResponse, RetrainSampleInput
from vision.preprocess import TARGET_SIZE, preprocess_batch, preprocess_image

logger = logging.getLogger(__name__)

CLASSES: tuple[str, ...] = ("Safe", "Blood_Gore", "Weapon_Threat", "Fighting_Assault")
CLASS_TO_IDX: dict[str, int] = {label: idx for idx, label in enumerate(CLASSES)}


class RetrainConflictError(Exception):
    """Raised when a Live Head-Retrain job is already running."""


class InsufficientSamplesError(ValueError):
    """Raised when fewer than ``min_new_samples`` curated samples are provided."""


from dataclasses import dataclass


@dataclass(frozen=True)
class EvaluationSnapshot:
    """Golden Test evaluation output used by the deployment gate."""

    macro_f1: float
    min_violation_recall: float
    false_positive_rate: float
    avg_latency_ms: float
    confusion_matrix: dict[str, object]


def mix_experience_replay(
    new_samples: list[RetrainSampleInput],
    core_buffer: list[RetrainSampleInput],
    new_ratio: float = 0.70,
) -> tuple[list[RetrainSampleInput], int, int]:
    """Mix curated new samples and Core Replay Buffer at ~70/30 ratio."""
    if not new_samples:
        return list(core_buffer), len(core_buffer), 0

    if not core_buffer:
        return list(new_samples), 0, len(new_samples)

    desired_core = max(1, round(len(new_samples) * ((1.0 - new_ratio) / new_ratio)))
    selected_core = core_buffer[: min(len(core_buffer), desired_core)]
    mixed = list(new_samples) + list(selected_core)
    return mixed, len(selected_core), len(new_samples)


def _compute_metrics_from_predictions(
    y_true: list[int],
    y_pred: list[int],
    avg_latency_ms: float,
) -> EvaluationSnapshot:
    """Compute exact Macro-F1, min violation Recall, FPR (Safe->violation), and 4x4 CM."""
    n_classes = len(CLASSES)
    cm = [[0 for _ in range(n_classes)] for _ in range(n_classes)]
    for t, p in zip(y_true, y_pred):
        cm[t][p] += 1

    f1s: list[float] = []
    recalls: list[float] = []
    for i in range(n_classes):
        tp = cm[i][i]
        fn = sum(cm[i][j] for j in range(n_classes) if j != i)
        fp = sum(cm[j][i] for j in range(n_classes) if j != i)
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
        recalls.append(recall)
        f1s.append(f1)

    macro_f1 = sum(f1s) / n_classes
    min_viol_recall = min(recalls[1], recalls[2], recalls[3])
    safe_total = sum(cm[0])
    safe_fp = sum(cm[0][1:])
    fpr = safe_fp / safe_total if safe_total > 0 else 0.0

    return EvaluationSnapshot(
        macro_f1=round(float(macro_f1), 4),
        min_violation_recall=round(float(min_viol_recall), 4),
        false_positive_rate=round(float(fpr), 4),
        avg_latency_ms=round(float(avg_latency_ms), 2),
        confusion_matrix={"labels": list(CLASSES), "matrix": cm},
    )


class HeadRetrainer:
    """Executes Backbone-Frozen Live Head-Retrain with Golden Test Gate."""

    def __init__(
        self,
        registry_loader: ModelRegistryLoader,
        settings: Settings | None = None,
        minio_client: MinioStorageClient | None = None,
        min_new_samples: int = 10,
        min_violation_recall_threshold: float = 0.85,
        baseline_f1: float = 0.90,
        head_epochs: int = 6,
    ) -> None:
        self.registry_loader = registry_loader
        self.settings = settings or get_settings()
        self.minio_client = minio_client
        self.min_new_samples = min_new_samples
        self.min_violation_recall_threshold = min_violation_recall_threshold
        self.baseline_f1 = baseline_f1
        self.head_epochs = head_epochs
        self._mutex = threading.Lock()
        self._in_progress = False

    @property
    def is_running(self) -> bool:
        return self._in_progress

    def passes_evaluation_gate(
        self,
        candidate: EvaluationSnapshot,
        current_f1: float | None = None,
    ) -> bool:
        """Gate requires BOTH ``F1_new >= F1_old`` AND ``min_violation_recall >= 0.85``."""
        f1_floor = self.baseline_f1 if current_f1 is None else current_f1
        return (
            candidate.macro_f1 >= f1_floor
            and candidate.min_violation_recall >= self.min_violation_recall_threshold
        )

    def _detect_bucket(self, object_key: str) -> str:
        cleaned = object_key.lstrip("/")
        for bucket in (
            self.settings.minio_bucket_active_learning,
            self.settings.minio_bucket_video_evidence,
            self.settings.minio_bucket_raw_media,
            self.settings.minio_bucket_gradcam,
        ):
            if cleaned.startswith(f"{bucket}/"):
                return bucket
        return self.settings.minio_bucket_raw_media

    def _load_sample_bytes(self, object_key: str) -> bytes | None:
        local_path = Path(object_key)
        if local_path.exists() and local_path.is_file():
            return local_path.read_bytes()
        if self.minio_client is not None:
            try:
                bucket = self._detect_bucket(object_key)
                return self.minio_client.download_bytes(object_key, default_bucket=bucket)
            except Exception as exc:
                logger.warning("Could not download training sample %s from MinIO: %s", object_key, exc)
        return None

    def _load_manifest_splits(self, manifest_path: Path) -> tuple[list[tuple[Path, int]], list[tuple[Path, int]]]:
        """Return ``(train_rows, golden_test_rows)`` from ``manifest.csv``."""
        by_train_class: dict[int, list[tuple[Path, int]]] = {i: [] for i in range(len(CLASSES))}
        golden_rows: list[tuple[Path, int]] = []
        if not manifest_path.exists():
            return [], []

        with manifest_path.open("r", encoding="utf-8") as fh:
            for row in csv.DictReader(fh):
                label = row.get("label", "")
                if label not in CLASS_TO_IDX:
                    continue
                fp = Path(row.get("filepath", ""))
                if not fp.exists():
                    continue
                idx = CLASS_TO_IDX[label]
                split = row.get("split", "")
                if split == "train":
                    by_train_class[idx].append((fp, idx))
                elif split == "golden_test":
                    golden_rows.append((fp, idx))

        # Round-robin interleave across the 4 classes so 30% replay stays balanced
        balanced_train: list[tuple[Path, int]] = []
        max_len = max((len(v) for v in by_train_class.values()), default=0)
        for pos in range(max_len):
            for c_idx in range(len(CLASSES)):
                if pos < len(by_train_class[c_idx]):
                    balanced_train.append(by_train_class[c_idx][pos])
        return balanced_train, golden_rows

    def _evaluate_onnx_golden(
        self,
        onnx_path: Path,
        golden_rows: list[tuple[Path, int]],
        batch_size: int = 32,
    ) -> EvaluationSnapshot:
        """Evaluate candidate ONNX model across all ``golden_test`` images with ONNX Runtime CPU."""
        import onnxruntime as ort

        sess_opts = ort.SessionOptions()
        sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        session = ort.InferenceSession(str(onnx_path), sess_options=sess_opts, providers=["CPUExecutionProvider"])
        input_name = session.get_inputs()[0].name

        y_true: list[int] = []
        y_pred: list[int] = []
        first_tensor: np.ndarray | None = None

        for i in range(0, len(golden_rows), batch_size):
            chunk = golden_rows[i : i + batch_size]
            raw_imgs: list[bytes] = []
            chunk_labels: list[int] = []
            for fp, lbl in chunk:
                try:
                    raw_imgs.append(fp.read_bytes())
                    chunk_labels.append(lbl)
                except OSError:
                    continue
            if not raw_imgs:
                continue
            batch_tensor = preprocess_batch(raw_imgs)
            if first_tensor is None:
                first_tensor = batch_tensor[0:1]
            logits = session.run(None, {input_name: batch_tensor})[0]
            preds = np.argmax(logits, axis=1).tolist()
            y_true.extend(chunk_labels)
            y_pred.extend(int(p) for p in preds)

        avg_latency_ms = 0.0
        if first_tensor is not None:
            session.run(None, {input_name: first_tensor})  # warm-up
            t0 = time.perf_counter()
            runs = 20
            for _ in range(runs):
                session.run(None, {input_name: first_tensor})
            avg_latency_ms = (time.perf_counter() - t0) / runs * 1000.0

        return _compute_metrics_from_predictions(y_true, y_pred, avg_latency_ms)

    def _run_real_pytorch_head_retrain(
        self,
        request: RetrainRequest,
        f1_floor: float,
    ) -> RetrainResponse:
        """Train ONLY ``model.classifier`` on CPU with 70/30 replay and gate on real ``golden_test``."""
        import torch
        import torch.nn as nn
        import torch.nn.functional as F

        base_pth = self.settings.resolved_pth_path
        if not base_pth.exists():
            return RetrainResponse(
                status="REJECTED_KEEP_CURRENT",
                versionTag=request.targetVersionTag,
                onnxObjectKey=None,
                pthObjectKey=None,
                coreSampleCount=0,
                newSampleCount=len(request.samples),
                macroF1Score=0.0,
                minViolationRecall=0.0,
                falsePositiveRate=1.0,
                avgLatencyMs=0.0,
                confusionMatrix={"labels": list(CLASSES), "matrix": []},
                warning=f"Base PyTorch checkpoint not found at {base_pth}",
            )

        manifest_path = self.settings.resolved_manifest_path
        train_pool, golden_rows = self._load_manifest_splits(manifest_path)
        if not golden_rows:
            return RetrainResponse(
                status="REJECTED_KEEP_CURRENT",
                versionTag=request.targetVersionTag,
                onnxObjectKey=None,
                pthObjectKey=None,
                coreSampleCount=0,
                newSampleCount=len(request.samples),
                macroF1Score=0.0,
                minViolationRecall=0.0,
                falsePositiveRate=1.0,
                avgLatencyMs=0.0,
                confusionMatrix={"labels": list(CLASSES), "matrix": []},
                warning=f"Golden Test Set not found or empty at {manifest_path}",
            )

        # 1. Load new curated samples (APPEAL / UNCERTAINTY_FLAG / VIDEO_FRAME / ADMIN_UPLOAD)
        train_tensors: list[np.ndarray] = []
        train_labels: list[int] = []
        train_weights: list[float] = []
        valid_new = 0
        for s in request.samples:
            if s.groundTruthLabel not in CLASS_TO_IDX:
                continue
            raw = self._load_sample_bytes(s.objectKey)
            if raw is None:
                continue
            try:
                train_tensors.append(preprocess_image(raw)[0])
                train_labels.append(CLASS_TO_IDX[s.groundTruthLabel])
                train_weights.append(float(s.sampleWeight))
                valid_new += 1
            except Exception as exc:
                logger.warning("Skipping invalid training sample %s: %s", s.objectKey, exc)

        if valid_new < self.min_new_samples:
            raise InsufficientSamplesError(
                f"Need at least {self.min_new_samples} valid image samples to retrain (loaded {valid_new})."
            )

        # 2. Mix ~30% balanced Core Replay samples from manifest train split
        desired_core = max(1, round(valid_new * (0.30 / 0.70)))
        core_added = 0
        for fp, lbl in train_pool:
            if core_added >= desired_core:
                break
            try:
                train_tensors.append(preprocess_image(fp.read_bytes())[0])
                train_labels.append(lbl)
                train_weights.append(1.0)
                core_added += 1
            except Exception:
                continue

        # 3. Clone active checkpoint, freeze backbone, fine-tune ONLY classifier head
        base_model = torch.load(base_pth, map_location="cpu", weights_only=False)
        candidate = copy.deepcopy(base_model).cpu()
        candidate.eval()
        for param in candidate.features.parameters():
            param.requires_grad = False
        for param in candidate.classifier.parameters():
            param.requires_grad = True

        x_all = torch.from_numpy(np.stack(train_tensors, axis=0)).float()
        y_all = torch.tensor(train_labels, dtype=torch.long)
        w_all = torch.tensor(train_weights, dtype=torch.float32)

        avgpool = getattr(candidate, "avgpool", nn.AdaptiveAvgPool2d(1))
        with torch.no_grad():
            feat_list: list[torch.Tensor] = []
            for i in range(0, x_all.size(0), 16):
                f = candidate.features(x_all[i : i + 16])
                f = avgpool(f)
                feat_list.append(torch.flatten(f, 1))
            features_cached = torch.cat(feat_list, dim=0)

        candidate.classifier.train()
        optimizer = torch.optim.AdamW(candidate.classifier.parameters(), lr=1e-4, weight_decay=1e-4)
        for _epoch in range(self.head_epochs):
            perm = torch.randperm(features_cached.size(0))
            for i in range(0, features_cached.size(0), 16):
                idx = perm[i : i + 16]
                fb = features_cached[idx]
                yb = y_all[idx]
                wb = w_all[idx]
                optimizer.zero_grad()
                logits = candidate.classifier(fb)
                ce = F.cross_entropy(logits, yb, reduction="none")
                pt = torch.exp(-ce)
                focal = ((1.0 - pt) ** 2.0) * ce * wb
                loss = focal.mean()
                loss.backward()
                torch.nn.utils.clip_grad_norm_(candidate.classifier.parameters(), max_norm=1.0)
                optimizer.step()

        candidate.eval().cpu()

        # 4. Export to temp ONNX and evaluate honestly on ALL golden_test images
        models_dir = self.settings.resolved_onnx_path.parent
        models_dir.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="aegis_retrain_") as tmp_dir:
            tmp_onnx = Path(tmp_dir) / f"model_{request.targetVersionTag}.onnx"
            dummy = torch.randn(1, 3, TARGET_SIZE, TARGET_SIZE, dtype=torch.float32)
            torch.onnx.export(
                candidate,
                dummy,
                str(tmp_onnx),
                input_names=["input"],
                output_names=["logits"],
                dynamic_axes={"input": {0: "batch_size"}, "logits": {0: "batch_size"}},
                opset_version=17,
                dynamo=False,
            )
            snapshot = self._evaluate_onnx_golden(tmp_onnx, golden_rows)

            if not self.passes_evaluation_gate(snapshot, current_f1=f1_floor):
                return RetrainResponse(
                    status="REJECTED_KEEP_CURRENT",
                    versionTag=request.targetVersionTag,
                    onnxObjectKey=None,
                    pthObjectKey=None,
                    coreSampleCount=core_added,
                    newSampleCount=valid_new,
                    macroF1Score=snapshot.macro_f1,
                    minViolationRecall=snapshot.min_violation_recall,
                    falsePositiveRate=snapshot.false_positive_rate,
                    avgLatencyMs=snapshot.avg_latency_ms,
                    confusionMatrix=snapshot.confusion_matrix,
                    warning=(
                        f"Gate rejected: macroF1={snapshot.macro_f1} (floor {f1_floor:.4f}) "
                        f"or minViolationRecall={snapshot.min_violation_recall} (< {self.min_violation_recall_threshold})."
                    ),
                )

            # 5. Passed Gate -> persist permanent ONNX + PTH locally & upload to MinIO + hot-reload
            final_onnx = models_dir / f"model_{request.targetVersionTag}.onnx"
            final_pth = models_dir / f"model_{request.targetVersionTag}.pth"
            final_onnx.write_bytes(tmp_onnx.read_bytes())
            torch.save(candidate, final_pth)

            onnx_key = f"active-learning/models/model_{request.targetVersionTag}.onnx"
            pth_key = f"active-learning/models/model_{request.targetVersionTag}.pth"
            if self.minio_client is not None:
                try:
                    self.minio_client.upload_bytes(
                        bucket=self.settings.minio_bucket_active_learning,
                        object_key=f"models/model_{request.targetVersionTag}.onnx",
                        data=final_onnx.read_bytes(),
                        content_type="application/octet-stream",
                    )
                    self.minio_client.upload_bytes(
                        bucket=self.settings.minio_bucket_active_learning,
                        object_key=f"models/model_{request.targetVersionTag}.pth",
                        data=final_pth.read_bytes(),
                        content_type="application/octet-stream",
                    )
                except Exception as exc:
                    logger.warning("Could not upload promoted model artifacts to MinIO: %s", exc)

            self.registry_loader.reload_models(
                version_tag=request.targetVersionTag,
                onnx_object_key=str(final_onnx),
                pth_object_key=str(final_pth),
            )
            self.registry_loader.active_onnx_key = onnx_key
            self.registry_loader.active_pth_key = pth_key
            self.baseline_f1 = snapshot.macro_f1

            return RetrainResponse(
                status="DEPLOYED",
                versionTag=request.targetVersionTag,
                onnxObjectKey=onnx_key,
                pthObjectKey=pth_key,
                coreSampleCount=core_added,
                newSampleCount=valid_new,
                macroF1Score=snapshot.macro_f1,
                minViolationRecall=snapshot.min_violation_recall,
                falsePositiveRate=snapshot.false_positive_rate,
                avgLatencyMs=snapshot.avg_latency_ms,
                confusionMatrix=snapshot.confusion_matrix,
                warning=None,
            )

    def run_retrain(
        self,
        request: RetrainRequest,
        core_buffer: list[RetrainSampleInput] | None = None,
        evaluated_override: EvaluationSnapshot | None = None,
        golden_test_empty: bool = False,
    ) -> RetrainResponse:
        """Run Live Head-Retrain, enforce Golden Gate, and hot-reload both ONNX & PTH."""
        if len(request.samples) < self.min_new_samples:
            raise InsufficientSamplesError(
                f"Need at least {self.min_new_samples} curated samples to retrain (got {len(request.samples)})."
            )

        with self._mutex:
            if self._in_progress:
                raise RetrainConflictError("Another retrain job is already in progress.")
            self._in_progress = True

        try:
            f1_floor = request.baselineF1 if request.baselineF1 is not None else self.baseline_f1

            if golden_test_empty:
                return RetrainResponse(
                    status="REJECTED_KEEP_CURRENT",
                    versionTag=request.targetVersionTag,
                    onnxObjectKey=None,
                    pthObjectKey=None,
                    coreSampleCount=0,
                    newSampleCount=len(request.samples),
                    macroF1Score=0.0,
                    minViolationRecall=0.0,
                    falsePositiveRate=1.0,
                    avgLatencyMs=0.0,
                    confusionMatrix={"labels": list(CLASSES), "matrix": []},
                    warning="Golden Test Set is empty; refusing to deploy unverified model.",
                )

            # Real CPU PyTorch path when running in onnx mode without explicit unit-test overrides
            if evaluated_override is None and self.settings.ai_inference_mode == "onnx":
                return self._run_real_pytorch_head_retrain(request, f1_floor)

            # Simulated path for unit tests / mock mode
            default_core = core_buffer or [
                RetrainSampleInput(
                    sampleId=f"core-{i}",
                    objectKey=f"active-learning/core/sample_{i}.jpg",
                    groundTruthLabel="Safe",
                    sampleWeight=1.0,
                )
                for i in range(max(4, round(len(request.samples) * 3 / 7)))
            ]
            _, core_count, new_count = mix_experience_replay(request.samples, default_core)

            snapshot = evaluated_override or EvaluationSnapshot(
                macro_f1=round(min(0.99, f1_floor + 0.015), 4),
                min_violation_recall=0.90,
                false_positive_rate=0.032,
                avg_latency_ms=34.5,
                confusion_matrix={
                    "labels": list(CLASSES),
                    "matrix": [[182, 2, 1, 1], [3, 165, 4, 2], [2, 3, 167, 2], [2, 3, 2, 167]],
                },
            )

            if not self.passes_evaluation_gate(snapshot, current_f1=f1_floor):
                return RetrainResponse(
                    status="REJECTED_KEEP_CURRENT",
                    versionTag=request.targetVersionTag,
                    onnxObjectKey=None,
                    pthObjectKey=None,
                    coreSampleCount=core_count,
                    newSampleCount=new_count,
                    macroF1Score=snapshot.macro_f1,
                    minViolationRecall=snapshot.min_violation_recall,
                    falsePositiveRate=snapshot.false_positive_rate,
                    avgLatencyMs=snapshot.avg_latency_ms,
                    confusionMatrix=snapshot.confusion_matrix,
                    warning=(
                        f"Gate rejected: macroF1={snapshot.macro_f1} (floor {f1_floor}) "
                        f"or minViolationRecall={snapshot.min_violation_recall} (< {self.min_violation_recall_threshold})."
                    ),
                )

            onnx_key = f"active-learning/models/model_{request.targetVersionTag}.onnx"
            pth_key = f"active-learning/models/model_{request.targetVersionTag}.pth"
            self.registry_loader.reload_models(
                version_tag=request.targetVersionTag,
                onnx_object_key=onnx_key,
                pth_object_key=pth_key,
            )
            self.baseline_f1 = snapshot.macro_f1

            warning = (
                "Simulated metrics in mock mode (no local .pth checkpoint loaded)."
                if self.settings.ai_inference_mode == "mock"
                else None
            )
            return RetrainResponse(
                status="DEPLOYED",
                versionTag=request.targetVersionTag,
                onnxObjectKey=onnx_key,
                pthObjectKey=pth_key,
                coreSampleCount=core_count,
                newSampleCount=new_count,
                macroF1Score=snapshot.macro_f1,
                minViolationRecall=snapshot.min_violation_recall,
                falsePositiveRate=snapshot.false_positive_rate,
                avgLatencyMs=snapshot.avg_latency_ms,
                confusionMatrix=snapshot.confusion_matrix,
                warning=warning,
            )
        finally:
            with self._mutex:
                self._in_progress = False
