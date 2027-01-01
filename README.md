<div align="center">

# AegisChat

**Ứng dụng nhắn tin tích hợp AI tự động lọc ảnh và video bạo lực — chạy nhẹ trên CPU và chỉ rõ vùng nghi ngờ bằng Grad-CAM.**

**Tiếng Việt** | [English](./README.en.md)

<br/>

![Java](https://img.shields.io/badge/Java-25_LTS-007396?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.2.0-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11–3.14-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-ONNX_Runtime-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-Vite_%2B_TypeScript-2563EB?style=flat-square&logo=react&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-80_JUnit_%7C_26_Pytest-16A34A?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0F172A?style=flat-square)

<br/>

<img src="docs/assets/landing.png" alt="Trang chủ AegisChat" width="100%"/>

<br/>

[Giao diện](#giao-diện) ·
[Tính năng](#tính-năng-chính) ·
[Kiến trúc](#kiến-trúc-hệ-thống) ·
[AI & Hiệu năng](#mô-hình-ai--hiệu-năng) ·
[Bắt đầu nhanh](#bắt-đầu-nhanh) ·
[Cho dev](#dành-cho-lập-trình-viên) ·
[Lộ trình](#lộ-trình-phát-triển)

</div>

---

Chờ người dùng báo cáo thì nội dung xấu đã kịp lan truyền; lọc bằng một ngưỡng cố định thì lại dễ chặn nhầm ảnh đời thường hoặc bỏ lọt người tái phạm. **AegisChat** giải quyết bài toán này theo hướng thực tế hơn:

- **Tin nhắn chữ đi thẳng, không chờ AI** — tách riêng tác vụ kiểm duyệt ảnh và video ra hàng đợi nền để khung chat luôn mượt.
- **Xử lý linh hoạt theo ngữ cảnh** — tự động phân loại 4 nhóm (`Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault`) và điều chỉnh mức xử lý theo **độ tuổi người nhận** lẫn **điểm uy tín người gửi**.
- **Nhẹ và minh bạch** — mô hình **MobileNetV3-Large** chạy bằng ONNX Runtime ngay trên CPU (`4,80 ms`/ảnh đơn) và hiển thị bản đồ nhiệt **Grad-CAM** để quản trị viên biết chính xác AI đang nhìn vào đâu.

---

## Giao diện

### Chat 3 cột và lọc ảnh theo ngữ cảnh

<img src="docs/assets/chat-3col.png" alt="Giao diện chat 3 cột và cách hiển thị ảnh theo mức độ rủi ro" width="100%"/>

Ảnh an toàn hiển thị bình thường. Ảnh nghi ngờ máu me bị chặn kèm nút **Khiếu nại**; ảnh nghi ngờ vũ khí gửi cho người lớn được làm mờ kèm nút **Xem ảnh**.

### Trang quản trị — Soi ảnh gốc cạnh vùng AI chú ý (Grad-CAM)

<img src="docs/assets/admin-gradcam.png" alt="Trang quản trị duyệt phiếu với Grad-CAM" width="100%"/>

Quản trị viên nhận hoặc hủy nhận phiếu duyệt, đối chiếu ảnh gốc với bản đồ nhiệt Grad-CAM thật (`features.16.0`) và xem chi tiết xác suất của cả 4 nhóm nhãn.

### Trang quản trị — Theo dõi mô hình AI và nạp ảnh huấn luyện mới

<img src="docs/assets/admin-ai-model.png" alt="Trang quản trị mô hình AI và kho mẫu chờ học" width="100%"/>

Theo dõi trực tiếp `Macro-F1`, `FPR`, số mẫu chờ học và kéo thả ảnh gắn nhãn thủ công (`ADMIN_UPLOAD`) để chuẩn bị cho mỗi đợt cập nhật mô hình.

---

## Tính năng chính

- **Nhắn tin & đăng nhập:** Chat `1-1` và chat nhóm đầy đủ hộp thư (`INBOX`, `REQUEST`, `ARCHIVED`, `RESTRICTED`), biệt danh, màu chủ đề, đang gõ, trạng thái online và kho phương tiện/tệp/liên kết. Hỗ trợ đăng ký email OTP 6 số (Redis, hạn 10 phút) và Google OAuth 2.0 kèm bước hỏi tuổi 3 màn hình trung lập cho tài khoản mới.
- **Bảo vệ nhiều lớp:** Tài khoản dưới 18 tuổi (`MINOR`) luôn bật chế độ nghiêm ngặt — máy chủ chủ động ẩn đường dẫn (`mediaUrl = null`) với mọi tệp chưa an toàn. Đủ 18 tuổi tự chuyển lên `ADULT` (mặc định vẫn bật lọc an toàn).
- **Điểm uy tín động (`0–100`):** Người gửi uy tín càng thấp, ngưỡng lọc càng siết chặt. Dưới `50` điểm (`MONITORED`) ảnh sẽ bị giữ lại kiểm duyệt trước; dưới `20` điểm (`MEDIA_RESTRICTED`) tạm khóa gửi ảnh và video. Khiếu nại đúng được hoàn lại 100% điểm đã trừ.
- **Duyệt phiếu gọn nhẹ & cập nhật AI trực tiếp:** Hàng chờ ưu tiên phiếu tiền kiểm (`PREMOD_HOLD`) và khiếu nại/báo cáo của người dùng. Hỗ trợ nạp mẫu mới, huấn luyện lại tầng phân loại (`Live Head-Retrain`) ngay trên CPU, kiểm định tự động trước khi thay thế và quay lui nhanh phiên bản trên MinIO.
- **Lọc video 2 bước:** Kiểm tra tệp `MP4`/`WEBM` (`≤ 50 MB`, `≤ 60 s`). Bước 1 tách khung khóa (`I-frame`), lọc bỏ khung đứng yên bằng `Grid Motion Diff 4×4` rồi suy luận theo lô; bước 2 soi kỹ các đoạn nghi ngờ ở `3–4 fps`, lưu khung bằng chứng `.webp` kèm Grad-CAM và đánh dấu lên thanh thời gian video.

---

## Kiến trúc hệ thống

<img src="docs/assets/architecture.png" alt="Sơ đồ kiến trúc đa dịch vụ bất đồng bộ của AegisChat" width="100%"/>

Tin nhắn văn bản được xử lý tức thì mà không đi qua AI. Ảnh và video được tải lên MinIO, ghi trạng thái `PENDING` vào MongoDB rồi đẩy vào hai hàng đợi RabbitMQ riêng biệt (`moderation.image.queue` và `moderation.video.queue`) để video dài không bao giờ làm chậm ảnh đơn.

| Thành phần | Công nghệ | Vai trò chính | Cổng mặc định |
| :--- | :--- | :--- | :--- |
| **Giao diện web** | React 18, TypeScript, Vite, TailwindCSS, STOMP/SockJS, Google Identity | Chat 3 cột, onboarding Google, timeline video & trang quản trị 4 tab | `5174` |
| **Backend** | Java 25 LTS, Spring Boot 4.2.0, Spring Security, JPA, MongoDB, AMQP, WebSocket | REST API, JWT & Google Auth, ngưỡng động, lọc `mediaUrl`, đồng bộ dữ liệu | `8088` |
| **Dịch vụ AI** | Python 3.11–3.14, FastAPI, MobileNetV3-Large, PyTorch, ONNX Runtime, OpenCV, FFmpeg | Suy luận CPU, Grad-CAM (`features.16.0`), lọc video 2 bước, `Live Head-Retrain` | `8090` |
| **PostgreSQL** | PostgreSQL 16 | 10 bảng nghiệp vụ ACID (tài khoản, phòng chat, phiếu duyệt, uy tín, phiên bản AI, audit log) | `15432` |
| **MongoDB** | MongoDB 8 | Lưu tin nhắn tốc độ cao kèm kết quả AI, dữ liệu video và đồng bộ lũy đẳng | `17017` |
| **Redis** | Redis 7 | Cache xác suất thô theo `SHA-256` ảnh, trạng thái online và mã OTP đã băm | `16379` |
| **MinIO** | MinIO S3 | 4 bucket lưu media gốc, bản đồ nhiệt Grad-CAM, khung bằng chứng video và mẫu học lại | `19000` / `19001` |
| **RabbitMQ** | RabbitMQ 3 | Hàng đợi kiểm duyệt & đồng bộ dữ liệu kèm DLQ (`moderation.dlq`, `db.sync.dlq`) | `25672` / `25673` |

---

## Mô hình AI & Hiệu năng

### Trọng số và bộ dữ liệu

Mô hình và dữ liệu không đẩy lên Git. Bạn có thể tải trực tiếp từ **[AegisChat — Dataset & Models (Google Drive)](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8)**:

| Tệp trên Drive | Dung lượng | Vị trí đặt tại máy | Mô tả |
| :--- | :---: | :--- | :--- |
| `models/model_v1.0.onnx` | `16,82 MB` | `ai-service/models/model_v1.0.onnx` | Trọng số suy luận CPU (1 tệp duy nhất) |
| `models/model_v1.0.pth` | `17,07 MB` | `ai-service/models/model_v1.0.pth` | Checkpoint PyTorch cho Grad-CAM & `Live Head-Retrain` |
| `aegis_dataset.zip` | `492,46 MB` | *(giải nén ngoài repo khi huấn luyện)* | Bộ dữ liệu sạch 4 lớp (`4.710` ảnh) |

### Bộ dữ liệu sạch (`4.710` ảnh)

Tổng hợp từ RLVS, Roboflow `blood_violence`, các tập vết thương/vũ khí trên Kaggle và mẫu ảnh đời thường dễ gây nhầm (250 ảnh thực phẩm màu đỏ, 140 dụng cụ bếp, 100 meme sạch, ảnh chụp màn hình và 35 súng game 3D). Sau khi loại bỏ ảnh lỗi, ảnh AI tạo, viền đen/trắng dày và 432 cặp trùng gần (`dHash ≤ 6`), dữ liệu được chia theo nhóm nguồn (`source_group`) để tránh rò rỉ giữa các tập — đạt **`0` tệp lỗi** và **`0` ảnh trùng `SHA-256`**.

| Nhóm nhãn | `train` (70%) | `val` (15%) | `golden_test` (15%) | Tổng |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | 840 | 180 | 180 | **1.200** |
| `Blood_Gore` | 812 | 174 | 174 | **1.160** |
| `Weapon_Threat` | 784 | 168 | 168 | **1.120** |
| `Fighting_Assault` | 863 | 184 | 183 | **1.230** |
| **Tổng cộng** | **3.299** | **706** | **705** | **4.710** |

### Kết quả mô hình `v1.0.0` trên tập kiểm thử độc lập (`705` ảnh)

<img src="docs/assets/golden-test-cm.png" alt="Ma trận nhầm lẫn trên 705 ảnh kiểm thử độc lập" width="100%"/>

Huấn luyện trên Google Colab Pro (`NVIDIA L4 24 GB`, chuyển giao 2 giai đoạn, `Focal Loss`, `seed = 42`, điểm cao nhất ở **Epoch 09** với `val_F1 = 0,9517`, dừng sớm ở Epoch 14).

| Lớp nhãn / Chỉ số | Precision | Recall | F1-Score | Số mẫu |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | `0,9148` | `0,8944` | `0,9045` | 180 |
| `Blood_Gore` | `0,9598` | `0,9598` | `0,9598` | 174 |
| `Weapon_Threat` | `0,9306` | `0,9583` | `0,9443` | 168 |
| `Fighting_Assault` | `0,9560` | `0,9508` | `0,9534` | 183 |
| **Accuracy** | — | — | **`0,9404` (663/705)** | **705** |
| **Macro Average** | `0,9403` | `0,9408` | **`0,9405`** | **705** |

### Tốc độ xử lý trên CPU

<img src="docs/assets/cpu-latency.png" alt="So sánh độ trễ suy luận trên CPU giữa PyTorch gốc và ONNX Runtime" width="100%"/>

Chuyển sang ONNX Runtime giúp ảnh đơn chạy nhanh hơn **5,93×** so với PyTorch gốc trên cùng CPU cá nhân (`4,80 ms` so với `28,46 ms`, `p95: 6,05 ms`, trọn vòng xử lý `13,44 ms`).

| Hạng mục đo kiểm | Kết quả | Chi tiết |
| :--- | :--- | :--- |
| **PyTorch → ONNX (`batch = 1`)** | `28,46 ms` → **`4,80 ms`** (`5,93×`) | Sai lệch xác suất tối đa `6,26e-7` |
| **PyTorch → ONNX (`batch = 8`)** | `127,11 ms` → **`71,62 ms`** (`1,77×`) | Trung bình **`8,95 ms`/khung**, sai lệch `3,49e-6` |
| **Ngưỡng động (vũ khí `S_viol = 0,6554`)** | `BLURRED` (uy tín 100/60) → **`BLOCKED`** (uy tín 35) | Ảnh dưa hấu (`0,0019`) luôn `SAFE` ở mọi mức uy tín |
| **Video 2 bước (4 chuỗi từ `golden_test`)** | Cảnh tĩnh 30s: **`30 → 1`** (`96,7%`); vũ khí 20s: **`20 → 4`** (`80,0%`) | Cảnh 2 đoạn ẩu đả bắt đủ cả hai (`56,7%`); cảnh động giữ `25/25` |
| **`Live Head-Retrain` (CPU)** | **`14,03 s`** / chu kỳ | Qua cổng kiểm định tự động trước khi áp dụng; quay lui nóng **`99,3 ms`** |

### Thử nghiệm với ảnh màu đỏ dễ gây nhầm

<img src="docs/assets/red-bias-test.jpg" alt="Thử nghiệm trên ảnh dưa hấu, mì Ý sốt cà chua và bánh kem có dao cắt" width="100%"/>

Ba ảnh thực phẩm màu đỏ và dao cắt bánh đều được mô hình phân loại đúng là **`Safe` (`> 99,7%`)**, không bị đánh nhầm thành máu me hay vũ khí.

---

## Bắt đầu nhanh

> Nếu bạn tải **bản `.zip` nộp bài** hoặc lần đầu chạy thử, xem hướng dẫn từng bước tại **[HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md)**.

**Cần cài sẵn:** Docker Desktop (đang chạy), Java 25 LTS + Maven 3.9+, Python 3.11–3.14, Node.js 22 LTS *(tùy chọn: FFmpeg/ffprobe nếu cần kiểm duyệt video `.mp4`/`.webm`)*.

### 1. Khởi động hạ tầng Docker và tạo `.env`

```powershell
git clone https://github.com/dylangk2005/AegisChat.git
cd AegisChat
git checkout dev   # Nhánh tích hợp mới nhất

.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```

Script tự sao chép `.env.example` → `.env`, chạy 5 dịch vụ nền, tạo 4 bucket MinIO kèm ảnh mẫu, khai báo hàng đợi RabbitMQ và nạp sẵn 8 tài khoản demo.

### 2. Bật chế độ AI thật (tùy chọn)

Tải `model_v1.0.onnx` và `model_v1.0.pth` từ [Google Drive](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8) bỏ vào `ai-service/models/`, rồi đổi dòng sau trong `.env`:

```env
AI_INFERENCE_MODE=onnx
```

*(Giữ mặc định `AI_INFERENCE_MODE=mock` nếu chỉ muốn thử giao diện và luồng nhắn tin mà không cần tải file model.)*

### 3. Chạy 3 dịch vụ ứng dụng (mỗi dòng 1 cửa sổ PowerShell)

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

Mở **http://localhost:5174** để dùng thử, hoặc kiểm tra AI tại **http://localhost:8090/health** (`"mode": "onnx"`, `"modelVersion": "v1.0.0"`). Khi nghỉ: `.\scripts\dev.ps1 down` (giữ dữ liệu) hoặc `.\scripts\dev.ps1 reset` (làm mới dữ liệu demo).

### Tài khoản demo

Mật khẩu chung cho cả 8 tài khoản (`infra/postgres/02-seed.sql`): **`Aegis@2026`**

| Tài khoản | Vai trò | Nhóm tuổi | Lá chắn | Uy tín / Trạng thái | Nên dùng để thử |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `superadmin` | `SUPER_ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Chỉnh ngưỡng, `ADMIN_UPLOAD`, Retrain/Rollback & audit log |
| `admin` | `ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Nhận phiếu, soi Grad-CAM & quản lý người dùng |
| `hai` | `USER` | `ADULT` | `ON` | `96` / `GOOD` | Chat thường, bật/tắt lá chắn & gửi khiếu nại |
| `tam` | `USER` | `ADULT` | `ON` | `98` / `GOOD` | Chat nhóm / góc nhìn người nhận |
| `nam` | `USER` | `ADULT` | `ON` | `94` / `GOOD` | Chat nhóm / gửi video |
| `kid_demo` | `USER` | `MINOR` | `LOCKED_STRICT` | `100` / `GOOD` | Kiểm tra chặn cứng `mediaUrl = null` (`< 18` tuổi) |
| `linh_ngo` | `USER` | `ADULT` | `ON` | `90` / `GOOD` | Tài khoản thành viên phổ thông |
| `spam_demo` | `USER` | `ADULT` | `ON` | `42` / `MONITORED` | Thử luồng giữ tin kiểm duyệt trước (`PREMOD_HOLD`) |

<details>
<summary><b>Xem các biến môi trường chính (<code>.env.example</code>)</b></summary>
<br/>

Không bao giờ commit file `.env` thật lên Git.

| Biến | Mặc định | Bắt buộc | Ý nghĩa |
| :--- | :--- | :---: | :--- |
| `POSTGRES_PORT` / `MONGO_PORT` / `REDIS_PORT` | `15432` / `17017` / `16379` | Có | Cổng riêng cho ba cơ sở dữ liệu |
| `MINIO_PORT` / `MINIO_CONSOLE_PORT` | `19000` / `19001` | Có | API và giao diện quản trị MinIO |
| `RABBITMQ_PORT` / `RABBITMQ_MGMT_PORT` | `25672` / `25673` | Có | AMQP và giao diện quản trị RabbitMQ |
| `BACKEND_PORT` / `AI_SERVICE_PORT` / `FRONTEND_PORT` | `8088` / `8090` / `5174` | Có | Cổng chạy ba tiến trình ứng dụng |
| `JWT_SECRET` | *(giá trị dev)* | Có | Khóa ký JWT (`>= 64` ký tự khi lên production) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5174` | Có | Thêm domain tunnel (vd `https://*.trycloudflare.com`) khi demo từ xa |
| `AI_INFERENCE_MODE` | `mock` | Có | Đổi thành `onnx` sau khi chép `model_v1.0.{onnx,pth}` vào `ai-service/models/` |
| `AI_INTERNAL_API_KEY` | *(giá trị dev)* | Có | Khóa xác thực nội bộ cho `/internal/v1/*` |
| `SMTP_USERNAME` / `SMTP_PASSWORD` / `SMTP_FROM` | *(trống)* | Tùy chọn | Gmail App Password 16 ký tự để gửi OTP email thật |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | *(trống)* | Tùy chọn | Cùng một OAuth 2.0 Web Client ID; nhớ thêm origin trên Google Cloud Console |

</details>

---

## Dành cho lập trình viên

### Cấu trúc thư mục

```text
aegischat/
├── backend/                  # Spring Boot 4.2 (Auth, Chat, STOMP, Trust, XAI, Polyglot Sync)
├── ai-service/               # FastAPI (ONNX/PyTorch, Grad-CAM, Video 2 bước, Live Retrain)
│   └── models/               # Đặt model_v1.0.onnx & model_v1.0.pth (bỏ qua trên Git)
├── frontend/                 # React + Vite + TypeScript + TailwindCSS
├── infra/                    # Script khởi tạo PostgreSQL, MongoDB, RabbitMQ, MinIO
├── scripts/dev.ps1           # Script quản lý Docker trên Windows (up/down/status/reset)
├── dataset/                  # manifest.csv & script làm sạch/kiểm định dữ liệu
├── docs/                     # Đặc tả L1–L3, Design System, sổ tay nhóm & ảnh README
├── docker-compose.yml        # 5 dịch vụ nền + minio-init
├── .env.example              # Mẫu biến môi trường (sao chép sang .env)
├── HUONG_DAN_SU_DUNG.md      # Hướng dẫn chạy thử & kịch bản chấm bài từ bản .zip
├── README.md                 # Tài liệu tiếng Việt (mặc định)
├── README.en.md              # Tài liệu tiếng Anh
└── LICENSE                   # Giấy phép MIT
```

### Kiểm thử & build

```powershell
# Backend — 80/80 JUnit 5 + Mockito pass
cd backend; mvn test

# AI Service — 26/26 Pytest pass
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend — kiểm tra TypeScript & build (2.130 modules, 0 lỗi)
cd frontend; npx tsc --noEmit; npm run build
```

### Bảo mật & quyền riêng tư

- **Chạy AI hoàn toàn nội bộ:** Ảnh và video không bao giờ gửi sang API kiểm duyệt bên thứ ba.
- **Bảo vệ vị thành niên:** Tài khoản `MINOR` không thể tắt lá chắn (`403`), không sửa được ngày sinh và không bao giờ nhận URL tới media chưa `SAFE`. Tài khoản Google mới luôn đi qua bước hỏi tuổi trung lập.
- **Kiểm soát ảnh tải lên & SSRF:** Ảnh đại diện nhập từ Google chỉ nhận domain `https://*.googleusercontent.com`, tối đa `5 MB`, kiểm tra magic bytes và phải qua AI xác nhận `SAFE`.
- **An toàn khi học lại mô hình:** Chỉ `ADMIN` / `SUPER_ADMIN` được duyệt hoặc nạp mẫu; mỗi mô hình mới đều phải qua cổng kiểm định trước khi thay thế, có lưu audit log và quay lui nhanh.

<details>
<summary><b>Tổng quan API, hàng đợi RabbitMQ &amp; kênh WebSocket</b></summary>
<br/>

Hợp đồng chi tiết xem tại [`docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md`](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md).

- **Auth:** `/api/v1/auth/register`, `login`, `refresh`, `verify-email`, `forgot-password`, `reset-password`, `google/config`, `google`
- **Friends & Rooms:** `/api/v1/users/search`, `/api/v1/friends/**`, `/api/v1/rooms`, `/rooms/search`, `/rooms/{id}/reopen`, `/rooms/{id}/messages`, `/rooms/{id}/shared`
- **Media & Appeals:** `POST /api/v1/messages/media` (`202 Accepted`), `GET .../stream`, `POST /api/v1/messages/{msgId}/appeal`
- **Profile & Shield:** `GET/PATCH /api/v1/users/me`, `.../avatar`, `.../shield` (`403` với `MINOR`), `.../trust-history`
- **Admin & Super Admin:** `/api/v1/admin/tickets/**` (`claim`, `unclaim`, `resolve`), `/api/v1/admin/users/**`, `/api/v1/super-admin/ai/{config,models,samples,retrain,rollback}`, `/audit-logs`
- **Internal AI (`X-Internal-Api-Key`):** `GET /health`, `POST /internal/v1/moderate/image`, `/internal/v1/retrain`, `/internal/v1/reload`
- **RabbitMQ Queues:** `moderation.image.queue`, `moderation.video.queue`, `moderation.result.queue`, `db.sync.queue`, cùng `moderation.dlq` và `db.sync.dlq`
- **STOMP:** `/app/chat.sendText`, `/app/chat.typing`, `/topic/room.{roomId}`, `/user/queue/room-events` (lọc URL riêng từng người nhận), `/user/queue/moderation-alerts`, `/user/queue/friend-events`, `/topic/admin.tickets`

</details>

---

## Lộ trình phát triển

- [ ] Bổ sung thêm mẫu ảnh đời thường khó qua học chủ động để tiếp tục nâng độ chính xác lớp `Safe` (`FPR < 5%`).
- [ ] Mở rộng thử nghiệm lọc video 2 bước trên nhiều clip `.mp4` thực tế qua FFmpeg.
- [ ] Tích hợp thêm `TextPlugin` (ngôn từ thù ghét tiếng Việt) và `AudioPlugin` (âm thanh bạo lực).
- [ ] Lượng tử hóa `INT8` trên ONNX Runtime (mục tiêu `< 5 MB`) để tăng tốc xử lý lô video `batch = 8`.
- [ ] Bổ sung HTTPS, CI/CD và giám sát trôi dữ liệu (Concept Drift) bằng Prometheus/Grafana.

---

## Nhóm thực hiện & Giấy phép

**Học phần:** Phát triển các Hệ thống Thông minh · Lớp `D23CQCNPM02-N` · Học viện Công nghệ Bưu chính Viễn thông (PTIT TP.HCM)

| MSSV | Họ và tên | Phụ trách chính |
| :--- | :--- | :--- |
| `N23DCCN153` | **Phạm Đình Hải** | Trưởng nhóm · Backend Core, Google Auth, XAI, Live Retrain, Admin Portal & mô hình ảnh `v1.0.0` |
| `N23DCCN189` | **Nguyễn Lê Hoài Tâm** | Phân hệ Vision AI & luồng xử lý ảnh |
| `N23DCCN175` | **Đặng Nguyễn Hoàng Nam** | Phân hệ Video AI & timeline cảnh báo |

Dữ liệu huấn luyện được tổng hợp từ các nguồn mở học thuật: RLVS, Roboflow `blood_violence`, các tập ảnh vết thương/vũ khí/thực phẩm/dụng cụ bếp trên Kaggle và ảnh đời thường sạch.

<details>
<summary><b>Tài liệu kỹ thuật nội bộ (Specs &amp; Workspace)</b></summary>
<br/>

- [Quy tắc kho mã & phân vùng sở hữu (`AGENTS.md`)](AGENTS.md)
- [Chỉ mục đặc tả L1 / L2 / L3 (`docs/specs/README.md`)](docs/specs/README.md)
- [Thiết kế CSDL đa mô hình (`L1-02`)](docs/specs/L1-system/02-database-polyglot.md)
- [Hợp đồng REST API, RabbitMQ & STOMP (`L1-03`)](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md)
- [Design System (`docs/design-system/DESIGN_SYSTEM.md`)](docs/design-system/DESIGN_SYSTEM.md)
- Sổ tay thành viên: [Hải](docs/team/HAI_WORKSPACE.md) · [Tâm](docs/team/TAM_WORKSPACE.md) · [Nam](docs/team/NAM_WORKSPACE.md)

</details>

Phát hành theo **[Giấy phép MIT](./LICENSE)**. Các tập dữ liệu gốc giữ nguyên giấy phép từ nguồn cung cấp và chỉ dùng cho mục đích học tập, nghiên cứu.
