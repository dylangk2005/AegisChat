---
id: L3-HAI
level: L3
owner: hai
status: approved
approved_by: hai
updated: 2026-12-15
superseded_by: null
---
# L3 Tasks — Hải (Trưởng nhóm: Core, XAI, Active Learning & Admin)

> **Quy tắc:** Chỉ đánh dấu `[x]` sau khi đã chạy DoD tương ứng. Chỉ sửa file thuộc vùng **Hải** (`AGENTS.md`).

---

## F01 — Auth, Phân loại Tuổi (`MINOR`/`ADULT`), Phòng chat & STOMP
- [ ] **H-01:** Dựng cấu hình nền Spring Boot (Security JWT, WebSocket STOMP, RabbitMQ, MinIO, MongoDB) & Entity/Document/DTO dùng chung
  - **File:** `backend/src/main/java/com/aegischat/config/*`, `backend/src/main/java/com/aegischat/common/*`
  - **DoD:** `mvn compile` pass; khởi động kết nối xanh Postgres/Mongo/Redis/MinIO/RabbitMQ.
- [ ] **H-02:** Cài đặt `AuthService` (đăng ký phân loại `MINOR`/`ADULT` theo `date_of_birth`, login auto-upgrade khi đủ 18 tuổi) & `AgeUpgradeScheduler` (`00:00`) + Unit Test
  - **File:** `backend/src/main/java/com/aegischat/auth/*`, `backend/src/test/java/com/aegischat/auth/AuthServiceAgeTest.java`
  - **DoD:** `mvn test -Dtest=AuthServiceAgeTest` pass (`17 -> MINOR`, `18 -> ADULT + ON`, giữ nguyên `trustScore`).
- [ ] **H-03:** Cài đặt `RoomController`, `RoomService` (`DIRECT`/`GROUP`, `ROOM_OWNER`, kiểm tra bạn `ACCEPTED`), `ChatStompController` (`/app/chat.sendText`, `/app/chat.typing`)
  - **File:** `backend/src/main/java/com/aegischat/room/*`
  - **DoD:** `01-auth-shield-and-rooms.http` tạo phòng & gửi text STOMP thành công.
- [ ] **H-03b:** Cài đặt tính năng Tìm kiếm & Kết bạn (`FriendshipController`, `FriendshipService`, `FriendshipRepository`, tự mở phòng `DIRECT` khi accept + STOMP `/user/queue/friend-events`) + Unit Test
  - **File:** `backend/src/main/java/com/aegischat/friend/*`, `backend/src/test/java/com/aegischat/friend/FriendshipServiceTest.java`
  - **DoD:** `mvn test -Dtest=FriendshipServiceTest` pass (`400` tự kết bạn, `409` trùng 2 chiều, `403` sai người accept, accept tự mở phòng `DIRECT`).

## F02 — Personal Shield, Trust Score Engine & Lọc `mediaUrl`
- [ ] **H-04:** Cài đặt `UserShieldController` (`PATCH /api/v1/users/me/shield`, chặn `403` với `MINOR`), `TrustScoreService` (trừ leo thang 24h `-15/-25/-30/-30`, `< 50 PREMOD_HOLD`, `< 20` khóa media, hoàn 100%, `+5/tuần`) & `MediaAccessFilterService`
  - **File:** `backend/src/main/java/com/aegischat/trust/*`, `backend/src/main/java/com/aegischat/auth/UserShieldController.java`, `backend/src/main/java/com/aegischat/sync/MediaAccessFilterService.java`, `backend/src/test/java/com/aegischat/trust/*`
  - **DoD:** `mvn test` pass toàn bộ test biên `trust_score`, trừ leo thang 24h và test `MINOR` luôn nhận `mediaUrl = null`.
- [ ] **H-05:** Cài đặt `ModerationResultConsumer` đọc `moderation.result.queue`, cập nhật MongoDB, áp dụng trừ điểm 24h nếu `BLOCKED`, tạo ticket nếu `PREMOD_HOLD`/`is_uncertain`/`MINOR_BLURRED`, phát STOMP đã lọc theo từng user
  - **File:** `backend/src/main/java/com/aegischat/sync/ModerationResultConsumer.java`
  - **DoD:** Gửi job test từ RabbitMQ → MongoDB & PostgreSQL cập nhật đúng, client `MINOR` không nhận `mediaUrl`.

## F03 — AI Core (`ai-service/`), Ngưỡng Động, Entropy & Grad-CAM
- [ ] **H-06:** Dựng `ai-service/core/` (`config.py`, `base_plugin.py`, `rabbitmq_client.py` với `prefetch=1` + `asyncio.to_thread`, `minio_client.py`, `redis_sha256_cache.py` chỉ cache xác suất thô), `schemas.py`, `main.py`
  - **File:** `ai-service/core/*`, `ai-service/schemas.py`, `ai-service/main.py`
  - **DoD:** `uvicorn main:app --port 8090` chạy lên, `GET /health` trả `ok` + kết nối xanh RabbitMQ/Redis/MinIO.
- [ ] **H-07:** Cài đặt `dynamic_threshold.py` (guard $P_{\text{Safe}} \ge 0.70$), `uncertainty_metrics.py` (Margin ranh giới `Safe` vs `Bạo lực`, chỉ xét $P_{\text{Safe}} \ge 0.20$) & `gradcam_engine.py` (có on-demand fallback) + Unit Test `pytest`
  - **File:** `ai-service/xai/*`, `ai-service/tests/test_xai_threshold_and_uncertainty.py`
  - **DoD:** `pytest tests/test_xai_threshold_and_uncertainty.py` pass khớp 100% bảng mẫu `trust_score = 100 / 60 / 35` và test chống bắt oan `Safe 73%` / `Blood 48% vs Fighting 46%`.

## F04 & F05 — Live Head-Retrain, Admin XAI & Frontend Core
- [ ] **H-08:** Cài đặt `head_retrainer.py` (Backbone Freezing + tối thiểu 10 mẫu mới + Replay 70/30 + Focal Loss + Golden Test Gate kiểm tra `F1` & `Recall >= 0.85`), `model_registry_loader.py` (Hot-Reload/Rollback đồng bộ cả `.onnx` & `.pth`) & endpoint `/internal/v1/retrain`, `/internal/v1/reload`
  - **File:** `ai-service/retrain/*`, `ai-service/tests/test_retrain_gate.py`
  - **DoD:** `pytest tests/test_retrain_gate.py` pass (chặn deploy khi `< 10` mẫu, `F1_new < F1_old` hoặc Recall tụt `< 0.85`; reload đồng bộ `.onnx + .pth`).
- [ ] **H-09:** Cài đặt `AdminTicketController`, `AdminTicketService` (`@Transactional` + `PolyglotSyncPublisher` → `db.sync.queue`), `PolyglotSyncConsumer` (Idempotent `sync_version` guard), `SuperAdminController`, `AuditLogService`
  - **File:** `backend/src/main/java/com/aegischat/admin/*`, `backend/src/main/java/com/aegischat/sync/PolyglotSync*`, `backend/src/test/java/com/aegischat/sync/PolyglotSyncConsumerTest.java`
  - **DoD:** `mvn test` pass; `04-admin-trust-and-retrain.http` chạy trọn luồng Resolve → MongoDB đồng bộ `OVERRIDDEN_SAFE`.
- [ ] **H-10:** Dựng khung Frontend `shadcn/ui`, `types/`, `services/` (`apiClient.ts`, `stompClient.ts`), các trang `LoginPage`, `RegisterPage`, `ChatPage`, `SettingsPage`, `AdminDashboardPage`, `SuperAdminControlPage`, `components/friends/*` & `components/admin/*`
  - **File:** `frontend/src/components/ui/*`, `frontend/src/types/*`, `frontend/src/services/*`, `frontend/src/pages/*`, `frontend/src/components/friends/*`, `frontend/src/components/admin/*`
  - **DoD:** `npx tsc --noEmit && npm run build` thành công, tuân thủ `DESIGN_SYSTEM.md` không dùng AI-slop.
