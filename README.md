# AegisChat v2.1

Nền tảng nhắn tin realtime tích hợp **AI tự chủ kiểm duyệt ảnh & video bạo lực chủ động** với 4 lớp phân loại cố định: `Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault`.

## Tính năng cốt lõi
- **Xác thực & Google Sign-In/Sign-Up:** Hỗ trợ đăng ký/đăng nhập email + OTP và đăng nhập/đăng ký nhanh bằng Google (xác thực `idToken` phía server, luồng onboarding 3 bước toàn màn hình trung lập tuổi, tự động nhập ảnh đại diện Google an toàn qua SSRF allowlist & kiểm duyệt AI `SAFE`).
- **Bảo vệ theo độ tuổi (`MINOR` / `ADULT`):** Tài khoản dưới 18 tuổi bị khóa cứng `personal_shield = LOCKED_STRICT`, chỉ xem nội dung `SAFE` (`mediaUrl = null` đối với nội dung nghi ngờ/`BLOCKED`). Tự nâng lên `ADULT` (`ON` — *Safe by Default*) khi đủ 18 tuổi.
- **Personal Shield & Trust Score (`0–100`):** Ngưỡng quyết định động theo điểm uy tín; chỉ tự động chặn cứng (`BLOCKED`) đối với `Blood_Gore` hoặc người gửi uy tín thấp, còn bạo lực/vũ khí khác mặc định cảnh báo làm mờ cho tài khoản `ADULT`; `< 50` kích hoạt Pre-moderation (`PREMOD_HOLD`), `< 20` khóa gửi media.
- **Explainable AI (Grad-CAM) & Uncertainty Flagging:** Tính Entropy/Margin phát hiện ca AI phân vân (`UNCERTAIN_AUTO_FLAG`), sinh heatmap Grad-CAM (tự nạp checkpoint PyTorch khi khởi động) hỗ trợ kiểm duyệt viên.
- **Live Head-Retrain & Hot-Reload:** Đóng băng backbone MobileNetV3-Large, trộn 70/30 Experience Replay, kiểm tra Golden Test Gate trước khi nâng phiên bản đồng bộ `.onnx` + `.pth` lên MinIO (hỗ trợ tải ảnh mẫu thủ công `ADMIN_UPLOAD`, gắn nhãn từng ảnh và rollback an toàn). Mô hình nền `v1.0.0`: `Macro-F1 = 94.05%`, `FPR = 10.56%`, tốc độ `9.75 ms/ảnh` trên CPU.
- **Kiểm duyệt Video 2 pha:** Trích xuất `I-frame` + lọc chuyển động `Grid 4×4` → Zoom-in `3–4 fps` với cửa sổ trượt thời gian $W = 3$, đánh dấu `violated_segments` trên timeline.

---

## Kiến trúc & Cổng Dịch vụ

| Thành phần | Công nghệ / Runtime | Cổng mặc định |
| :--- | :--- | :--- |
| **Backend API & STOMP** | Java 25 LTS + Maven 3.9+ + Spring Boot 4.2.0 | `http://localhost:8088` |
| **AI Service** | Python 3.14 (fallback 3.11/3.12) + FastAPI + ONNX Runtime / PyTorch CPU + FFmpeg | `http://localhost:8090` |
| **Frontend** | Node.js 22 LTS + React + Vite + TypeScript + TailwindCSS | `http://localhost:5174` |
| **PostgreSQL 16** | Dữ liệu quan hệ (users, rooms, trust, tickets, audit, model versions) | `localhost:15432` |
| **MongoDB 8** | Lưu trữ tin nhắn & kết quả kiểm duyệt (`chat_messages`) | `localhost:17017` |
| **Redis 7** | Cache hash `SHA-256` & OTP email | `localhost:16379` |
| **MinIO** | Object Storage (`raw-media`, `gradcam-heatmaps`, `video-evidence-frames`, `active-learning`) | `19000` (API) / `19001` (Console) |
| **RabbitMQ** | Hàng đợi bất đồng bộ (`moderation.*`, `db.sync.*`, DLQ) | `25672` (AMQP) / `25673` (UI) |

---

## Khởi chạy nhanh (Windows PowerShell)

### 1. Bật hạ tầng Docker & tạo `.env`
Script tự sao chép `.env.example` → `.env` nếu chưa tồn tại và khởi chạy 5 dịch vụ nền + `minio-init`:

```powershell
.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```

> Lưu ý: Để test gửi OTP xác thực email khi đăng ký, cập nhật các biến `SMTP_*` trong `.env` (dùng Gmail App Password 16 ký tự). Để bật đăng nhập/đăng ký bằng Google, khai báo `GOOGLE_CLIENT_ID` và `VITE_GOOGLE_CLIENT_ID` trong `.env` (cùng một OAuth 2.0 Web Client ID; nếu demo qua Cloudflare Tunnel cần thêm domain `https://*.trycloudflare.com` vào Authorized JavaScript origins và `CORS_ALLOWED_ORIGINS`).

### 2. Chạy Backend (Spring Boot)
```powershell
cd backend
mvn spring-boot:run
```

### 3. Chạy AI Service (FastAPI)
Lần đầu thiết lập môi trường ảo (yêu cầu đã cài `ffmpeg` & `ffprobe`):
```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```
Khởi chạy server:
```powershell
cd ai-service
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090
```

### 4. Chạy Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```

---

## Tài khoản Demo Seed (`infra/postgres/02-seed.sql`)

Mật khẩu mặc định cho tất cả tài khoản demo: `Aegis@2026`

| Username | Vai trò (`role`) | Loại tài khoản | `personal_shield` | Điểm uy tín / Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| `superadmin` | `SUPER_ADMIN` | `ADULT` | `ON` | `100` / `GOOD` |
| `admin` | `ADMIN` | `ADULT` | `ON` | `100` / `GOOD` |
| `hai` | `USER` | `ADULT` | `ON` | `96` / `GOOD` |
| `tam` | `USER` | `ADULT` | `ON` | `98` / `GOOD` |
| `nam` | `USER` | `ADULT` | `ON` | `94` / `GOOD` |
| `kid_demo` | `USER` | `MINOR` | `LOCKED_STRICT` | `100` / `GOOD` |
| `linh_ngo` | `USER` | `ADULT` | `ON` | `90` / `GOOD` |
| `spam_demo` | `USER` | `ADULT` | `ON` | `42` / `MONITORED` |

---

## Kiểm thử & Build

```powershell
# Backend
cd backend; mvn test

# AI Service
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend
cd frontend; npx tsc --noEmit; npm run build
```

---

## Tài liệu & Phân vùng Nhóm

- **Quy tắc chung & phân vùng sở hữu:** [AGENTS.md](AGENTS.md)
- **Hệ thống Spec (L1 / L2 / L3):** [docs/specs/README.md](docs/specs/README.md)
- **Design System:** [docs/design-system/DESIGN_SYSTEM.md](docs/design-system/DESIGN_SYSTEM.md)
- **Sổ tay từng thành viên:**
  - Hải (Lead / Core / XAI / Retrain / Admin): [docs/team/HAI_WORKSPACE.md](docs/team/HAI_WORKSPACE.md)
  - Tâm (Vision AI / Image Flow / Dataset): [docs/team/TAM_WORKSPACE.md](docs/team/TAM_WORKSPACE.md)
  - Nam (Video AI / Video Flow / Timeline): [docs/team/NAM_WORKSPACE.md](docs/team/NAM_WORKSPACE.md)

## Tài nguyên không commit lên Git
Không commit file bí mật và tài nguyên nặng: `.env`, model weights (`*.onnx`, `*.pth`, `*.pt`), ảnh/video trong `dataset/raw/`, `dataset/processed/`, `dataset/videos/`. Nhóm đồng bộ dataset và weights qua Google Drive chung (xem [dataset/README.md](dataset/README.md) và [ai-service/models/README.md](ai-service/models/README.md)).
