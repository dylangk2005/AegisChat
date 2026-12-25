"""Bộ lọc khung hình tĩnh theo lưới 4x4 (Grid Motion Diff), thay thế dHash toàn khung ở Pha 1.

Vì sao dùng lưới 4x4 thay dHash toàn ảnh:
    Nếu 85% khung hình đứng yên (camera cố định) và chỉ có hành động nhỏ ở góc ảnh (rút hung khí),
    dHash toàn cục rất dễ bỏ sót. Chia ảnh 64x64 thành 16 ô 4x4 và giữ khung hình khi BẤT KỲ ô nào
    thay đổi vượt ngưỡng giúp bảo toàn chuyển động cục bộ mà vẫn loại bỏ khung hình trùng lặp.
"""

from __future__ import annotations

import cv2
import numpy as np

from video.ffmpeg_extractor import ExtractedFrame


def _to_grid_blocks(frame_rgb: np.ndarray, thumb_size: int = 64, grid_size: int = 4) -> np.ndarray:
    """Convert RGB frame into ``(grid_size * grid_size, cell_h, cell_w)`` float32 blocks."""
    gray = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2GRAY)
    small = cv2.resize(gray, (thumb_size, thumb_size), interpolation=cv2.INTER_AREA).astype(np.float32)
    cell = thumb_size // grid_size
    blocks: list[np.ndarray] = []
    for r in range(grid_size):
        for c in range(grid_size):
            blocks.append(small[r * cell : (r + 1) * cell, c * cell : (c + 1) * cell])
    return np.stack(blocks, axis=0)


def filter_static_frames(
    frames: list[ExtractedFrame],
    block_diff_threshold: float = 8.0,
    thumb_size: int = 64,
    grid_size: int = 4,
) -> tuple[list[ExtractedFrame], float]:
    """Filter static consecutive frames via 4x4 grid difference; always keep first frame.

    Returns:
        ``(kept_frames, dedup_saved_ratio)``
    """
    if not frames:
        return [], 0.0

    kept: list[ExtractedFrame] = [frames[0]]
    prev_blocks = _to_grid_blocks(frames[0].frame_rgb, thumb_size=thumb_size, grid_size=grid_size)

    for frame in frames[1:]:
        curr_blocks = _to_grid_blocks(frame.frame_rgb, thumb_size=thumb_size, grid_size=grid_size)
        per_block_diff = np.mean(np.abs(curr_blocks - prev_blocks), axis=(1, 2))
        if float(np.max(per_block_diff)) >= block_diff_threshold:
            kept.append(frame)
            prev_blocks = curr_blocks

    total = len(frames)
    saved_ratio = round((total - len(kept)) / total, 4) if total > 0 else 0.0
    return kept, saved_ratio
