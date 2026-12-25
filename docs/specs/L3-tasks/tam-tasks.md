---
id: L3-TAM
level: L3
owner: tam
status: approved
approved_by: hai
updated: 2026-12-15
superseded_by: null
---
# L3 Tasks — Tâm (Vision AI & Luồng Kiểm duyệt Ảnh)

> **Quy tắc:** Chỉ đánh dấu `[x]` sau khi đã chạy DoD tương ứng. Chỉ sửa file thuộc vùng **Tâm** (`AGENTS.md`: `dataset/`, `ai-service/vision/`, `backend/.../media/image/`, `frontend/src/components/chat/image/`).

---

## F06 — Dataset (90/10), MobileNetV3-Large ONNX & `ImagePlugin`
- [ ] **T-01:** Hoàn thiện hướng dẫn & script chuẩn hóa dataset (`dataset/scripts/prepare_dataset.py`): lọc ảnh hỏng, khử trùng `SHA-256`, bổ sung ảnh game/anime/meme + ảnh bẫy vào `Safe`, chia `70/15/15` theo `source_group`/`video_id` (chống lộ đề) xuất `dataset/manifest.csv`
  - **File:** `dataset/README.md`, `dataset/scripts/prepare_dataset.py`, `dataset/manifest.csv`
  - **DoD:** Chạy thử script trên thư mục ảnh mẫu tạo ra `manifest.csv` đủ cột `filepath,label,split,sha256,source_group` không trùng `source_group` hay hash giữa Train và Golden Test.
- [ ] **T-02:** Cài đặt `preprocess.py` (auto-orient EXIF + letterbox `224x224`, hỗ trợ batch), `mock_classifier.py`, `onnx_classifier.py` và `image_plugin.py` (kế thừa `BaseModerationPlugin`, giữ ổn định chữ ký `predict_probs` cho Nam) + Unit Test `pytest`
  - **File:** `ai-service/vision/preprocess.py`, `ai-service/vision/mock_classifier.py`, `ai-service/vision/onnx_classifier.py`, `ai-service/vision/image_plugin.py`, `ai-service/tests/test_vision_classifier.py`
  - **DoD:** `pytest tests/test_vision_classifier.py` pass (tensor `[1, 3, 224, 224]`, tổng softmax `= 1.0`, `ImagePlugin` xử lý job từ `moderation.image.queue` với `MockClassifier`).
- [ ] **T-03:** Viết notebook train 2 giai đoạn trên Google Colab (`train_colab.ipynb`), xuất `model_v1.0.onnx` + `model_v1.0.pth` đưa lên Google Drive nhóm, đo F1-Macro & Latency CPU `< 100ms`
  - **File:** `ai-service/vision/train_colab.ipynb`
  - **DoD:** Khi đặt `model_v1.0.onnx` vào `ai-service/models/` và bật `AI_INFERENCE_MODE=onnx`, `GET /health` báo `"mode": "onnx"` và suy luận ảnh `< 100ms`.

## F07 — Luồng Upload Ảnh, Lưu `SHA-256` & API Khiếu nại (Java)
- [ ] **T-04:** Cài đặt `ImageUploadController` & `ImageModerationService` (`JPEG/PNG/WEBP <= 10MB`, check `trust_score >= 20`, upload MinIO `raw-media`, tính `SHA-256` lưu MongoDB `PENDING`, đẩy `moderation.image.queue`)
  - **File:** `backend/src/main/java/com/aegischat/media/image/ImageUploadController.java`, `backend/src/main/java/com/aegischat/media/image/ImageModerationService.java`
  - **DoD:** `02-image-upload-and-appeal.http` upload ảnh trả `202 Accepted` và Worker xử lý trả kết quả cập nhật status.
- [ ] **T-05:** Cài đặt `AppealController` (`POST /api/v1/messages/{msgId}/appeal`) & viết Unit Test JUnit 5 cho luồng Ảnh và Appeal
  - **File:** `backend/src/main/java/com/aegischat/media/image/AppealController.java`, `backend/src/test/java/com/aegischat/media/image/ImageModerationServiceTest.java`, `backend/src/test/java/com/aegischat/media/image/AppealControllerTest.java`
  - **DoD:** `mvn test -Dtest="*Image*,*Appeal*"` pass 100%.

## F08 — Giao diện Ảnh Chat & Modal Khiếu nại (React)
- [ ] **T-06:** Cài đặt `ImageUploader.tsx` (chặn khi `trustScore < 20`, kiểm tra định dạng/`10MB`) và `ImageMessageBubble.tsx` (`MINOR` ẩn chặt không `<img>`/không nút mở; `ADULT` 3 mức `SAFE`/`BLURRED`+mở khóa/`BLOCKED`)
  - **File:** `frontend/src/components/chat/image/ImageUploader.tsx`, `frontend/src/components/chat/image/ImageMessageBubble.tsx`
  - **DoD:** `npx tsc --noEmit && npm run build` pass; test trực quan 2 tài khoản `kid_demo` (`MINOR`) và `tam` (`ADULT`).
- [ ] **T-07:** Cài đặt `AppealModal.tsx` (`FALSE_POSITIVE_APPEAL` / `FALSE_NEGATIVE_REPORT`) dùng `shadcn/ui` + `Lucide` theo đúng `DESIGN_SYSTEM.md`
  - **File:** `frontend/src/components/chat/image/AppealModal.tsx`
  - **DoD:** Bấm *"Báo cáo AI nhận diện nhầm"* tạo thành công ticket xuất hiện trên hàng chờ `ADMIN`.
