---
id: F06
level: L2
owner: tam
status: approved
approved_by: hai
updated: 2026-12-15
superseded_by: null
---
# F06: Chuẩn hóa Dataset (90/10), Train MobileNetV3-Large & Xuất ONNX (`ImagePlugin`)

- **Phụ trách:** Tâm
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `03-api-rabbitmq-stomp-contract.md`

---

## 1. Mục tiêu
Chuẩn bị bộ dữ liệu 4 lớp (`Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault`) gồm 90% nguồn mở + 10% ảnh bẫy, huấn luyện mô hình **MobileNetV3-Large** 2 giai đoạn trên Google Colab, xuất ra `.onnx` chạy `< 100ms` trên CPU, và cài đặt `preprocess.py`, `onnx_classifier.py`, `mock_classifier.py` tương thích `BaseModerationPlugin`.

## 2. Luồng xử lý
1. **Chuẩn hóa Dataset (`dataset/scripts/prepare_dataset.py`):**
   - Gom ảnh nguồn mở (`RLVS`, `RWF-2000`, `Sohas Weapon`, `Blood/Gore`, `COCO/ImageNet` + **ảnh chụp game FPS/MOBA, anime, meme, screenshot** cho nhãn `Safe`) và bổ sung ~10–15% ảnh bẫy trong lớp `Safe` (*sốt cà chua, tương ớt, dưa hấu, dao cắt bánh kem, súng nước*).
   - Kiểm tra ảnh hỏng (OpenCV/Pillow), khử trùng bằng `SHA-256`, và **chia cố định `70% Train / 15% Validation / 15% Golden Test Set` theo `source_group` / `video_id`** (các khung cắt từ cùng 1 video bắt buộc nằm cùng 1 tập, chống tuyệt đối *Data Leakage*), xuất `dataset/manifest.csv` (`filepath,label,split,sha256,source_group`).
2. **Train 2 giai đoạn trên Google Colab (`ai-service/vision/train_colab.ipynb`):**
   - Augmentation (chỉ áp dụng trên tập Train): Resize `224×224`, lật ngang, xoay `±15°`, đổi sáng, nén JPEG nhẹ.
   - Giai đoạn 1 (Warm-up 5 epoch): khóa Backbone ImageNet, train lớp đầu ra 4 lớp (`lr = 1e-3`).
   - Giai đoạn 2 (Fine-tune 15–20 epoch): mở khóa 2–3 tầng cuối, `lr = 1e-4`, `Cosine Annealing` + `Focal Loss`.
   - Đo `F1-Macro`, `Confusion Matrix` trên Golden Test Set; đo latency PyTorch vs ONNX CPU; xuất `model_v1.0.onnx` và `model_v1.0.pth` đưa lên Google Drive nhóm.
3. **Module Suy luận (`ai-service/vision/`):**
   - `preprocess.py`: Tự xoay theo **EXIF Orientation**, decode RGB, resize **letterbox** `224×224` (giữ tỷ lệ ảnh, tránh bóp méo vật thể nhỏ), chuẩn hóa mean/std ImageNet (`float32`, hỗ trợ cả đơn ảnh `[1, 3, 224, 224]` và mini-batch `[B, 3, 224, 224]`).
   - `mock_classifier.py`: Trả xác suất 4 lớp tất định theo hash/từ khóa mẫu để **Nam** test pipeline Video không cần chờ model thật (hỗ trợ cả đơn ảnh và batch).
   - `onnx_classifier.py`: Nạp `.onnx` bằng `onnxruntime.InferenceSession`, hỗ trợ `predict_probs` và `predict_batch_probs` (Softmax tổng `= 1.0`), hoán đổi sang `MockClassifier` khi `AI_INFERENCE_MODE=mock`.
   - `image_plugin.py`: Kế thừa `BaseModerationPlugin`, nối pipeline: `SHA-256 Redis check → preprocess → classifier → Hải's XAI & DynamicThreshold → ModerationResult`.

## 3. Đầu vào / Đầu ra
- **Input:** `image_bytes` (hoặc `np.ndarray` khung hình từ Nam), `context` (`sender_trust_score`, `global_config`).
- **Output:** Vector Softmax 4 lớp `{ Safe, Blood_Gore, Weapon_Threat, Fighting_Assault }` (tổng `= 1.0`) và `ModerationResult` đầy đủ cho `moderation.result.queue`.

## 4. Edge Cases
- Ảnh corrupt / 0 byte / định dạng không đọc được → raise `InvalidMediaException` để đẩy DLQ an toàn, không làm crash worker.
- Ảnh PNG có 4 kênh RGBA hoặc ảnh grayscale 1 kênh → tự động convert `RGB` trước khi resize.
- **Giữ nguyên chữ ký hàm `predict_probs(image_bytes_or_array)`** giữa `MockClassifier` và `OnnxClassifier` để `VideoPlugin` của Nam chạy thông suốt khi chuyển đổi chế độ.

## 5. File được phép đụng
- `dataset/README.md`, `dataset/scripts/prepare_dataset.py`, `dataset/manifest.csv`
- `ai-service/vision/` (`mock_classifier.py`, `onnx_classifier.py`, `preprocess.py`, `image_plugin.py`, `train_colab.ipynb`)
- `ai-service/tests/test_vision_classifier.py`
- *(Không sửa `core/`, `xai/`, `retrain/`, `schemas.py`, `main.py`, `requirements.txt` — các file này thuộc Hải).*

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- `pytest` (`test_vision_classifier.py`): test `preprocess.py` tự xoay EXIF + letterbox ra tensor `[1, 3, 224, 224]` `float32` (và batch `[B, 3, 224, 224]`); test `MockClassifier` trả đủ 4 lớp có tổng `abs(sum - 1.0) < 1e-5`; test ảnh RGBA/corrupt.
- Khi có `model_v1.0.onnx`: latency suy luận trên CPU `< 100ms` / ảnh; `Golden Test Set` lưu cố định trong `dataset/manifest.csv`.
