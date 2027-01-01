"""Bộ tách khung hình video 2 pha bằng FFmpeg/ffprobe qua pipe RAM và bảo vệ xóa thư mục tạm 3 lớp.

[TEMP-CLEANUP] Cơ chế chống đầy ổ đĩa:
    - Lớp 1: khối ``finally`` xóa ngay ``/tmp/aegis_jobs/{job_id}/`` ngay sau khi xong job.
    - Lớp 2: lúc khởi động worker gọi ``cleanup_all_jobs()`` quét sạch rác từ lần crash trước.
    - Lớp 3: ``sweep_stale_jobs()`` dọn bất kỳ thư mục nào tồn tại quá ``ttl_sec=600``.
"""

from __future__ import annotations

import logging
import re
import shutil
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

from core.base_plugin import InvalidMediaException

logger = logging.getLogger(__name__)

_JPEG_SOI = b"\xff\xd8"
_JPEG_EOI = b"\xff\xd9"
_PTS_RE = re.compile(r"pts_time:([0-9]+(?:\.[0-9]+)?)")


@dataclass
class ExtractedFrame:
    """Single decoded video frame kept in memory."""

    timestamp_sec: float
    frame_rgb: np.ndarray
    jpeg_bytes: bytes


class JobScratchManager:
    """Manages ``/tmp/aegis_jobs/{job_id}/`` with 3-layer cleanup guarantees."""

    def __init__(self, root_dir: Path, stale_ttl_sec: int = 600) -> None:
        self.root_dir = root_dir
        self.stale_ttl_sec = stale_ttl_sec

    def cleanup_all_jobs(self) -> int:
        """Layer 2 (Startup Sweep): delete any leftover job folders from prior crashes."""
        if not self.root_dir.exists():
            return 0
        removed = 0
        for entry in self.root_dir.iterdir():
            if entry.is_dir():
                shutil.rmtree(entry, ignore_errors=True)
                removed += 1
        return removed

    def sweep_stale_jobs(self, now_ts: float | None = None) -> int:
        """Layer 3 (TTL Reaper): remove job directories older than ``stale_ttl_sec``."""
        if not self.root_dir.exists():
            return 0
        now = time.time() if now_ts is None else now_ts
        removed = 0
        for entry in self.root_dir.iterdir():
            if not entry.is_dir():
                continue
            try:
                age = now - entry.stat().st_mtime
                if age >= self.stale_ttl_sec:
                    shutil.rmtree(entry, ignore_errors=True)
                    removed += 1
            except OSError:
                continue
        return removed

    def create_job_dir(self, job_id: str) -> Path:
        """Sweep stale folders and create an isolated directory for ``job_id``."""
        self.root_dir.mkdir(parents=True, exist_ok=True)
        self.sweep_stale_jobs()
        safe_id = re.sub(r"[^a-zA-Z0-9._-]", "_", job_id)
        job_dir = self.root_dir / safe_id
        job_dir.mkdir(parents=True, exist_ok=True)
        return job_dir

    @staticmethod
    def cleanup_job_dir(job_dir: Path | None) -> None:
        """Layer 1 (Finally): immediately delete the job folder after processing."""
        if job_dir is not None and job_dir.exists():
            shutil.rmtree(job_dir, ignore_errors=True)


def parse_mjpeg_stream(raw_bytes: bytes) -> list[bytes]:
    """Split concatenated JPEG images from FFmpeg ``image2pipe`` stdout."""
    frames: list[bytes] = []
    pos = 0
    while True:
        start = raw_bytes.find(_JPEG_SOI, pos)
        if start == -1:
            break
        end = raw_bytes.find(_JPEG_EOI, start + 2)
        if end == -1:
            break
        frames.append(raw_bytes[start : end + 2])
        pos = end + 2
    return frames


def parse_showinfo_timestamps(stderr_text: str) -> list[float]:
    """Extract real ``pts_time`` values emitted by FFmpeg ``showinfo`` filter."""
    return [round(float(m.group(1)), 3) for m in _PTS_RE.finditer(stderr_text)]


def _enforce_max_duration(duration: float, max_duration_sec: int) -> float:
    if duration > float(max_duration_sec):
        raise InvalidMediaException(
            f"Video duration {duration:.2f}s exceeds maximum allowed {max_duration_sec}s."
        )
    return max(0.0, duration)


def _probe_packet_span_sec(video_path: Path) -> float | None:
    """Measure duration from packet timestamps when the container header omits it.

    WEBM do trình duyệt ghi (MediaRecorder) thường không có ``duration`` trong header dù file hợp lệ.
    """
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "packet=pts_time",
        "-of",
        "csv=p=0",
        str(video_path),
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False, timeout=15)
    except subprocess.TimeoutExpired as exc:
        raise InvalidMediaException("ffprobe timed out reading video packets.") from exc
    timestamps: list[float] = []
    for line in proc.stdout.splitlines():
        try:
            timestamps.append(float(line.strip().rstrip(",")))
        except ValueError:
            continue
    return max(timestamps) - min(timestamps) if timestamps else None


def probe_duration_sec(video_path: Path, max_duration_sec: int = 60) -> float | None:
    """Validate video stream presence and enforce ``duration <= max_duration_sec`` via ffprobe."""
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=codec_type:format=duration",
        "-of",
        "default=noprint_wrappers=1",
        str(video_path),
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False, timeout=15)
    except FileNotFoundError as exc:
        raise InvalidMediaException("ffprobe binary is not installed on host/container.") from exc
    except subprocess.TimeoutExpired as exc:
        raise InvalidMediaException("ffprobe timed out probing video metadata.") from exc

    if proc.returncode != 0 or "codec_type=video" not in proc.stdout:
        raise InvalidMediaException(f"Corrupt video or missing video stream: {proc.stderr.strip()}")

    duration_match = re.search(r"duration=([^\r\n]+)", proc.stdout)
    if duration_match:
        raw_dur = duration_match.group(1).strip()
        if raw_dur and raw_dur != "N/A":
            try:
                duration = float(raw_dur)
            except ValueError:
                duration = None
            if duration is not None:
                return _enforce_max_duration(duration, max_duration_sec)

    span = _probe_packet_span_sec(video_path)
    return None if span is None else _enforce_max_duration(span, max_duration_sec)


def _decode_pipe_frames(raw_stdout: bytes, stderr_text: str) -> list[ExtractedFrame]:
    jpeg_chunks = parse_mjpeg_stream(raw_stdout)
    timestamps = parse_showinfo_timestamps(stderr_text)
    extracted: list[ExtractedFrame] = []
    for idx, chunk in enumerate(jpeg_chunks):
        buf = np.frombuffer(chunk, dtype=np.uint8)
        bgr = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if bgr is None or bgr.size == 0:
            continue
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        ts = timestamps[idx] if idx < len(timestamps) else float(idx)
        extracted.append(ExtractedFrame(timestamp_sec=ts, frame_rgb=rgb, jpeg_bytes=chunk))
    return extracted


def extract_phase1_keyframes(
    video_path: Path,
    max_duration_sec: int = 60,
    max_gap_sec: float = 2.0,
    max_frames: int = 60,
) -> list[ExtractedFrame]:
    """Phase 1: Decode I-frames via RAM pipe; supplement sparse single-shot spans > 2s."""
    duration = probe_duration_sec(video_path, max_duration_sec=max_duration_sec)

    # First try fast I-frame-only decode (10-20x lighter than full decode).
    cmd_iframes = [
        "ffmpeg",
        "-hide_banner",
        "-skip_frame",
        "nokey",
        "-i",
        str(video_path),
        "-vf",
        "showinfo",
        "-fps_mode",
        "vfr",
        "-frames:v",
        str(max_frames),
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "-q:v",
        "4",
        "pipe:1",
    ]
    try:
        proc = subprocess.run(cmd_iframes, capture_output=True, check=False, timeout=30)
    except FileNotFoundError as exc:
        raise InvalidMediaException("ffmpeg binary is not installed on host/container.") from exc
    except subprocess.TimeoutExpired as exc:
        raise InvalidMediaException("ffmpeg Phase 1 timed out.") from exc

    if proc.returncode != 0:
        raise InvalidMediaException(f"ffmpeg Phase 1 failed: {proc.stderr.decode('utf-8', 'ignore')[-400:]}")

    frames = _decode_pipe_frames(proc.stdout, proc.stderr.decode("utf-8", "ignore"))

    # If video is single-shot with sparse keyframes (gaps > max_gap_sec), fallback to 0.5-1 fps pipe.
    has_sparse_gap = False
    if duration is not None and duration > max_gap_sec:
        if len(frames) <= 1:
            has_sparse_gap = True
        else:
            gaps = [frames[i + 1].timestamp_sec - frames[i].timestamp_sec for i in range(len(frames) - 1)]
            if any(g > max_gap_sec for g in gaps) or (duration - frames[-1].timestamp_sec > max_gap_sec):
                has_sparse_gap = True

    if has_sparse_gap or not frames:
        fallback_fps = 1.0 if (duration is None or duration <= 30.0) else 0.5
        cmd_dense = [
            "ffmpeg",
            "-hide_banner",
            "-i",
            str(video_path),
            "-vf",
            f"fps={fallback_fps},showinfo",
            "-frames:v",
            str(max_frames),
            "-f",
            "image2pipe",
            "-vcodec",
            "mjpeg",
            "-q:v",
            "4",
            "pipe:1",
        ]
        proc2 = subprocess.run(cmd_dense, capture_output=True, check=False, timeout=30)
        if proc2.returncode == 0:
            dense_frames = _decode_pipe_frames(proc2.stdout, proc2.stderr.decode("utf-8", "ignore"))
            if dense_frames:
                frames = dense_frames

    if not frames:
        raise InvalidMediaException("No decodable video frames found in media.")
    return frames


def extract_phase2_zoom(
    video_path: Path,
    start_sec: float,
    window_sec: float = 3.0,
    zoom_fps: float = 3.5,
) -> list[ExtractedFrame]:
    """Phase 2: Seek to suspicious segment ``[start_sec, start_sec + window_sec]`` at 3-4 fps."""
    clamped_start = max(0.0, start_sec)
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-ss",
        f"{clamped_start:.2f}",
        "-t",
        f"{window_sec:.2f}",
        "-i",
        str(video_path),
        "-vf",
        f"fps={zoom_fps},showinfo",
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "-q:v",
        "3",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=False, timeout=20)
    if proc.returncode != 0:
        return []
    frames = _decode_pipe_frames(proc.stdout, proc.stderr.decode("utf-8", "ignore"))
    # Re-offset timestamps relative to clamped_start since input-seeking resets pts_time near 0.
    return [
        ExtractedFrame(
            timestamp_sec=round(clamped_start + f.timestamp_sec, 2),
            frame_rgb=f.frame_rgb,
            jpeg_bytes=f.jpeg_bytes,
        )
        for f in frames
    ]
