"""Bộ phân loại MobileNetV3-Large 4 lớp chạy bằng ONNX Runtime trên CPU, hỗ trợ mini-batch và hot-reload an toàn luồng."""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Protocol, Sequence

import numpy as np
import onnxruntime as ort

from core.config import Settings, get_settings
from schemas import ClassProbabilities
from vision.mock_classifier import MockClassifier
from vision.preprocess import ImageInput, preprocess_batch, preprocess_image


class VisionClassifierProtocol(Protocol):
    """Shared contract preserved across MockClassifier and OnnxClassifier."""

    def predict_probs(self, image_bytes_or_array: ImageInput) -> ClassProbabilities: ...
    def predict_batch_probs(self, items: Sequence[ImageInput]) -> list[ClassProbabilities]: ...


def _softmax_rows(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exps = np.exp(shifted)
    return exps / np.sum(exps, axis=-1, keepdims=True)


class OnnxClassifier:
    """CPU-optimized ONNX Runtime MobileNetV3-Large classifier supporting mini-batches."""

    def __init__(self, model_path: Path) -> None:
        if not model_path.exists():
            raise FileNotFoundError(f"ONNX model not found at {model_path}")
        self._lock = threading.Lock()
        self.model_path = model_path
        self._session = self._create_session(model_path)
        self._input_name = self._session.get_inputs()[0].name

    @staticmethod
    def _create_session(model_path: Path) -> ort.InferenceSession:
        opts = ort.SessionOptions()
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        return ort.InferenceSession(str(model_path), sess_options=opts, providers=["CPUExecutionProvider"])

    def reload_session(self, new_model_path: Path) -> None:
        """Thread-safe hot-swap of ONNX InferenceSession."""
        new_session = self._create_session(new_model_path)
        with self._lock:
            self._session = new_session
            self._input_name = new_session.get_inputs()[0].name
            self.model_path = new_model_path

    def predict_probs(self, image_bytes_or_array: ImageInput) -> ClassProbabilities:
        """Run single-image ONNX inference and return 4-class probabilities."""
        tensor = preprocess_image(image_bytes_or_array)
        with self._lock:
            outputs = self._session.run(None, {self._input_name: tensor})
        probs = _softmax_rows(np.asarray(outputs[0], dtype=np.float64))[0]
        return ClassProbabilities(
            Safe=float(probs[0]),
            Blood_Gore=float(probs[1]),
            Weapon_Threat=float(probs[2]),
            Fighting_Assault=float(probs[3]),
        )

    def predict_batch_probs(self, items: Sequence[ImageInput]) -> list[ClassProbabilities]:
        """Run batched ONNX inference ``[B, 3, 224, 224]`` for high CPU throughput."""
        batch_tensor = preprocess_batch(items)
        with self._lock:
            outputs = self._session.run(None, {self._input_name: batch_tensor})
        probs_batch = _softmax_rows(np.asarray(outputs[0], dtype=np.float64))
        return [
            ClassProbabilities(
                Safe=float(row[0]),
                Blood_Gore=float(row[1]),
                Weapon_Threat=float(row[2]),
                Fighting_Assault=float(row[3]),
            )
            for row in probs_batch
        ]


def get_vision_classifier(settings: Settings | None = None) -> VisionClassifierProtocol:
    """Return ``MockClassifier`` or ``OnnxClassifier`` according to ``AI_INFERENCE_MODE``."""
    cfg = settings or get_settings()
    if cfg.ai_inference_mode == "onnx" and cfg.resolved_onnx_path.exists():
        return OnnxClassifier(cfg.resolved_onnx_path)
    return MockClassifier()
