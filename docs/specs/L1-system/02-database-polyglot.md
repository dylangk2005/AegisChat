---
id: L1-02
level: L1
owner: hai
status: approved
approved_by: hai
updated: 2027-01-01
superseded_by: null
---
# L1-02: Thiết kế Cơ sở Dữ liệu Đa mô hình (Polyglot Persistence)

> **Phạm vi khóa cứng (Chỉ Hải sửa).** Schema khớp 100% với `infra/postgres/01-schema.sql` và `infra/mongo/init-mongo.js`.

## Tóm tắt dễ hiểu

AegisChat không dồn tất cả dữ liệu vào một chỗ mà chia ra bốn kho lưu trữ tùy theo tính chất công việc. Cách chia này giúp dữ liệu nhạy cảm luôn chặt chẽ, còn tin nhắn trò chuyện vẫn nhanh và dễ mở rộng.

- **PostgreSQL** lưu thông tin cần tính nhất quán cao như tài khoản, phòng chat, phiếu duyệt, Điểm Uy Tín, phiên bản mô hình AI và nhật ký quản trị.
- **MongoDB** lưu tin nhắn trò chuyện kèm kết quả phân tích của từng ảnh hoặc video.
- **Redis** lưu tạm kết quả quét ảnh trùng lặp, trạng thái trực tuyến và mã xác thực OTP.
- **MinIO** đóng vai trò kho chứa tệp cho ảnh gốc, video gốc, bản đồ nhiệt Grad-CAM, khung bằng chứng và ảnh mẫu dùng để học lại.

---

## 1. PostgreSQL 16 (Dữ liệu quan hệ, 10 bảng)

| Bảng | Cột & Ràng buộc chính | Ghi chú nghiệp vụ |
| :--- | :--- | :--- |
| **`users`** | `id` (UUID PK), `username` (VARCHAR UK), `display_name` (VARCHAR(80)), `email` (VARCHAR UK), `email_verified` (BOOLEAN default `false`), `google_sub` (VARCHAR(64) UNIQUE NULL), `password_hash` (VARCHAR), `password_changed_at` (TIMESTAMP NULL), `avatar_object_key` (VARCHAR NULL), `date_of_birth` (DATE NOT NULL), `account_type` (`ADULT` \| `MINOR`), `role` (`USER` \| `ADMIN` \| `SUPER_ADMIN`), `personal_shield` (`LOCKED_STRICT` \| `ON` \| `OFF`), `allow_stranger_messages` (BOOLEAN default `true`), `trust_score` (INT `0..100`, default `100`), `account_status` (`GOOD` \| `WARNED` \| `MONITORED` \| `MEDIA_RESTRICTED` \| `TEMP_BANNED` \| `BANNED`, default `'GOOD'`), `banned_until` (TIMESTAMP NULL), `ban_reason` (TEXT NULL), `media_restricted_until` (TIMESTAMP NULL), `last_seen_at` (TIMESTAMP NULL), `is_active` (BOOLEAN default `true`), `created_at` (TIMESTAMP) | Không cho `USER` tự sửa `date_of_birth` để chống lách `MINOR`; `google_sub` liên kết tài khoản Google đã xác thực (`email_verified = true`); `password_changed_at` hỗ trợ vô hiệu phiên sau đổi mật khẩu; `avatar_object_key` mới đi qua kiểm duyệt AI trước khi lưu; `allow_stranger_messages = false` chặn tin nhắn từ người chưa kết bạn; `account_status` phản ánh 6 trạng thái leo thang và khóa tài khoản. |
| **`friendships`** | `id` (UUID PK), `requester_id` (UUID FK → `users.id`), `addressee_id` (UUID FK → `users.id`), `status` (`PENDING` \| `ACCEPTED` \| `REJECTED` \| `BLOCKED`), `created_at` (TIMESTAMP), `updated_at` (TIMESTAMP), `CHECK (requester_id <> addressee_id)`, `UNIQUE (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id))` | Chống trùng lời mời kết bạn 2 chiều (A↔B) và tự kết bạn. |
| **`chat_rooms`** | `id` (UUID PK), `name` (VARCHAR), `room_type` (`DIRECT` \| `GROUP`), `avatar_object_key` (VARCHAR NULL), `theme_color` (VARCHAR(20) default `'#2563EB'`), `created_by` (UUID FK → `users.id`), `created_at` (TIMESTAMP) | Phòng 1-1 hoặc nhóm kiểu Messenger (hỗ trợ ảnh nhóm & màu chủ đề). |
| **`room_members`** | `id` (UUID PK), `room_id` (UUID FK → `chat_rooms.id`), `user_id` (UUID FK → `users.id`), `member_role` (`OWNER` \| `MEMBER`), `nickname` (VARCHAR(60) NULL), `folder_status` (`INBOX` \| `REQUEST` \| `ARCHIVED` \| `RESTRICTED`, default `'INBOX'`), `is_muted` (BOOLEAN default `false`), `joined_at` (TIMESTAMP), UNIQUE(`room_id`, `user_id`) | `OWNER` thêm/xóa thành viên; hỗ trợ biệt danh riêng, tắt thông báo và phân loại thư mục độc lập theo từng user (`Tin nhắn đang chờ`, `Đã lưu trữ`, `Đã hạn chế`) không cần thêm bảng mới. |
| **`trust_score_logs`** | `id` (UUID PK), `user_id` (UUID FK → `users.id`), `room_id` (UUID FK → `chat_rooms.id`), `mongo_message_id` (VARCHAR), `reason_type` (`AUTO_BLOCKED` \| `ADMIN_CONFIRMED_VIOLATION` \| `APPEAL_APPROVED` \| `APPEAL_REJECTED` \| `WEEKLY_RECOVERY` \| `ADMIN_ADJUST` \| `BAN_RECOVERED`), `predicted_label` (VARCHAR), `delta_score` (INT), `score_after` (INT), `log_status` (`APPLIED` \| `REFUNDED`), `created_at` (TIMESTAMP) | Áp dụng phạt leo thang 24h (`-15 / -25 / -30 / -30` từ các bản ghi `APPLIED` trong 24h gần nhất); `APPROVE_SAFE` đánh dấu `REFUNDED`, cộng trả 100% điểm đã trừ và loại khỏi bộ đếm tái phạm 24h. |
| **`moderation_tickets`** | `id` (UUID PK), `mongo_message_id` (VARCHAR), `room_id` (UUID FK → `chat_rooms.id`), `sender_id` (UUID FK → `users.id`), `reporter_id` (UUID FK NULL → `users.id`), `ticket_type` (`FALSE_POSITIVE_APPEAL` \| `FALSE_NEGATIVE_REPORT` \| `UNCERTAIN_AUTO_FLAG` \| `PREMOD_HOLD` \| `MINOR_BLURRED`), `media_type` (`IMAGE` \| `VIDEO`), `ai_original_label` (VARCHAR), `human_verified_label` (VARCHAR NULL), `status` (`PENDING` \| `IN_REVIEW` \| `APPROVED_SAFE` \| `CONFIRMED_VIOLATION`), `claimed_by` (UUID FK NULL → `users.id`), `reviewed_by` (UUID FK NULL → `users.id`), `moderator_note` (TEXT), `created_at` (TIMESTAMP), `resolved_at` (TIMESTAMP NULL), `UNIQUE (mongo_message_id, ticket_type)` | `claimed_by` khóa tạm tránh 2 `ADMIN` duyệt trùng 1 ticket (có hỗ trợ `unclaim`); chính sách **Option B**: chỉ tự động tạo phiếu cho `PREMOD_HOLD` và các phiếu do người dùng chủ động gửi (`FALSE_POSITIVE_APPEAL` / `FALSE_NEGATIVE_REPORT`); không tự động spam phiếu từ `MINOR_BLURRED` hay `UNCERTAIN_AUTO_FLAG`, nhưng bảo vệ media của `MINOR` vẫn được ép ở tầng server (`MediaAccessFilterService`). |
| **`training_samples`** | `id` (UUID PK), `ticket_id` (UUID FK NULL → `moderation_tickets.id`), `mongo_message_id` (VARCHAR), `media_object_key` (VARCHAR), `ground_truth_label` (`Safe` \| `Blood_Gore` \| `Weapon_Threat` \| `Fighting_Assault`), `sample_source` (`APPEAL` \| `UNCERTAINTY_FLAG` \| `VIDEO_FRAME` \| `ADMIN_UPLOAD`), `sample_weight` (DECIMAL), `status` (`PENDING_CURATION` \| `READY_FOR_TRAIN` \| `TRAINED`), `trained_in_version_id` (UUID FK NULL → `model_versions.id`), `created_at` (TIMESTAMP) | Lưu tại bucket `active-learning` (mẫu upload thủ công ở `active-learning/manual/`; mẫu từ `VIDEO` lưu `evidence_frame_key` `.webp` thay vì `.mp4` gốc). |
| **`model_versions`** | `id` (UUID PK), `version_tag` (VARCHAR UK, vd `v1.0.0`, `v1.1.0`), `onnx_object_key` (VARCHAR), `pth_object_key` (VARCHAR NULL), `core_sample_count` (INT), `new_sample_count` (INT), `macro_f1_score` (DECIMAL), `false_positive_rate` (DECIMAL), `avg_latency_ms` (DECIMAL), `confusion_matrix` (JSONB), `is_active` (BOOLEAN), `deploy_status` (`DEPLOYED` \| `REJECTED` \| `ROLLED_BACK`), `triggered_by` (UUID FK NULL → `users.id`), `created_at` (TIMESTAMP) | Chỉ 1 bản ghi có `is_active = true` tại một thời điểm; `pth_object_key` đồng bộ phiên bản PyTorch cho Grad-CAM & Live Retrain. |
| **`ai_global_configs`** | `id` (UUID PK), `base_theta_blur` (DECIMAL default `0.45`), `base_theta_block` (DECIMAL default `0.80`), `uncertainty_entropy_tau` (DECIMAL default `0.75`), `uncertainty_margin_tau` (DECIMAL default `0.15`), `class_severity_weights` (JSONB), `trust_penalty_params` (JSONB), `updated_by` (UUID FK NULL → `users.id`), `updated_at` (TIMESTAMP) | `class_severity_weights`: `{"Blood_Gore":1.15,"Weapon_Threat":1.10,"Fighting_Assault":1.00}`. |
| **`audit_logs`** | `id` (UUID PK), `actor_id` (UUID FK → `users.id`), `actor_role` (VARCHAR), `action_type` (`RESOLVE_TICKET` \| `ADJUST_TRUST_SCORE` \| `BAN_USER` \| `UNBAN_USER` \| `UPDATE_CONFIG` \| `RETRAIN` \| `ROLLBACK` \| `ADMIN_MANAGE` \| `ADD_TRAINING_SAMPLE` \| `UPDATE_TRAINING_SAMPLE` \| `DELETE_TRAINING_SAMPLE`), `target_id` (VARCHAR), `detail_payload` (JSONB), `created_at` (TIMESTAMP) | Chỉ `SUPER_ADMIN` được tra cứu toàn bộ nhật ký thao tác `ADMIN`. |

---

## 2. MongoDB 8 (Collection: `chat_messages`)

### 2.1. Cấu trúc Document Chuẩn
- **Required fields:** `_id` (String UUID/ObjectId), `room_id` (UUID string), `sender_id` (UUID string), `message_type` (`TEXT` | `IMAGE` | `VIDEO` | `FILE` — tài liệu an toàn `.pdf/.docx/.xlsx/.pptx/.zip` lưu thẳng MinIO `raw-media` với `moderation_status = SAFE`, bỏ qua AI Vision), `moderation_status` (`PENDING` | `PREMOD_HOLD` | `SAFE` | `BLURRED` | `BLOCKED` | `OVERRIDDEN_SAFE` | `OVERRIDDEN_BLOCKED`), `sync_version` (int, khởi tạo `1`), `created_at`, `updated_at`.
- **`text_content`:** `string | null`
- **`extracted_links`:** `string[]` *(mặc định `[]`, tự tách URL từ `text_content` khi lưu tin nhắn `TEXT` để truy vấn nhanh tab **Liên kết**)*.
- **`media_payload` (`object | null`):**
  - `raw_object_key`, `mime_type`, `file_size_bytes`, `sha256_hash`, `width`, `height`, `duration_sec` (`number | null`).
- **`ai_metadata` (`object | null`):**
  - `model_version`, `cache_hit`, `inference_latency_ms`, `predicted_class` (`Safe` | `Blood_Gore` | `Weapon_Threat` | `Fighting_Assault`).
  - `probabilities`: `{ "Safe": float, "Blood_Gore": float, "Weapon_Threat": float, "Fighting_Assault": float }`.
  - `violation_score`, `entropy_uncertainty`, `margin_confidence`, `is_uncertain_flagged`.
  - `applied_context`: `{ sender_trust_score_at_eval, sender_premod_enforced, dynamic_theta_blur, dynamic_theta_block }`.
  - `video_analysis` (`object | null`): `{ total_extracted_frames, unique_frames_after_filter, dedup_saved_ratio, zoomed_regions_count, early_stopped, peak_timestamp_sec, violated_segments: [{ start_sec, end_sec, max_score, predicted_class, evidence_frame_key, gradcam_key, evidence_frame_url?, gradcam_url? }] }` *(trong đó `evidence_frame_url` và `gradcam_url` được `MediaAccessFilterService` ký ngắn hạn động khi trả ra cho `ADMIN`/`SUPER_ADMIN`, không lưu cứng vào MongoDB)*.
  - `explainability` (`object | null`): `{ gradcam_object_key, target_layer, activation_bbox: [x1, y1, x2, y2] }`.
  - `human_review` (`object | null`): `{ ticket_id, verified_label, reviewed_by, reviewed_at }`.

### 2.2. Indexes Bắt buộc
1. `idx_room_created`: `{ "room_id": 1, "created_at": -1 }` — truy vấn lịch sử phòng chat `< 5ms`.
2. `idx_uncertainty_status`: `{ "ai_metadata.is_uncertain_flagged": 1, "moderation_status": 1 }` — lọc ca phân vân/thống kê.
3. `idx_room_type_created`: `{ "room_id": 1, "message_type": 1, "created_at": -1 }` — phục vụ truy vấn nhanh các tab `Phương tiện | Tệp | Liên kết` trong phòng chat.

---

## 3. Redis 7 & MinIO S3

- **Redis Keys:**
  - `aegis:media:sha256:{sha256}:{model_version}` (TTL `24h`) — **chỉ** lưu JSON kết quả thô bất biến theo nội dung (`probs` hoặc danh sách `{timestamp, probs}` của video, kèm `gradcam_key` nếu đã sinh); **KHÔNG** cache quyết định `action` hay `early_stopped` phụ thuộc `sender_trust_score` (luôn tính lại ngưỡng động `< 1ms` cho từng người gửi). **TUYỆT ĐỐI KHÔNG** cache bằng `dHash`/`pHash` cho ảnh sạch.
  - `aegis:presence:{user_id}` (**TTL `60s`**, gia hạn mỗi `30s` qua STOMP heartbeat, kết hợp `users.last_seen_at` khi hết hạn/ngắt kết nối) & `aegis:stomp:session:{session_id}` — trạng thái online/session. Quy tắc hiển thị **"Đang hoạt động"**: phòng `DIRECT` khi đối phương có key trên Redis (và không bị `BLOCKED`/`RESTRICTED`); phòng `GROUP` dùng Redis `MGET` kiểm tra các thành viên khác (loại trừ chính mình), có `>= 1` thành viên khác đang online thì hiển thị `Đang hoạt động`.
  - `aegis:violations24h:{user_id}` (TTL `24h`, tùy chọn tăng tốc đếm số lần vi phạm `log_status = 'APPLIED'` trong 24h gần nhất; nguồn sự thật vẫn đối chiếu từ `trust_score_logs`).
- **MinIO 4 Buckets:**
  1. `raw-media`: Ảnh/Video gốc (`raw-media/YYYY/MM/DD/{uuid}.{ext}`).
  2. `gradcam-heatmaps`: Ảnh Grad-CAM overlay (`gradcam-heatmaps/{messageId}_cam.webp`, kèm `{messageId}_seg{idx}_t{sec}_cam.webp` cho từng đoạn vi phạm của Video).
  3. `video-evidence-frames`: Khung giây vi phạm nặng nhất của Video (`video-evidence-frames/{messageId}_t{sec}.webp`, kèm `{messageId}_seg{idx}_t{sec}.webp` cho từng đoạn vi phạm).
  4. `active-learning`: Mẫu đã cắt/chuẩn hóa phục vụ `Live Head-Retrain` & Replay Buffer.

---

## 4. Cơ chế Đồng bộ Polyglot (PostgreSQL ↔ MongoDB)

1. Mọi quyết định hậu kiểm chạy trong **1 `@Transactional` duy nhất trên PostgreSQL** (`moderation_tickets` + `trust_score_logs` + `training_samples` + `audit_logs`).
2. Sau commit, Spring Boot publish `PolyglotSyncEvent` (`eventId`, `mongoMessageId`, `roomId`, `newStatus`, `humanReview`, `syncVersion`) vào **`db.sync.queue`**.
3. `PolyglotSyncConsumer` cập nhật MongoDB có điều kiện `sync_version < event.syncVersion` (Idempotent), phát STOMP `MESSAGE_ADMIN_OVERRIDDEN`; lỗi quá 3 lần tự chuyển **`db.sync.dlq`**.
