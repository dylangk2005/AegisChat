---
id: F10
level: L2
owner: nam
status: approved
approved_by: hai
updated: 2026-12-15
superseded_by: null
---
# F10: Luồng Upload, Queue Video Riêng, Lưu `video_analysis` & Chặn Stream Bảo vệ

- **Phụ trách:** Nam
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `02-database-polyglot.md`, `03-api-rabbitmq-stomp-contract.md`

---

## 1. Mục tiêu
Xây dựng luồng xử lý Video phía Java Spring Boot: upload Video (`MP4/WEBM <= 50MB`, tối đa `60s`), đẩy vào hàng đợi riêng `moderation.video.queue` (cô lập hoàn toàn khỏi luồng ảnh/text), lưu chi tiết `video_analysis` (`violated_segments`) vào MongoDB, và chặn stream Video (`403` / `mediaUrl = null`) đối với `MINOR` non-`SAFE` hoặc mọi tài khoản khi `BLOCKED`.

## 2. Luồng xử lý
1. **Upload Video (`POST /api/v1/messages/media` với `mediaType = VIDEO`):**
   - Kiểm tra user thuộc phòng và `trust_score >= 20` (nếu `< 20` hoặc đang khóa media → `403`).
   - Validate MIME (`video/mp4`, `video/webm`), dung lượng `<= 50MB` và **thời lượng thật `<= 60s`** (kiểm tra bằng `ffprobe` hoặc metadata an toàn trước khi đẩy sang RabbitMQ).
   - Lưu file gốc lên MinIO `raw-media`, ghi document `chat_messages` (`message_type = VIDEO`, `moderation_status = PENDING`) vào MongoDB.
   - Áp dụng Pre-moderation cứng nếu `sender.trustScore < 50` (không phát skeleton tới người nhận).
   - Đẩy `ModerationJob` vào `aegis.mod.exchange` với `routingKey = mod.video` (`moderation.video.queue`), trả **`202 Accepted`**.
2. **Nhận kết quả Video & Lưu `video_analysis`:**
   - Khi `moderation.result.queue` trả về kết quả `mediaType == VIDEO`, đảm bảo `ai_metadata.video_analysis` (các đoạn `violated_segments`, `dedup_saved_ratio`, `early_stopped`, `peak_timestamp_sec`) được lưu đầy đủ vào MongoDB và phát STOMP realtime qua lớp lọc bảo vệ.
3. **Stream Video an toàn (`GET /api/v1/messages/media/{messageId}/stream`):**
   - Kiểm tra quyền thành viên phòng (hoặc `ADMIN`/`SUPER_ADMIN`).
   - Nếu `moderation_status` là `BLOCKED` hoặc `OVERRIDDEN_BLOCKED` và caller là `USER` → trả **`403 Forbidden`**.
   - Nếu caller là `MINOR` và `moderation_status` chưa phải `SAFE`/`OVERRIDDEN_SAFE` → trả **`403 Forbidden`**.
   - Nếu hợp lệ: hỗ trợ HTTP Range (`206 Partial Content`) hoặc redirect/stream qua presigned URL MinIO để trình phát tua được tới mốc giây vi phạm.

## 3. Đầu vào / Đầu ra
- **Input:** `MultipartFile file`, `UUID roomId`, `Range` header khi stream.
- **Output:** `202 Accepted { messageId, moderationStatus }`, stream `200`/`206` hoặc `403`.

## 4. Edge Cases
- Video có kích thước `> 50MB`, **thời lượng `> 60s`** (kể cả file nén nhẹ `< 50MB`) hoặc sai định dạng → trả `400 Bad Request` ngay trước khi lưu MinIO.
- Người ngoài phòng chat gọi `GET .../stream` → từ chối `403`.
- Tài khoản `MINOR` cố tình đoán URL endpoint `/stream` của video `BLURRED` → bắt buộc chặn `403`.

## 5. File được phép đụng
- `backend/src/main/java/com/aegischat/media/video/` (`VideoUploadController.java`, `VideoModerationService.java`, `VideoStreamController.java`)
- `backend/src/test/java/com/aegischat/media/video/` (`VideoModerationServiceTest.java`, `VideoStreamControllerTest.java`)
- *(Dùng chung DTO/repository từ `common/` và `MediaAccessFilterService` từ `sync/` do Hải quản lý).*

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- JUnit 5 + Mockito (`VideoModerationServiceTest`, `VideoStreamControllerTest`): test từ chối file > 50MB; test `VideoStreamController` trả `403` cho `MINOR` với video `BLURRED` và mọi `USER` với video `BLOCKED`; test định tuyến đúng `mod.video`.
- Chạy `mvn test` pass 100%.
- Test `.http` (`03-video-upload.http`): upload `.mp4` thành công `202`, nhận `video_analysis` trong MongoDB.
