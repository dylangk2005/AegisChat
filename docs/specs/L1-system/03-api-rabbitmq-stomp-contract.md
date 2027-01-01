---
id: L1-03
level: L1
owner: hai
status: approved
approved_by: hai
updated: 2027-01-01
superseded_by: null
---
# L1-03: Hợp đồng Giao tiếp REST API, RabbitMQ & WebSocket STOMP

> **Phạm vi khóa cứng (Chỉ Hải sửa).** Toàn bộ DTO (`common/dto/`), `schemas.py` và `frontend/src/types/` phải khớp 100% hợp đồng bên dưới.

## Tóm tắt dễ hiểu

Tài liệu này quy định cách các thành phần của AegisChat nói chuyện với nhau. Nhờ chốt chung một bản hợp đồng từ đầu, cả nhóm Backend, AI và Frontend có thể làm việc song song mà vẫn ghép nối trơn tru.

Tài liệu gồm ba phần chính. **Phần 1** là danh sách đường dẫn REST API cho các thao tác như đăng nhập, quản lý phòng chat, gửi ảnh/video và duyệt phiếu. **Phần 2** mô tả định dạng dữ liệu đẩy qua hàng đợi RabbitMQ khi kiểm duyệt ở nền. **Phần 3** là các kênh WebSocket giúp gửi tin nhắn và cảnh báo ngay lập tức lên màn hình.

---

## 1. RESTful API Endpoints

### 1.1. Auth, User Shield, Friends, Trust & Rooms (`backend:8088`)

| Method & Endpoint | Quyền | Request / Response chính |
| :--- | :--- | :--- |
| `POST /api/v1/auth/register` | Public | `{ username, email, password, dateOfBirth }` → Tự phân loại `MINOR` (`<18`) / `ADULT` (`>=18`); trả `201` + JWT pair + user profile. |
| `POST /api/v1/auth/login` | Public | `{ usernameOrEmail, password }` → Trả `403 Forbidden` `{ accountStatus, bannedUntil, banReason }` nếu `BANNED` hoặc `TEMP_BANNED` chưa hết hạn; nếu `TEMP_BANNED` đã hết hạn (`banned_until <= NOW()`), tự động mở khóa về `trust_score = 20`, `account_status = MONITORED`. Nếu `MINOR` vừa đủ 18 tuổi, tự nâng lên `ADULT` + `personal_shield = ON`. |
| `POST /api/v1/auth/refresh` | Public | `{ refreshToken }` → Trả access token mới. |
| `GET /api/v1/auth/google/config` | Public | Trả `{ enabled, clientId }` để Frontend bật/ẩn nút đăng nhập Google động theo cấu hình môi trường. |
| `POST /api/v1/auth/google` | Public | `{ idToken, dateOfBirth?, username?, displayName? }` → Xác thực `idToken` qua Google `tokeninfo` (`aud`, `iss`, `email_verified`, `exp`). Nếu user mới chưa có `dateOfBirth`, trả `NEEDS_ONBOARDING`; nếu đủ thông tin, tạo/đăng nhập user (`email_verified = true`), tự nhập avatar Google an toàn (`AvatarService.tryImportGoogleAvatar`: SSRF allowlist `*.googleusercontent.com`, ≤ 5 MB, magic bytes JPG/PNG/WebP, quét AI `SAFE`) và trả JWT pair. |
| `GET /api/v1/users/me` | `USER+` | Hồ sơ hiện tại (`displayName`, `avatarObjectKey`, `accountType`, `personalShield`, `allowStrangerMessages`, `trustScore`, `accountStatus`, `bannedUntil`, `mediaRestrictedUntil`). |
| `GET /api/v1/users/{userId}/avatar` | `USER+` | Redirect / trả nội dung ảnh đại diện đã qua kiểm duyệt (dùng cho danh sách chat và `AdminUserAvatar`). |
| `PATCH /api/v1/users/me` / `.../password` | `USER+` | `{ displayName?, avatarObjectKey?, allowStrangerMessages? }` (avatar kiểm duyệt qua AI trước khi lưu; cấm sửa `dateOfBirth`) hoặc `{ currentPassword, newPassword }`. |
| `PATCH /api/v1/users/me/shield` | `USER` (`ADULT`) | `{ personalShield: "ON" \| "OFF" }` → **`403 Forbidden`** nếu `accountType == MINOR`. |
| `GET /api/v1/users/me/trust-history` | `USER+` | Danh sách `TRUST_SCORE_LOGS` của chính user. |
| `GET /api/v1/users/search?q={keyword}` | `USER+` | Tìm user theo `username` (trả `id`, `username`, `accountType`, `friendshipStatus`; ẩn email & `dateOfBirth`). |
| `POST /api/v1/friends/requests` | `USER+` | `{ addresseeId }` → Gửi lời mời kết bạn `PENDING` (`400` tự kết bạn, `409` đã bạn/đang chờ, `403` bị chặn). |
| `GET /api/v1/friends` | `USER+` | Danh sách bạn bè trạng thái `ACCEPTED`. |
| `GET /api/v1/friends/requests?direction=INCOMING\|OUTGOING` | `USER+` | Danh sách lời mời kết bạn đến hoặc đã gửi (`PENDING`). |
| `POST /api/v1/friends/requests/{friendshipId}/accept` | `USER+` | Chỉ `addressee_id` được chấp nhận → chuyển `ACCEPTED` + tự động tạo sẵn phòng `DIRECT` 1-1 nếu chưa có. |
| `POST /api/v1/friends/requests/{friendshipId}/reject` & `DELETE /api/v1/friends/{friendUserId}` | `USER+` | Từ chối/hủy lời mời `PENDING` hoặc hủy kết bạn `ACCEPTED` (giữ nguyên lịch sử phòng cũ). |
| `GET /api/v1/rooms?folder=INBOX\|REQUEST\|ARCHIVED\|RESTRICTED` / `POST /api/v1/rooms` | `USER+` | Lấy danh sách phòng theo thư mục của user (mặc định `INBOX`, hỗ trợ tìm kiếm/mở lại cả phòng đã ẩn/xóa lịch sử cục bộ) hoặc tạo phòng `DIRECT` (nếu đã là bạn `ACCEPTED` thì cả 2 bên là `INBOX`; nếu chưa kết bạn và người nhận bật `allow_stranger_messages = false` thì trả `403` yêu cầu kết bạn trước; nếu cho phép và không bị `BLOCKED` thì bên gửi là `INBOX`, bên nhận là `REQUEST` — *Tin nhắn đang chờ*) / `GROUP` (người tạo là `OWNER`, thêm thành viên từ danh sách bạn `ACCEPTED`). |
| `GET /api/v1/rooms/search?q={keyword}` | `USER+` | Tìm kiếm cuộc trò chuyện (kể cả phòng đã xóa/ẩn phía người dùng) để mở lại tức thì; hỗ trợ `POST /api/v1/rooms/{roomId}/reopen` khi người dùng chọn lại phòng. |
| `PATCH /api/v1/rooms/{roomId}` / `POST .../members` / `DELETE .../members/{userId}` | `ROOM_OWNER` / `SUPER_ADMIN` | Tùy chỉnh phòng (`name`, `themeColor`, `avatarObjectKey` kiểm duyệt AI), thêm/xóa thành viên. |
| `PATCH /api/v1/rooms/{roomId}/members/{userId}/nickname` | Thành viên phòng | `{ nickname }` → Chỉnh sửa biệt danh trong đoạn chat (đồng bộ realtime qua STOMP). |
| `PATCH /api/v1/rooms/{roomId}/member-state` | Thành viên phòng | `{ folderStatus?: "INBOX" \| "ARCHIVED" \| "RESTRICTED", isMuted?: boolean }` → Chấp nhận tin nhắn đang chờ (`REQUEST` → `INBOX`), lưu trữ/bỏ lưu trữ, hạn chế/bỏ hạn chế (khi `RESTRICTED` tự bật `isMuted = true`, không thông báo cho đối phương), hoặc tắt/bật thông báo. |
| `GET /api/v1/rooms/{roomId}/messages` | Thành viên phòng | Cursor pagination. **Server-side redaction:** `MINOR` nhận non-`SAFE` hoặc bất kỳ user nhận `BLOCKED` bắt buộc `mediaUrl = null`, `gradcamUrl = null`. Với phòng `DIRECT` còn ở trạng thái `folder_status == REQUEST` của người nhận, mọi Ảnh/Video đến bị **ép làm mờ/ẩn an toàn** (kể cả khi `ADULT` tắt `Personal Shield`) cho đến khi bấm Chấp nhận. |
| `GET /api/v1/rooms/{roomId}/shared?tab=MEDIA\|FILES\|LINKS&mediaKind=ALL\|IMAGE\|VIDEO` | Thành viên phòng | Cursor pagination các mục chia sẻ trong phòng gom nhóm theo tháng. Với `tab=MEDIA`, server bắt buộc lọc `moderation_status IN (SAFE, OVERRIDDEN_SAFE)` để ảnh/video `BLURRED`/`BLOCKED` không xuất hiện trong thư viện chung (bảo vệ tuyệt đối `MINOR`). |

### 1.2. Media Upload & Appeal (`backend:8088`)

| Method & Endpoint | Quyền | Request / Response chính |
| :--- | :--- | :--- |
| `POST /api/v1/messages/media` | `USER+` | `multipart/form-data` (`roomId`, `file`, `mediaType`: `IMAGE` \| `VIDEO` \| `FILE`). Giới hạn: Ảnh `JPEG/PNG/WEBP <= 10MB`, Video `MP4/WEBM <= 50MB` (bắt buộc validate `duration <= 60s` bằng `ffprobe`), Tài liệu `FILE` whitelist `PDF/DOCX/XLSX/PPTX/ZIP <= 25MB` (lưu thẳng MinIO với `moderation_status = SAFE`, không đẩy vào AI Vision queue). Với `IMAGE`/`VIDEO`, **từ chối `403`** nếu `trust_score < 20` (`MEDIA_RESTRICTED` / `TEMP_BANNED` / `BANNED`) hoặc còn `media_restricted_until`; nếu `trust_score` trong `20–49` (`MONITORED`), bật **AI Pre-check** (chỉ phát ra phòng sau khi AI quét sạch tự động, ca AI phân vân mới tạo phiếu `PREMOD_HOLD`); trả **`202 Accepted`** `{ messageId, moderationStatus }`. |
| `GET /api/v1/messages/media/{messageId}/stream` | Thành viên phòng | Stream/cấp presigned URL cho Video/Image hợp lệ; trả **`403`** nếu receiver là `MINOR` với media chưa `SAFE`, hoặc media đang `BLOCKED`. |
| `POST /api/v1/messages/{msgId}/appeal` | `USER+` | `{ ticketType: "FALSE_POSITIVE_APPEAL" \| "FALSE_NEGATIVE_REPORT", reason }` → Tạo `MODERATION_TICKETS` (`201 Created`). |

### 1.3. Admin & Super Admin (`backend:8088`)

| Method & Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- |
| `GET /api/v1/admin/tickets` | `ADMIN`, `SUPER_ADMIN` | Hàng chờ hậu kiểm (lọc `ticketType`, `mediaType`, `status`, sort mặc định theo `entropy_uncertainty DESC`). |
| `GET /api/v1/admin/tickets/{id}` | `ADMIN`, `SUPER_ADMIN` | Chi tiết đối sánh: ảnh/video gốc presigned + ảnh Grad-CAM presigned + `roomName` + xác suất 4 lớp + `video_analysis.violated_segments` (kèm `gradcam_url` & `evidence_frame_url` presigned cho từng đoạn). |
| `POST /api/v1/admin/tickets/{id}/claim` | `ADMIN`, `SUPER_ADMIN` | Khóa phiếu (`IN_REVIEW`, `claimed_by = currentAdmin`). |
| `POST /api/v1/admin/tickets/{id}/unclaim` | `ADMIN`, `SUPER_ADMIN` | Hủy nhận xử lý (`PENDING`, `claimed_by = null`), chỉ người đang giữ phiếu (`claimed_by`) hoặc `SUPER_ADMIN`. |
| `POST /api/v1/admin/tickets/{id}/resolve` | `ADMIN`, `SUPER_ADMIN` | `{ decision: "APPROVE_SAFE" \| "CONFIRM_VIOLATION", groundTruthLabel, moderatorNote, addToTraining: true }` → `@Transactional` + `db.sync.queue`. |
| `GET /api/v1/admin/users` | `ADMIN`, `SUPER_ADMIN` | Danh sách người dùng phân trang phục vụ cổng quản trị (bao gồm `trustScore`, `accountStatus`, `accountType`, `role`, `avatarObjectKey`). |
| `PATCH /api/v1/admin/users/{id}/trust-score` | `ADMIN`, `SUPER_ADMIN` | `{ newTrustScore, liftMediaRestriction, reason }` → bắt buộc ghi `AUDIT_LOGS`. |
| `POST /api/v1/admin/users/{id}/ban` | `ADMIN`, `SUPER_ADMIN` | `{ durationHours?: number \| null, reason }` (`durationHours = null` là khóa vĩnh viễn `BANNED`, có giá trị là `TEMP_BANNED`) → bắt buộc ghi `AUDIT_LOGS`. |
| `POST /api/v1/admin/users/{id}/unban` | `ADMIN`, `SUPER_ADMIN` | `{ reason }` → mở khóa về `trust_score = 20`, `account_status = MONITORED` (hoặc giữ nguyên nếu `trust_score >= 20`) + bắt buộc ghi `AUDIT_LOGS`. |
| `POST /api/v1/super-admin/admins` | `SUPER_ADMIN` | Tạo / khóa / phân quyền tài khoản `ADMIN` (chỉ `SUPER_ADMIN`). |
| `GET / PUT /api/v1/super-admin/ai/config` | `SUPER_ADMIN` | Đọc / cập nhật `AI_GLOBAL_CONFIGS`. |
| `GET /api/v1/super-admin/ai/models` | `SUPER_ADMIN` | Lịch sử `MODEL_VERSIONS` + metrics F1 để vẽ biểu đồ. |
| `GET /api/v1/super-admin/ai/samples` & `GET .../summary` | `SUPER_ADMIN` | Danh sách mẫu Active Learning (kèm thumbnail presigned) và thống kê số lượng theo trạng thái/nhãn. |
| `POST /api/v1/super-admin/ai/samples` | `SUPER_ADMIN` | Upload ảnh mẫu thủ công (`sample_source = ADMIN_UPLOAD`, gắn nhãn riêng từng ảnh, lưu `active-learning/manual/`). |
| `PATCH /api/v1/super-admin/ai/samples/{sampleId}` & `DELETE .../samples/{sampleId}` | `SUPER_ADMIN` | Sửa nhãn / trạng thái duyệt (`PENDING_CURATION` ↔ `READY_FOR_TRAIN`) hoặc xóa mẫu đang chờ khỏi hàng đợi train. |
| `POST /api/v1/super-admin/ai/retrain` | `SUPER_ADMIN` | Gửi danh sách `READY_FOR_TRAIN` sang FastAPI `/internal/v1/retrain`. |
| `POST /api/v1/super-admin/ai/rollback/{versionId}` | `SUPER_ADMIN` | Kích hoạt rollback về `versionId` cũ và gọi FastAPI `/internal/v1/reload`. |
| `GET /api/v1/super-admin/audit-logs` | `SUPER_ADMIN` | Tra cứu `AUDIT_LOGS`. |

### 1.4. Internal AI Service (`ai-service:8090` — header `X-Internal-Api-Key`)

| Method & Endpoint | Mô tả |
| :--- | :--- |
| `GET /health` | Trả `{ status: "ok", mode: "mock" \| "onnx", modelVersion, pthVersion, rabbitmq: "connected", redis: "connected", minio: "connected" }`. |
| `POST /internal/v1/moderate/image` | Kiểm duyệt ảnh đồng bộ (dùng cho ảnh đại diện người dùng, ảnh nhóm và avatar nhập từ Google — bắt buộc `SAFE`). |
| `POST /internal/v1/retrain` | Nhận danh sách `{ sampleId, objectKey, groundTruthLabel, sampleWeight }` → fine-tune Head (~15–30s) → đánh giá Golden Test (kiểm tra `Macro-F1` + `Recall` từng lớp bạo lực) → trả `{ status: "DEPLOYED" \| "REJECTED_KEEP_CURRENT", versionTag, onnxObjectKey, pthObjectKey, metrics }`. |
| `POST /internal/v1/reload` | `{ versionTag, onnxObjectKey, pthObjectKey }` → Hot-Reload / Rollback đồng bộ cả ONNX session lẫn PyTorch checkpoint cho Grad-CAM & Retrain mà không tắt worker. |

---

## 2. Hợp đồng RabbitMQ

| Exchange | Type | Queue | Routing Key | DLQ |
| :--- | :--- | :--- | :--- | :--- |
| `aegis.mod.exchange` | `direct` | `moderation.image.queue` | `mod.image` | `moderation.dlq` (via `aegis.dlx`) |
| `aegis.mod.exchange` | `direct` | `moderation.video.queue` | `mod.video` | `moderation.dlq` (via `aegis.dlx`) |
| `aegis.mod.exchange` | `direct` | `moderation.result.queue` | `mod.result` | `moderation.dlq` (via `aegis.dlx`) |
| `aegis.sync.exchange` | `direct` | `db.sync.queue` | `sync.mongo` | `db.sync.dlq` (via `aegis.dlx`) |

### 2.1. Payload `ModerationJob` (`image.queue` / `video.queue`)
```json
{
  "messageId": "msg_uuid",
  "roomId": "room_uuid",
  "senderId": "user_uuid",
  "mediaType": "IMAGE",
  "rawObjectKey": "raw-media/2026/12/15/sample.jpg",
  "senderTrustScore": 70,
  "activeModelVersion": "v1.0.0",
  "globalConfig": {
    "baseThetaBlur": 0.45,
    "baseThetaBlock": 0.80,
    "uncertaintyEntropyTau": 0.75,
    "uncertaintyMarginTau": 0.15,
    "classSeverityWeights": {
      "Blood_Gore": 1.15,
      "Weapon_Threat": 1.10,
      "Fighting_Assault": 1.00
    }
  }
}
```

### 2.2. Payload `ModerationResult` (`moderation.result.queue`)
```json
{
  "messageId": "msg_uuid",
  "mediaType": "IMAGE",
  "sha256": "e3b0c442...",
  "cacheHit": false,
  "action": "BLURRED",
  "predictedClass": "Fighting_Assault",
  "dominantViolationClass": "Fighting_Assault",
  "probs": {
    "Safe": 0.11,
    "Blood_Gore": 0.08,
    "Weapon_Threat": 0.12,
    "Fighting_Assault": 0.69
  },
  "violationScore": 0.89,
  "dynamicThetaBlur": 0.417,
  "dynamicThetaBlock": 0.767,
  "entropy": 0.52,
  "margin": 0.57,
  "isUncertain": false,
  "gradcamKey": "gradcam-heatmaps/msg_uuid_cam.webp",
  "targetLayer": "features.16.0",
  "bbox": [240, 140, 710, 560],
  "videoAnalysis": null,
  "modelVersion": "v1.0.0",
  "latencyMs": 48.2
}
```

### 2.3. Payload `PolyglotSyncEvent` (`db.sync.queue`)
```json
{
  "eventId": "evt_uuid",
  "mongoMessageId": "msg_uuid",
  "roomId": "room_uuid",
  "newStatus": "OVERRIDDEN_SAFE",
  "humanReview": {
    "ticketId": "ticket_uuid",
    "verifiedLabel": "Safe",
    "reviewedBy": "admin_uuid",
    "reviewedAt": "2026-12-15T14:30:00Z"
  },
  "syncVersion": 2
}
```

---

## 3. WebSocket STOMP Destinations

| Destination | Chiều | Event Types & Quy tắc bảo mật |
| :--- | :--- | :--- |
| `/app/chat.sendText` | Client → Server | `{ roomId, textContent }` — Gửi tin nhắn chữ realtime (không qua AI). |
| `/app/chat.typing` | Client → Server | `{ roomId, isTyping }` |
| `/topic/room.{roomId}` | Server → Clients | `NEW_MESSAGE_TEXT` (kèm `previewText` ≤ 100 ký tự để hiển thị thông báo toast/chime ở client), `NEW_MESSAGE_PENDING`, `NEW_MESSAGE_PUBLISHED`, `MODERATION_UPDATED`, `MESSAGE_ADMIN_OVERRIDDEN`. **Lưu ý:** Dữ liệu gửi từng thành viên qua `/user/queue/room-events` hoặc lọc theo từng receiver đối với media nhạy cảm để **không bao giờ rò rỉ `mediaUrl` về client `MINOR`**. |
| `/user/queue/moderation-alerts` | Server → User | `TRUST_SCORE_UPDATED`, `MEDIA_BLOCKED_NOTICE`, `APPEAL_RESOLVED`. |
| `/user/queue/friend-events` | Server → User | `FRIEND_REQUEST_RECEIVED`, `FRIEND_REQUEST_ACCEPTED`. |
| `/topic/admin.tickets` | Server → Admins | `NEW_HIGH_PRIORITY_TICKET` (từ `PREMOD_HOLD`, Appeal, `UNCERTAIN_AUTO_FLAG`). |
