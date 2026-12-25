"""Bộ phân loại giả lập 4 lớp tất định (deterministic) giữ nguyên chữ ký như ``OnnxClassifier``.

Giúp luồng Video (Nam) và toàn bộ Backend/Frontend chạy kiểm thử đầu-cuối trước khi gắn weight ONNX thật.
"""

from __future__ import annotations

import hashlib
from typing import Sequence

import numpy as np

from schemas import ClassProbabilities
from vision.preprocess import ImageInput, decode_to_rgb_array


class MockClassifier:
    """Deterministic hash/color-sensitive 4-class classifier with exact ONNX signature."""

    def predict_probs(self, image_bytes_or_array: ImageInput) -> ClassProbabilities:
        """Predict deterministic 4-class softmax probabilities summing to 1.0."""
        rgb = decode_to_rgb_array(image_bytes_or_array)

        # Deterministic signal: strong crimson dominance mimics Blood_Gore for smoke demos;
        # otherwise derive stable probabilities from SHA-256 of downsampled pixels.
        mean_r, mean_g, mean_b = rgb.mean(axis=(0, 1))
        if mean_r > 170 and mean_g < 70 and mean_b < 70:
            raw = np.array([0.08, 0.78, 0.07, 0.07], dtype=np.float64)
        else:
            small = rgb[:: max(1, rgb.shape[0] // 16), :: max(1, rgb.shape[1] // 16)]
            digest = hashlib.sha256(small.tobytes()).digest()
            # Bias toward Safe (~0.82-0.96) for ordinary images so normal chat passes cleanly.
            safe_logit = 2.0 + (digest[0] / 255.0) * 1.4
            blood_logit = -0.8 + (digest[1] / 255.0) * 1.1
            weapon_logit = -0.8 + (digest[2] / 255.0) * 1.1
            fight_logit = -0.8 + (digest[3] / 255.0) * 1.1
            logits = np.array([safe_logit, blood_logit, weapon_logit, fight_logit], dtype=np.float64)
            exp = np.exp(logits - logits.max())
            raw = exp / exp.sum()

        raw = raw / raw.sum()
        return ClassProbabilities(
            Safe=float(raw[0]),
            Blood_Gore=float(raw[1]),
            Weapon_Threat=float(raw[2]),
            Fighting_Assault=float(raw[3]),
        )

    def predict_batch_probs(self, items: Sequence[ImageInput]) -> list[ClassProbabilities]:
        """Predict probabilities for a mini-batch of frames/images."""
        return [self.predict_probs(item) for item in items]
