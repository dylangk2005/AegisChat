---
id: F07
level: L2
owner: tam
status: approved
approved_by: hai
updated: 2026-12-15
superseded_by: null
---
# F07: Luồng Upload, Truyền `SHA-256`, Lọc Ảnh & API Khiếu nại (`Appeal`)

- **Phụ trách:** Tâm
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `02-database-polyglot.md`, `03-api-rabbitmq-stomp-contract.md`

---

## 1. Mục tiêu
Xây dựng trọn vẹn luồng kiểm duyệt Ảnh phía Java Spring Boot: tiếp nhận upload ảnh (`JPEG/PNG/WEBP <= 10MB`), lưu MinIO `raw-media`, tính `SHA-256` lưu vào `media_payload` (còn tra cứu cache `aegis:media:sha256:{sha256}:{modelVersion}` tập trung tại `ai-service` để đảm bảo tính lại `DynamicThreshold`), đẩy job sang `moderation.image.queue`, bảo vệ `presignedUrl` theo `MINOR`/`ADULT`/`BLOCKED`, và cung cấp API khiếu nại / báo cáo AI nhận diện nhầm.

## 2. Luồng xử lý
1. **Upload Ảnh (`POST /api/v1/messages/media` với `mediaType = IMAGE`):**
   - Kiểm tra quyền thành viên phòng và `trust_score >= 20` (nếu `< 20` hoặc đang bị `media_restricted_until` → từ chối `403`).
   - Validate MIME (`image/jpeg`, `image/png`, `image/webp`) và dung lượng `<= 10MB`.
   - Tính `SHA-256` file bytes, lưu file gốc lên MinIO `raw-media/YYYY/MM/DD/{uuid}.{ext}`.
   - Lưu document vào MongoDB `chat_messages` với `moderation_status = PENDING`.
   - Nếu `sender.trustScore >= 50`: phát STOMP `NEW_MESSAGE_PENDING` (skeleton) tới phòng. Nếu `< 50`: **không** phát sang phòng (Pre-moderation cứng).
   - Đẩy `ModerationJob` vào `aegis.mod.exchange` (`routingKey = mod.image` → `moderation.image.queue`), trả **`202 Accepted`**.
2. **Chuẩn hóa `SHA-256` & Cấp URL an toàn:**
   - Java tính `SHA-256` của bytes gốc để lưu vào MongoDB (`media_payload.sha256_hash`). Việc đọc/ghi Redis cache `aegis:media:sha256:{sha256}:{modelVersion}` (chỉ lưu xác suất thô `probs`) do **`ai-service/core/redis_sha256_cache.py`** thực hiện tập trung trước khi suy luận, tránh lệch ngưỡng động `DynamicThreshold` giữa Java và Python.
   - Tuyệt đối không dùng `pHash`/`dHash` cho cache ảnh sạch để tránh kẻ xấu dán thêm chi tiết bạo lực nhỏ vào góc ảnh.
   - Khi trả lịch sử hoặc tải ảnh, gọi qua `MediaAccessFilterService` (của Hải) để đảm bảo `MINOR` nhận non-`SAFE` và mọi `BLOCKED` đều bị ép `mediaUrl = null`.
3. **Khiếu nại / Báo cáo nhầm (`POST /api/v1/messages/{msgId}/appeal`):**
   - Kiểm tra tin nhắn tồn tại trong phòng của user và chưa có ticket trùng `mongo_message_id`.
   - Tạo bản ghi trong `MODERATION_TICKETS` (`FALSE_POSITIVE_APPEAL` hoặc `FALSE_NEGATIVE_REPORT`, `media_type = IMAGE`, `status = PENDING`).
   - Bắn thông báo STOMP tới `/topic/admin.tickets`.

## 3. Đầu vào / Đầu ra
- **Input:** `MultipartFile file`, `UUID roomId`, `AppealRequest { ticketType, reason }`.
- **Output:** `202 Accepted { messageId, moderationStatus }`, `201 Created { ticketId, status }`.

## 4. Edge Cases
- Upload file giả mạo đuôi `.jpg` (magic bytes không khớp hoặc quá `10MB`) → trả `400 Bad Request`.
- Hai user bấm Appeal cùng `ticketType` cho cùng 1 `mongo_message_id` (`UNIQUE (mongo_message_id, ticket_type)` constraint) → trả `409 Conflict` thông báo phiếu đã tồn tại trong hàng chờ; nếu trước đó mới có phiếu tự động (`UNCERTAIN_AUTO_FLAG` / `MINOR_BLURRED`) thì vẫn cho phép tạo `FALSE_POSITIVE_APPEAL` độc lập.
- User có `trust_score < 20` → chặn ngay tại bước upload (`403`), không đẩy vào MinIO hay RabbitMQ.

## 5. File được phép đụng
- `backend/src/main/java/com/aegischat/media/image/` (`ImageUploadController.java`, `ImageModerationService.java`, `AppealController.java`)
- `backend/src/test/java/com/aegischat/media/image/` (`ImageModerationServiceTest.java`, `AppealControllerTest.java`)
- *(Chỉ gọi qua interface/service có sẵn trong `common/` & `trust/`; không tự ý sửa file trong `common/`).*

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- JUnit 5 + Mockito (`ImageModerationServiceTest`): test chặn upload khi `trustScore < 20`; test file > 10MB bị từ chối; test không phát `NEW_MESSAGE_PENDING` khi `trustScore < 50`; test tạo Appeal đúng `ticketType`.
- Chạy `mvn test` tại `backend/` pass 100%.
- Test `.http` (`02-image-upload-and-appeal.http`): upload ảnh thành công `202`, nhận kết quả cập nhật status và gửi Appeal thành công.
