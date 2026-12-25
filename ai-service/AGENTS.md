# AegisChat — AI Microservice Agent Rules (`ai-service/`)

> Kế thừa toàn bộ quy tắc tại `../AGENTS.md`. File này khóa chi tiết kỹ thuật cho **Python 3.14 + FastAPI + ONNX**.

## 1. Stack & Môi trường Chuẩn
- **Runtime:** Python 3.14 (`3.14.3+`, fallback `3.11`/`3.12` nếu wheel `torch`/`onnxruntime` chưa hỗ trợ), luôn cài và chạy trong `ai-service/.venv/`.
- **Framework:** FastAPI (`uvicorn main:app --port 8090`), `aio-pika` (RabbitMQ), `redis`, `minio`, `onnxruntime`, `torch` (CPU), `opencv-python-headless`, `imagehash`, `pytest`.
- **Chế độ chạy:** Hỗ trợ `AI_INFERENCE_MODE=mock` (mặc định khi chưa có file `.onnx` thật, dùng `MockClassifier`) và `onnx` (suy luận MobileNetV3-Large ONNX `< 100ms` trên CPU).

## 2. Kiến trúc AI & Ràng buộc Nghiệp vụ
- **Plugin Pattern (`core/base_plugin.py`):** Mọi bộ kiểm duyệt (`ImagePlugin`, `VideoPlugin`, và tương lai Text/Audio) phải kế thừa `BaseModerationPlugin` và trả về cấu trúc chuẩn `ModerationResult` khớp `schemas.py` và L1 Contract.
- **4 Lớp Phân loại Cố định:** `Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault` (tổng xác suất softmax = `1.0`).
- **Quy tắc Cache:** Redis chỉ cache theo khóa `SHA-256` của file gốc. **CẤM** dùng `dHash`/`pHash` làm cache bỏ qua kiểm duyệt cho ảnh sạch.
- **Video Pipeline (`video/`):** FFmpeg 2 pha (Pha 1: `I-frame` + bù `> 2s` → lọc tĩnh bằng Grid Motion Diff `4×4` → mini-batch ONNX + Early Stopping theo batch; Pha 2: Zoom-in `3–4 fps` quanh vùng nghi ngờ + Temporal Window $W=3$) → xuất `violated_segments` và evidence frame; file video tải 1 lần vào `/tmp/aegis_jobs/{job_id}/`, frame đọc qua RAM pipe và dọn `/tmp` 3 lớp.
- **XAI & Retrain (`xai/`, `retrain/`):** Grad-CAM (PyTorch model/hook trên ảnh & khung vi phạm nặng nhất + `activation_bbox`, hỗ trợ on-demand fallback khi Cache Hit), Dynamic Threshold (`trust_score` + guard $P_{\text{Safe}} \ge 0.70$), Entropy/Margin ranh giới `Safe`-vs-`Violent`, Live Head-Retrain (Backbone Freezing + min 10 mẫu + Experience Replay 70/30 + Golden Test gate `F1` & `Recall >= 0.85` + Hot-Reload/Rollback đồng bộ cả `.onnx` & `.pth`).
- **CẤM** gọi bất kỳ API AI kiểm duyệt bên thứ 3 nào.

## 3. Phân vùng Sở hữu trong `ai-service/`
- **Hải:** `requirements.txt`, `main.py`, `schemas.py`, `core/`, `xai/`, `retrain/`, `models/README.md`, `tests/test_xai_*.py`, `tests/test_retrain_*.py`.
- **Tâm:** `vision/` (`mock_classifier.py`, `onnx_classifier.py`, `preprocess.py`, `train_colab.ipynb`) & `tests/test_vision_*.py`.
- **Nam:** `video/` (`ffmpeg_extractor.py`, `motion_filter.py`, `temporal_agg.py`, `video_plugin.py`) & `tests/test_video_*.py`.
- **Lưu ý giữ tương thích:** Tâm tuyệt đối giữ nguyên chữ ký hàm công khai của `MockClassifier` để pipeline Video của Nam không bị gãy khi chuyển sang ONNX thật.

## 4. Chất lượng Code & Unit Test
- Type hints đầy đủ (`from __future__ import annotations` hoặc Python 3.14 typing chuẩn) + **Google Docstring** giải thích lý do và công thức toán học AI (Entropy, Margin, Dynamic Threshold, Hamming, Sliding Window).
- Viết unit test bằng **`pytest`** (`pytest-asyncio` cho hàm async) trong `ai-service/tests/`.
- Không commit file `.onnx`, `.pth`, `.pt` hoặc ảnh/video thử nghiệm.
