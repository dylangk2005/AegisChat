---
id: F05
level: L2
owner: hai
status: approved
approved_by: hai
updated: 2027-01-01
superseded_by: null
---
# F05: Hàng chờ Hậu kiểm Admin, Đồng bộ Polyglot & Bảng điều khiển Super Admin

- **Phụ trách:** Hải (Trưởng nhóm)
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `02-database-polyglot.md`, `03-api-rabbitmq-stomp-contract.md`

---

## 1. Mục tiêu
Xây dựng toàn bộ giao diện và backend cho `ADMIN` (hậu kiểm Grad-CAM, xử lý `PREMOD_HOLD`/`APPEAL`/`UNCERTAIN_AUTO_FLAG`, chỉnh `trust_score`) và `SUPER_ADMIN` (quản lý `ADMIN`, cấu hình ngưỡng toàn cục, kích hoạt Live Retrain/Rollback, tra cứu `AUDIT_LOGS`), đảm bảo đồng bộ chặt chẽ PostgreSQL → RabbitMQ (`db.sync.queue`) → MongoDB.

## 2. Luồng xử lý
1. **Hàng chờ & Claim/Unclaim Ticket (`ADMIN`, `SUPER_ADMIN`):**
   - `GET /api/v1/admin/tickets` ghép metadata từ PostgreSQL với thông tin tin nhắn/xác suất/Grad-CAM/Video segments từ MongoDB (chính sách Option B: chỉ tự sinh phiếu cho `PREMOD_HOLD` và các phiếu do người dùng chủ động gửi).
   - `GET /api/v1/admin/tickets/{id}` trả kèm `roomName`, mã phiếu chuẩn hóa `#XXXX-YYYY` (`formatTicketCode`).
   - `POST /api/v1/admin/tickets/{id}/claim`: cập nhật `status = IN_REVIEW`, `claimed_by = adminId` (atomic check tránh 2 Admin nhận cùng 1 ticket).
   - `POST /api/v1/admin/tickets/{id}/unclaim`: cho phép người đang giữ phiếu hoặc `SUPER_ADMIN` trả phiếu về `PENDING` để người khác xử lý.
2. **Duyệt Ticket & Đồng bộ Polyglot (`POST /api/v1/admin/tickets/{id}/resolve`):**
   - Trong **1 `@Transactional` PostgreSQL**:
     - Cập nhật `MODERATION_TICKETS` (`APPROVED_SAFE` hoặc `CONFIRMED_VIOLATION`, `human_verified_label`, `reviewed_by`, `resolved_at`).
     - Gọi `TrustScoreService`: hoàn 100% nếu `APPROVED_SAFE`; trừ `-10` (nếu report lọt lưới) hoặc `-5` (nếu khiếu nại sai bị bác bỏ).
     - Nếu `addToTraining = true`: chèn `TRAINING_SAMPLES` (`READY_FOR_TRAIN` hoặc `PENDING_CURATION`).
     - Ghi `AUDIT_LOGS`.
   - Sau commit: bắn `PolyglotSyncEvent` (`syncVersion = current + 1`) vào `db.sync.queue`.
   - `PolyglotSyncConsumer` cập nhật MongoDB (`sync_version < event.syncVersion`), phát STOMP `MESSAGE_ADMIN_OVERRIDDEN` tới `/topic/room.{roomId}`.
3. **Độc quyền `SUPER_ADMIN`:**
   - Tạo/khóa tài khoản `ADMIN` (`POST /api/v1/super-admin/admins`).
   - Chỉnh `AI_GLOBAL_CONFIGS` (`PUT /api/v1/super-admin/ai/config`).
   - Xem `MODEL_VERSIONS` + kích hoạt Retrain/Rollback + tra cứu `AUDIT_LOGS`.
4. **Giao diện Admin & Super Admin (`frontend/`):**
   - Thiết kế hợp nhất trong **`AdminPortalOverlay.tsx`** theo **Aegis Sapphire & `shadcn-admin`** (`DESIGN_SYSTEM.md`: nền `#FFFFFF`/`#111827`, viền `1px solid #E2E8F0`, màu nhấn `#2563EB`), nhãn vai trò `Quản trị cấp cao` cho `SUPER_ADMIN`, thông báo nổi `.aegis-toast` không chiếm layout flex.
   - **Tab Duyệt nội dung:** đối sánh song song Ảnh gốc / Khung video ↔ Grad-CAM (click để phóng to Lightbox), biểu đồ xác suất 4 lớp, thẻ tóm tắt kết quả cho phiếu đã xử lý, nút nhận/hủy nhận xử lý phiếu.
   - **Tab Người dùng:** bảng dữ liệu thật (`GET /api/v1/admin/users`, **10 người dùng/trang**, sticky `thead`, phân trang ghim đáy `AdminPager`), avatar thật qua `AdminUserAvatar`, modal **Quản lý người dùng** 2 tab căn giữa màn hình và modal **Tạo kiểm duyệt viên** căn giữa màn hình (chỉ `SUPER_ADMIN`).
   - **Tab Mô hình AI & Nhật ký:** biểu đồ F1 thật từ `MODEL_VERSIONS`, switcher Ma trận nhầm lẫn 4×4, panel upload/gắn nhãn/sửa/xóa mẫu Active Learning, nút Retrain (tối thiểu 10 mẫu) & Rollback, và bảng `AUDIT_LOGS`.

## 3. Đầu vào / Đầu ra
- **Input:** `ResolveTicketRequest`, `AdjustTrustRequest`, `UpdateGlobalConfigRequest`, `CreateAdminRequest`.
- **Output:** `TicketDetailDto`, `ModelVersionDto[]`, `AuditLogDto[]`, STOMP `NEW_HIGH_PRIORITY_TICKET`, `MESSAGE_ADMIN_OVERRIDDEN`.

## 4. Edge Cases
- `ADMIN` gọi endpoint `/api/v1/super-admin/**` → Spring Security trả `403 Forbidden`.
- Ticket đã được Admin A claim (`IN_REVIEW`) mà Admin B bấm claim → trả `409 Conflict`.
- `PolyglotSyncConsumer` nhận lại cùng 1 `eventId` / `syncVersion <= current` → bỏ qua an toàn (Idempotent), không ghi đè ngược dữ liệu mới hơn; lỗi MongoDB 3 lần → đẩy `db.sync.dlq`.

## 5. File được phép đụng
- `backend/src/main/java/com/aegischat/admin/` (`AdminTicketController.java`, `AdminTicketService.java`, `AdminUserController.java`, `SuperAdminController.java`, `AuditLogService.java`)
- `backend/src/main/java/com/aegischat/sync/` (`PolyglotSyncPublisher.java`, `PolyglotSyncConsumer.java`)
- `backend/src/test/java/com/aegischat/sync/` (`PolyglotSyncConsumerTest.java`)
- `frontend/src/pages/` (`AdminDashboardPage.tsx`, `SuperAdminControlPage.tsx`)
- `frontend/src/components/admin/` (`GradCamCompareCard.tsx`, `RetrainControlPanel.tsx`, `AuditLogTable.tsx`)

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- JUnit 5 (`PolyglotSyncConsumerTest`): xác nhận tính Idempotent khi nhận trùng `syncVersion`, và test phân quyền `@PreAuthorize` chặn `ADMIN` khỏi `/api/v1/super-admin/**`.
- `.http` `04-admin-trust-and-retrain.http` chạy trọn vẹn luồng Claim → Resolve → kiểm tra MongoDB đã đồng bộ `OVERRIDDEN_SAFE`.
- `npx tsc --noEmit && npm run build` thành công, Admin Dashboard hiển thị đúng `DESIGN_SYSTEM.md` không dùng emoji hay gradient AI-slop.
