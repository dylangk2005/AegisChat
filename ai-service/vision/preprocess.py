"""Tiền xử lý ảnh trước khi đưa vào MobileNetV3: xoay đúng chiều EXIF, resize letterbox giữ tỷ lệ và chuẩn hóa ImageNet.

Vì sao phải EXIF + Letterbox:
    Ảnh chụp dọc từ điện thoại thường mang cờ xoay EXIF; không xoay trước sẽ đưa ảnh ngang 90 độ vào mô hình.
    Letterbox chèn viền xám thay vì kéo dãn ép vuông, tránh làm méo hình vũ khí nhỏ ở cạnh ảnh.
"""

from __future__ import annotations

import io
from typing import Sequence, Union

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from core.base_plugin import InvalidMediaException

ImageInput = Union[bytes, bytearray, np.ndarray]

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
TARGET_SIZE = 224


def decode_to_rgb_array(image_bytes_or_array: ImageInput) -> np.ndarray:
    """Decode raw bytes or ndarray into an EXIF-oriented RGB uint8 ``(H, W, 3)`` array."""
    if isinstance(image_bytes_or_array, (bytes, bytearray)):
        if len(image_bytes_or_array) == 0:
            raise InvalidMediaException("Empty image payload (0 bytes).")
        try:
            with Image.open(io.BytesIO(image_bytes_or_array)) as img:
                img = ImageOps.exif_transpose(img).convert("RGB")
                arr = np.asarray(img, dtype=np.uint8)
                if arr.ndim != 3 or arr.shape[0] == 0 or arr.shape[1] == 0:
                    raise InvalidMediaException("Decoded image has invalid dimensions.")
                return arr
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise InvalidMediaException(f"Corrupt or unsupported image bytes: {exc}") from exc

    if isinstance(image_bytes_or_array, np.ndarray):
        arr = image_bytes_or_array
        if arr.size == 0:
            raise InvalidMediaException("Empty ndarray frame.")
        if arr.ndim == 2:
            arr = cv2.cvtColor(arr, cv2.COLOR_GRAY2RGB)
        elif arr.ndim == 3 and arr.shape[2] == 4:
            arr = cv2.cvtColor(arr, cv2.COLOR_RGBA2RGB)
        elif arr.ndim != 3 or arr.shape[2] != 3:
            raise InvalidMediaException(f"Unsupported ndarray shape: {arr.shape}")
        return arr.astype(np.uint8, copy=False)

    raise InvalidMediaException(f"Unsupported image input type: {type(image_bytes_or_array)}")


def letterbox_resize(rgb: np.ndarray, size: int = TARGET_SIZE) -> np.ndarray:
    """Resize RGB image to ``(size, size, 3)`` keeping aspect ratio with neutral padding."""
    h, w = rgb.shape[:2]
    scale = size / max(h, w)
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))
    resized = cv2.resize(rgb, (new_w, new_h), interpolation=cv2.INTER_LINEAR)

    canvas = np.full((size, size, 3), 114, dtype=np.uint8)
    top = (size - new_h) // 2
    left = (size - new_w) // 2
    canvas[top : top + new_h, left : left + new_w] = resized
    return canvas


def preprocess_image(image_bytes_or_array: ImageInput) -> np.ndarray:
    """Convert image bytes or ndarray into ``float32`` tensor of shape ``[1, 3, 224, 224]``."""
    rgb = decode_to_rgb_array(image_bytes_or_array)
    boxed = letterbox_resize(rgb, TARGET_SIZE)
    normalized = (boxed.astype(np.float32) / 255.0 - IMAGENET_MEAN) / IMAGENET_STD
    chw = np.transpose(normalized, (2, 0, 1))
    return np.expand_dims(chw, axis=0).astype(np.float32)


def preprocess_batch(items: Sequence[ImageInput]) -> np.ndarray:
    """Stack multiple images/frames into a single ``[B, 3, 224, 224]`` float32 batch."""
    if not items:
        raise InvalidMediaException("Cannot preprocess empty batch.")
    tensors = [preprocess_image(item)[0] for item in items]
    return np.stack(tensors, axis=0).astype(np.float32)
