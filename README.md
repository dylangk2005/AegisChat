<div align="center">

# AegisChat

**Ứng dụng nhắn tin thời gian thực tích hợp kiểm duyệt ảnh & video bạo lực bằng AI chạy trên CPU**

![Java](https://img.shields.io/badge/Java-25_LTS-007396?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.2.0-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11–3.14-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-ONNX_Runtime-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-Vite_%2B_TS-2563EB?style=flat-square&logo=react&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-80_JUnit_%2B_26_Pytest-16A34A?style=flat-square)

[Tổng quan](#-tính-năng-nổi-bật) · [Kiến trúc](#-kiến-trúc--cổng-dịch-vụ) · [Kết quả AI](#-mô-hình-ai--tài-nguyên-google-drive) · [Khởi chạy nhanh](#-khởi-chạy-nhanh-windows-powershell) · [Hướng dẫn chấm bài](./HUONG_DAN_SU_DUNG.md)

<br/>

<img src="docs/assets/landing.png" alt="Trang chủ AegisChat" width="92%"/>

</div>

---

## Giao diện thực tế

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/chat-3col.jpg" alt="Giao diện Chat 3 cột và kiểm duyệt ảnh theo ngữ cảnh"/><br/>
      <sub><b>Chat 3 cột</b> — Làm mờ / chặn ảnh vi phạm & khiếu nại trực tiếp</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/admin-gradcam.jpg" alt="Cổng quản trị duyệt nội dung với Grad-CAM"/><br/>
      <sub><b>Hậu kiểm XAI</b> — Đối sánh ảnh gốc và bản đồ nhiệt Grad-CAM thật</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/admin-ai-model.png" alt="Tab Mô hình AI và nạp mẫu học lại"/><br/>
      <sub><b>Quản trị mô hình AI</b> — Theo dõi chỉ số & nạp mẫu <code>ADMIN_UPLOAD</code></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/golden-test-cm.png" alt="Ma trận nhầm lẫn trên 705 ảnh Golden Test"/><br/>
      <sub><b>Đánh giá v1.0.0</b> — Ma trận nhầm lẫn trên 705 ảnh độc lập</sub>
    </td>
  </tr>
</table>

---

## Tính năng nổi bật

AegisChat phân loại nội dung media thành 4 nhóm nhãn: `Safe`, `Blood_Gore`, `Weapon_Threat` và `Fighting_Assault`.

- **Tách luồng bất đồng bộ:** Tin nhắn văn bản đi thẳng qua WebSocket STOMP. Ảnh và video được đẩy qua hàng đợi RabbitMQ sang dịch vụ AI riêng để không làm chậm phòng chat.
- **Xác thực kép & Cổng tuổi trung lập:** Hỗ trợ đăng ký email OTP và Google OAuth 2.0 (xác thực `idToken` phía máy chủ). Tài khoản Google mới đi qua 3 bước thiết lập với bước chọn ngày sinh trung lập, không nhắc mốc khóa 18 tuổi. Ảnh đại diện nhập từ Google được lọc tên miền chống SSRF, kiểm tra magic bytes và quét AI an toàn trước khi lưu.
- **Bảo vệ theo độ tuổi (`MINOR` / `ADULT`):** Tài khoản dưới 18 tuổi bị khóa cứng `personal_shield = LOCKED_STRICT`, máy chủ trả `mediaUrl = null` đối với mọi tệp chưa `SAFE`. Khi đủ 18 tuổi, tài khoản tự nâng lên `ADULT` với lá chắn mặc định bật (`ON`).
- **Ngưỡng động theo Điểm Uy Tín (`0–100`):** Chỉ tự chặn cứng (`BLOCKED`) với `Blood_Gore` hoặc người gửi uy tín thấp; các cảnh vũ khí/ẩu đả mức trung bình mặc định làm mờ cho tài khoản `ADULT`. Uy tín `< 50` kích hoạt tiền kiểm (`PREMOD_HOLD`), `< 20` tạm khóa gửi media.
- **Kiểm duyệt Video 2 pha:** Trích khung khóa (`I-frame`) kết hợp lọc tĩnh `Grid Motion Diff 4×4`, sau đó soi kỹ `3–4 fps` với cửa sổ trượt thời gian (`W = 3`) và đánh dấu đoạn vi phạm trên thanh timeline.
- **Hậu kiểm XAI & Học chủ động:** Áp dụng chính sách tạo phiếu chọn lọc (`PREMOD_HOLD`, khiếu nại và tố cáo), hỗ trợ nhận/hủy nhận phiếu, xem bản đồ nhiệt Grad-CAM (`features.16.0`), tải mẫu thủ công (`ADMIN_UPLOAD`), chạy `Live Head-Retrain` (trộn Replay `70/30`), tự chặn mô hình suy giảm qua `Evaluation Gate` và `Rollback` từ MinIO.

---

## Kiến trúc & Cổng dịch vụ

<p align="center">
  <img src="docs/assets/architecture.png" alt="Kiến trúc đa dịch vụ bất đồng bộ AegisChat" width="90%"/>
</p>

| Thành phần | Công nghệ / Runtime | Cổng mặc định |
| :--- | :--- | :--- |
| **Frontend** | Node.js 22 LTS · React · Vite · TypeScript · TailwindCSS | `http://localhost:5174` |
| **Backend API & STOMP** | Java 25 LTS · Maven 3.9+ · Spring Boot 4.2.0 | `http://localhost:8088` |
| **AI Service** | Python 3.11–3.14 · FastAPI · ONNX Runtime · PyTorch CPU · FFmpeg | `http://localhost:8090` |
| **PostgreSQL 16** | Dữ liệu quan hệ (tài khoản, phòng chat, uy tín, phiếu duyệt, mô hình) | `localhost:15432` |
| **MongoDB 8** | Lịch sử tin nhắn & metadata kiểm duyệt (`chat_messages`) | `localhost:17017` |
| **Redis 7** | Cache kết quả theo `SHA-256`, presence và OTP email | `localhost:16379` |
| **MinIO** | Lưu trữ tệp (`raw-media`, `gradcam-heatmaps`, `video-evidence-frames`, `active-learning`) | `19000` (API) / `19001` (UI) |
| **RabbitMQ** | Hàng đợi `moderation.*`, `db.sync.*` và DLQ | `25672` (AMQP) / `25673` (UI) |

---

## Mô hình AI & Tài nguyên Google Drive

Toàn bộ dữ liệu sạch và trọng số mô hình không lưu trên Git. Tải tại:

> **[AegisChat — Dataset & Models (Google Drive)](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8)**

| Tệp trên Drive | Đặt tại máy cục bộ | Mô tả |
| :--- | :--- | :--- |
| `models/model_v1.0.onnx` (`16,82 MB`) | `ai-service/models/model_v1.0.onnx` | Trọng số suy luận CPU (ONNX Runtime) |
| `models/model_v1.0.pth` (`17,07 MB`) | `ai-service/models/model_v1.0.pth` | Checkpoint PyTorch cho Grad-CAM & `Live Head-Retrain` |
| `aegis_dataset.zip` (`492,46 MB`) | *(giải nén ngoài repo khi train)* | Bộ dữ liệu sạch `4.710` ảnh (`train 3.299 / val 706 / golden_test 705`) |

### Kết quả đo thực tế mô hình nền `v1.0.0` (CPU cục bộ)

| Chỉ số | Giá trị | Ghi chú |
| :--- | :---: | :--- |
| **Accuracy (`golden_test`, 705 ảnh)** | **`94,04%`** (`663/705`) | Không rò rỉ `source_group`, `0` ảnh trùng SHA-256 |
| **Macro-F1** | **`94,05%`** | Chênh lệch `val_F1` (`95,17%`) chỉ `1,12%` |
| **Min Violation Recall** | **`95,08%`** | Cả 3 lớp vi phạm đều vượt `95%` |
| **FPR (lớp `Safe`)** | **`10,56%`** (`19/180`) | Các mẫu bẫy đỏ thực phẩm đạt `Safe > 99,7%` |
| **Độ trễ suy luận ảnh đơn (`batch=1`)** | **`4,80 ms`** | Nhanh hơn `5,93×` so với PyTorch gốc (`28,46 ms`); trọn vòng `13,44 ms` |
| **Độ trễ lô video (`batch=8`)** | **`8,95 ms/khung`** | Tổng `71,62 ms` so với PyTorch `127,11 ms` (`1,77×`) |
| **Chu kỳ `Live Head-Retrain` / `Rollback`** | **`14,03 s` / `99,3 ms`** | Thử nghiệm trên CPU với tỷ lệ Replay `70/30` |

---

## Khởi chạy nhanh (Windows PowerShell)

> Nếu bạn tải **bản ZIP nộp bài** hoặc mới dùng lần đầu, xem hướng dẫn từng bước chi tiết tại **[HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md)**.

### 1. Dựng 5 dịch vụ Docker & khởi tạo `.env`
```powershell
.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```
*Mặc định `.env.example` để `AI_INFERENCE_MODE=mock`. Sau khi chép `model_v1.0.onnx` và `model_v1.0.pth` vào `ai-service/models/`, mở `.env` và đổi thành **`AI_INFERENCE_MODE=onnx`** để chạy AI thật.*

*(Tùy chọn)* Điền `SMTP_*` (Gmail App Password 16 ký tự) để gửi OTP thật, và điền `GOOGLE_CLIENT_ID` + `VITE_GOOGLE_CLIENT_ID` để bật đăng nhập bằng Google.

### 2. Chạy Backend, AI Service và Frontend (3 cửa sổ PowerShell)
```powershell
# Cửa sổ 1 — Backend (http://localhost:8088)
cd backend
mvn spring-boot:run

# Cửa sổ 2 — AI Service (http://localhost:8090)
cd ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090

# Cửa sổ 3 — Frontend (http://localhost:5174)
cd frontend
npm install
npm run dev
```

Tắt hạ tầng Docker khi nghỉ:
```powershell
.\scripts\dev.ps1 down
```

---

## Tài khoản Demo có sẵn

Mật khẩu chung cho cả 8 tài khoản seed (`infra/postgres/02-seed.sql`): **`Aegis@2026`**

| Username | Vai trò | Độ tuổi | Lá chắn | Uy tín / Trạng thái | Mục đích test nhanh |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `superadmin` | `SUPER_ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Quản lý Admin, chỉnh ngưỡng, `ADMIN_UPLOAD`, Retrain/Rollback |
| `admin` | `ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Duyệt phiếu Grad-CAM, quản lý người dùng |
| `hai` | `USER` | `ADULT` | `ON` | `96` / `GOOD` | Chat thường, bật/tắt lá chắn, khiếu nại |
| `tam` | `USER` | `ADULT` | `ON` | `98` / `GOOD` | Chat nhóm / đối chiếu hiển thị |
| `nam` | `USER` | `ADULT` | `ON` | `94` / `GOOD` | Chat nhóm / test gửi video |
| `kid_demo` | `USER` | `MINOR` | `LOCKED_STRICT` | `100` / `GOOD` | Test chặn cứng `mediaUrl = null` cho `< 18` tuổi |
| `linh_ngo` | `USER` | `ADULT` | `ON` | `90` / `GOOD` | Tài khoản người dùng phổ thông |
| `spam_demo` | `USER` | `ADULT` | `ON` | `42` / `MONITORED` | Test cơ chế tiền kiểm `PREMOD_HOLD` |

---

## Kiểm thử & Build

```powershell
# Backend (80/80 JUnit pass)
cd backend; mvn test

# AI Service (26/26 Pytest pass)
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend (2.130 modules, 0 lỗi TypeScript)
cd frontend; npx tsc --noEmit; npm run build
```

---

## Cấu trúc thư mục

```text
aegischat/
├── backend/                  # Spring Boot 4.2 (REST API, STOMP, Trust, XAI, Polyglot Sync)
├── ai-service/               # FastAPI (ONNX/PyTorch, Grad-CAM, Video 2 pha, Live Retrain)
│   └── models/               # Đặt model_v1.0.onnx & model_v1.0.pth (không commit)
├── frontend/                 # React + Vite + TypeScript + TailwindCSS
├── infra/                    # Script init PostgreSQL, MongoDB, RabbitMQ, MinIO
├── scripts/dev.ps1           # Script bật/tắt/kiểm tra/reset hạ tầng Docker
├── dataset/                  # manifest.csv & scripts làm sạch/đánh giá dữ liệu
├── docs/                     # Spec L1–L3, Design System, assets ảnh README
├── docker-compose.yml        # 5 dịch vụ nền + minio-init
├── .env.example              # Mẫu biến môi trường (sao chép sang .env)
└── HUONG_DAN_SU_DUNG.md      # Hướng dẫn chạy thử & kịch bản chấm bài từ bản ZIP
```

---

## Nhóm thực hiện

Học phần **Phát triển các Hệ thống Thông minh** · Lớp `D23CQCNPM02-N` · Học viện Công nghệ Bưu chính Viễn thông (PTIT TP.HCM)

| MSSV | Họ và tên | Vai trò |
| :--- | :--- | :--- |
| `N23DCCN153` | **Phạm Đình Hải** | Trưởng nhóm · Backend Core, Google Auth, XAI, Live Retrain, Admin Portal & mô hình ảnh `v1.0.0` |
| `N23DCCN189` | **Nguyễn Lê Hoài Tâm** | Phân hệ Vision AI & kiểm thử luồng ảnh |
| `N23DCCN175` | **Đặng Nguyễn Hoàng Nam** | Phân hệ Video AI & timeline cảnh báo |

<details>
<summary>Tài liệu kỹ thuật nội bộ (Specs & Workspace)</summary>

- [Quy tắc kho mã & phân vùng sở hữu (`AGENTS.md`)](AGENTS.md)
- [Hệ thống đặc tả L1 / L2 / L3 (`docs/specs/README.md`)](docs/specs/README.md)
- [Design System (`docs/design-system/DESIGN_SYSTEM.md`)](docs/design-system/DESIGN_SYSTEM.md)
- Sổ tay thành viên: [Hải](docs/team/HAI_WORKSPACE.md) · [Tâm](docs/team/TAM_WORKSPACE.md) · [Nam](docs/team/NAM_WORKSPACE.md)

</details>
