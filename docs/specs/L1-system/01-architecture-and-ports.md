---
id: L1-01
level: L1
owner: hai
status: approved
approved_by: hai
updated: 2026-12-15
superseded_by: null
---
# L1-01: Kiến trúc Tổng thể, Runtime Khóa cứng & Quy hoạch Cổng

> **Phạm vi khóa cứng (Chỉ Hải sửa).** Mọi thay đổi về cổng, phiên bản runtime, phân vùng thư mục hoặc tên service phải được cập nhật tại đây trước khi triển khai.

## Tóm tắt dễ hiểu

Tài liệu này là bản đồ tổng thể của **AegisChat**. Nó liệt kê tám dịch vụ cấu thành hệ thống, cổng mạng riêng cho từng dịch vụ để tránh xung đột khi chạy trên máy cá nhân, và cách nhóm chia thư mục để ba thành viên làm việc không giẫm chân nhau.

Về mặt hoạt động, tin nhắn văn bản luôn được gửi thẳng để đạt tốc độ tức thì. Riêng ảnh và video sẽ được chuyển sang hàng đợi nền để AI kiểm duyệt theo bốn nhóm nội dung (*An toàn, Máu me, Vũ khí đe dọa, Ẩu đả*), đồng thời tự điều chỉnh mức lọc theo độ tuổi người nhận và **Điểm Uy Tín** của người gửi.

---

## 1. Runtime Khóa cứng (Đồng bộ trên cả 3 máy)

| Thành phần | Phiên bản Khóa cứng | Ghi chú |
| :--- | :--- | :--- |
| **Backend** | **JDK 25 LTS** (`25.0.4+`) + **Maven 3.9+** + **Spring Boot 4.2.0** | Cổng `8088` (Spring Framework 7, Jackson 3 `tools.jackson.databind.*`, `spring-boot-starter-webmvc`) |
| **AI Microservice** | **Python 3.14** (`3.14.3+`, fallback về `3.11`/`3.12` nếu wheel `torch`/`onnxruntime` chưa hỗ trợ) | FastAPI + ONNX Runtime + PyTorch CPU-only (`ai-service/.venv/`), cổng `8090` |
| **Frontend** | **Node.js 22 LTS** + `npm` | React + Vite + TypeScript + TailwindCSS + `shadcn/ui`, cổng `5174` |
| **Hạ tầng Local** | **Docker Desktop** | 5 dịch vụ hạ tầng cô lập cổng |
| **Xử lý Video** | **FFmpeg & ffprobe** (`winget install Gyan.FFmpeg`) | Kiểm tra thời lượng `<= 60s` + pipeline 2 pha (`I-frame + Grid 4×4` → `Zoom-in 3–4 fps`) |

---

## 2. Quy hoạch 8 Service & Dải cổng Cô lập

| Thành phần | Service Name | Cổng nội bộ | Cổng Host (`localhost`) | Mục đích |
| :--- | :--- | :---: | :---: | :--- |
| **PostgreSQL 16** | `aegis-postgres` | `5432` | `15432` | Dữ liệu ACID (10 bảng ERD) |
| **MongoDB 8** | `aegis-mongo` | `27017` | `17017` | `chat_messages`, `video_analysis`, `ai_metadata` |
| **Redis 7** | `aegis-redis` | `6379` | `16379` | Cache `SHA-256` media, STOMP sessions, presence |
| **MinIO S3** | `aegis-minio` | `9000` / `9001` | `19000` / `19001` | API `19000`, Console `19001` (4 buckets) |
| **RabbitMQ** | `aegis-rabbitmq` | `5672` / `15672` | `25672` / `25673` | AMQP `25672`, Management UI `25673` |
| **Spring Boot API** | `aegis-backend` | `8080` | `8088` | REST API + WebSocket STOMP Broker + RBAC |
| **FastAPI AI Service** | `aegis-ai` | `8000` | `8090` | RabbitMQ Workers + `/health`, `/internal/v1/*` |
| **React Frontend** | `aegis-frontend` | `80` / `5173` | `5174` | Chat Messenger Light & Admin Dashboard |

---

## 3. Mô hình Kiến trúc & Nguyên tắc Bất biến

1. **Hybrid Microservice + RabbitMQ + Polyglot Persistence:**
   - Tin nhắn văn bản chạy realtime trực tiếp qua STOMP (`/app/chat.sendText` → `/topic/room.{roomId}`).
   - Ảnh & Video upload qua REST (`POST /api/v1/messages/media`), lưu gốc lên MinIO `raw-media`, ghi MongoDB `PENDING`, rồi đẩy sang RabbitMQ tách riêng 2 hàng đợi (`moderation.image.queue` nhanh và `moderation.video.queue` nặng).
2. **AI Plugin Pattern (`BaseModerationPlugin`):**
   - Trong `ai-service/core/base_plugin.py`, định nghĩa hợp đồng `can_handle(media_type)` và `analyze(media_bytes, context) -> ModerationResult`.
   - `ImagePlugin` (Tâm) và `VideoPlugin` (Nam) cùng dùng chung `XAI & Dynamic Decision Engine` (Hải), sẵn sàng mở rộng `TextPlugin`/`AudioPlugin` mà không sửa Java hay RabbitMQ.
   - **Cấm** gọi API AI kiểm duyệt bên thứ 3 (OpenAI, Gemini, Sightengine, AWS Rekognition...).
3. **4 Lớp Phân loại Cố định:**
   - `Safe` • `Blood_Gore` (trọng số `1,15`) • `Weapon_Threat` (trọng số `1,10`) • `Fighting_Assault` (trọng số `1,00`).
4. **RBAC 3 Role & Bảo vệ theo Độ tuổi / Điểm Uy Tín:**
   - Roles: `USER` (kèm `MEMBER` / `OWNER` trong phòng chat), `ADMIN`, `SUPER_ADMIN`.
   - **`MINOR` (< 18 tuổi theo `date_of_birth`):** Khóa cứng `personal_shield = LOCKED_STRICT`; chỉ nhận `SAFE`; ẩn tuyệt đối nội dung nghi ngờ/`BLOCKED` và Backend **bắt buộc trả `mediaUrl = null`**. Tự động nâng cấp lên `ADULT` với `personal_shield = ON` (*Safe by Default*, giữ nguyên `trust_score`) khi đủ 18 tuổi (lúc login & job `@Scheduled 00:00`).
   - **`ADULT` (≥ 18 tuổi):** Mặc định `personal_shield = ON`, được phép chuyển `ON`/`OFF` (`BLURRED` được mở khóa xem tạm; `BLOCKED` luôn bị chặn `mediaUrl = null` từ Backend).
   - **100% ảnh & video của mọi tài khoản đều đi qua AI kiểm duyệt.** Khác biệt theo **`trust_score` (`0–100`, mặc định `100`) & 6 trạng thái `account_status`**:
     - `80–100` (`GOOD`): gửi mượt tức thì (AI quét song song nền; ca phân vân chỉ làm mờ cảnh báo).
     - `50–79` (`WARNED`): gửi bình thường kèm cảnh báo ở *Trạng thái tài khoản*.
     - `20–49` (`MONITORED` — **AI Pre-check**): giữ tại server chờ **AI quét xong trước** mới phát ra phòng chat (ảnh sạch tự qua sau ~0.5s, ảnh bạo lực bị AI chặn ngay, chỉ ca AI phân vân mới tạo phiếu `PREMOD_HOLD` cho Admin → không tắc cổ chai Admin khi đông user).
     - `1–19` (`MEDIA_RESTRICTED`): tạm khóa gửi Ảnh/Video (vẫn nhắn chữ).
     - `0` hoặc bị Admin khóa (`TEMP_BANNED` / `BANNED`): rớt `0` tự động tạm khóa tài khoản (24h–7 ngày, cho phép gửi yêu cầu xem xét); Admin có thể khóa vĩnh viễn ca cố tình vi phạm nặng.
   - **Phạt leo thang theo số lần vi phạm trong 24h:** Lần 1 `-15`, Lần 2 `-25`, Lần 3 `-30`, Lần 4 `-30` (tổng `-100` → rớt `0` tự động tạm khóa); Admin xác nhận vi phạm nặng trừ gốc `-25` hoặc khóa trực tiếp; khiếu nại sai sự thật trừ `-10`. Khiếu nại thành công hoàn 100% điểm và hủy lượt đếm tái phạm 24h; 7 ngày liên tiếp không vi phạm hồi `+5` điểm (tối đa `100`). Hết hạn `TEMP_BANNED` tự mở về `20` điểm (`MONITORED`).

---

## 4. Phân vùng Sở hữu Thư mục ("Đất ai nấy cày")

| Phân hệ | Hải (Trưởng nhóm) | Tâm (Vision & Ảnh) | Nam (Video AI) |
| :--- | :--- | :--- | :--- |
| **`ai-service/`** | `core/`, `xai/`, `retrain/`, `main.py`, `schemas.py`, `requirements.txt`, `models/README.md` | `vision/`, `dataset/` | `video/` |
| **`backend/`** | `config/`, `common/`, `auth/`, `friend/`, `room/`, `trust/`, `admin/`, `sync/`, `pom.xml`, `application.yml` | `src/main/java/com/aegischat/media/image/` | `src/main/java/com/aegischat/media/video/` |
| **`frontend/src/`** | `components/ui/`, `types/`, `services/`, `pages/`, `components/friends/`, `components/admin/`, `package.json` | `components/chat/image/` | `components/chat/video/` |
| **`docs/`** | `docs/specs/L1-system/`, `L2-features/hai/`, `L3-tasks/hai-tasks.md`, `HAI_WORKSPACE.md`, `docs/design-system/` | `L2-features/tam/`, `L3-tasks/tam-tasks.md`, `TAM_WORKSPACE.md` | `L2-features/nam/`, `L3-tasks/nam-tasks.md`, `NAM_WORKSPACE.md` |
