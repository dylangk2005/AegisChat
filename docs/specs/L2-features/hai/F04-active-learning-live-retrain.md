---
id: F04
level: L2
owner: hai
status: approved
approved_by: hai
updated: 2026-12-15
superseded_by: null
---
# F04: Vòng lặp Học Chủ động (`Active Learning`) & Live Head-Retrain (`v1.0 → v1.1`)

- **Phụ trách:** Hải (Trưởng nhóm)
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `02-database-polyglot.md`, `03-api-rabbitmq-stomp-contract.md`

---

## 1. Mục tiêu
Cho phép `SUPER_ADMIN` kích hoạt huấn luyện lại trực tiếp lớp đầu ra (**Live Head-Retrain**) trên các mẫu thực tế do `ADMIN` đã gán nhãn chuẩn (`TRAINING_SAMPLES`) trong ~15–30 giây, tự động kiểm định trên **Golden Test Set**, xuất `.onnx` mới và **Hot-Reload** (hoặc **Rollback**) không cần tắt server.

## 2. Luồng xử lý
1. **Thu thập mẫu (`TRAINING_SAMPLES`):**
   - Từ `APPEAL` hoặc `UNCERTAIN_AUTO_FLAG` / `VIDEO_FRAME` sau khi `ADMIN` duyệt và chọn `ground_truth_label` (`sample_weight = 2.0` cho ca từng đoán sai).
   - `SUPER_ADMIN` duyệt danh sách `PENDING_CURATION` → chuyển thành `READY_FOR_TRAIN`.
2. **Kích hoạt Retrain (`POST /api/v1/super-admin/ai/retrain` → `POST /internal/v1/retrain`):**
   - Yêu cầu tối thiểu `>= 10` mẫu `READY_FOR_TRAIN` (tránh overfit cục bộ khi mới có vài ảnh). Spring Boot gom các mẫu `READY_FOR_TRAIN`, gọi FastAPI kèm `X-Internal-Api-Key`.
   - FastAPI tải các mẫu mới từ MinIO (`active-learning` / `raw-media`) và trộn với **Core Replay Buffer** theo tỷ lệ **70% mẫu mới + 30% mẫu gốc cũ** để chống *Catastrophic Forgetting*.
   - Nạp checkpoint PyTorch `.pth` hiện hành, **đóng băng Backbone MobileNetV3** (`requires_grad = False`), chỉ fine-tune tầng Classifier Head trong 5–10 epoch với **Focal Loss** ($\gamma = 2.0$).
3. **Evaluation Gate & Hot-Reload / Rollback:**
   - Chấm `macro_f1_score`, `recall` từng lớp bạo lực (`Blood_Gore`, `Weapon_Threat`, `Fighting_Assault`), `false_positive_rate`, `avg_latency_ms`, `confusion_matrix` trên **Golden Test Set** cố định.
   - Chỉ deploy khi **`F1_new >= F1_old` VÀ `min_violation_recall >= 0.85`** (không đánh đổi tụt khả năng bắt bạo lực): xuất cả `model_v1.x.onnx` và `model_v1.x.pth`, upload MinIO (`active-learning/models/`), **Hot-Reload** đồng bộ cả `InferenceSession` và PyTorch checkpoint bằng `threading.Lock`, trả `DEPLOYED`. Spring Boot lưu `MODEL_VERSIONS` (`onnx_object_key`, `pth_object_key`, `is_active = true`), đánh dấu samples `TRAINED` và ghi `AUDIT_LOGS`.
   - Nếu không đạt ngưỡng Gate: trả `REJECTED_KEEP_CURRENT`, không thay thế session đang chạy.
   - **Rollback (`POST /api/v1/super-admin/ai/rollback/{versionId}`):** Spring Boot trỏ `is_active = true` về bản cũ và gọi FastAPI `POST /internal/v1/reload` kèm cả `onnxObjectKey` và `pthObjectKey`.

## 3. Đầu vào / Đầu ra
- **Input:** `RetrainRequest { targetVersionTag, samples: [{ sampleId, objectKey, groundTruthLabel, sampleWeight }] }`.
- **Output:** `RetrainResponse { status, versionTag, onnxObjectKey, pthObjectKey, coreSampleCount, newSampleCount, macroF1Score, falsePositiveRate, avgLatencyMs, confusionMatrix }`.

## 4. Edge Cases
- Chưa có file `.pth` hoặc Replay Buffer trên máy (hoặc đang ở chế độ `mock`): trả kết quả mô phỏng cấu trúc hợp lệ kèm cảnh báo rõ để tránh crash demo, đồng thời ghi log trạng thái.
- Hai `SUPER_ADMIN` bấm Retrain cùng lúc: khóa bằng `retrain_in_progress` mutex (`409 Conflict` nếu đang chạy).
- Golden Test Set bị rỗng → từ chối deploy (`REJECTED_KEEP_CURRENT`), không bao giờ ghi đè model đang chạy bằng model chưa kiểm định.

## 5. File được phép đụng
- `ai-service/retrain/` (`head_retrainer.py`, `model_registry_loader.py`)
- `ai-service/main.py` (endpoints `/internal/v1/retrain`, `/internal/v1/reload`)
- `backend/src/main/java/com/aegischat/admin/` (`SuperAdminAiController.java`, `ModelLifecycleService.java`, `TrainingSampleService.java`)
- `ai-service/tests/test_retrain_gate.py`

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- `pytest` (`test_retrain_gate.py`): test trộn 70/30 Replay Buffer, test chặn Retrain nếu `< 10` mẫu, test Evaluation Gate từ chối deploy khi `F1_new < F1_old` hoặc Recall bạo lực tụt `< 0.85`, và test Hot-Reload/Rollback đồng bộ cả `.onnx` và `.pth`.
- Gọi `.http` `POST /api/v1/super-admin/ai/retrain` nhận response hợp lệ và cập nhật `model_versions` trong PostgreSQL.
