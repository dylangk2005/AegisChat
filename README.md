<div align="center">

# AegisChat

**Ứng dụng nhắn tin thời gian thực tích hợp kiểm duyệt ảnh và video thông minh trên nền CPU**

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

[Giới thiệu](#giới-thiệu) ·
[Giao diện](#giao-diện-hệ-thống) ·
[Tính năng](#tính-năng-nổi-bật) ·
[Kiến trúc](#kiến-trúc-hệ-thống) ·
[Mô hình AI](#mô-hình-ai-và-kết-quả-đánh-giá) ·
[Cài đặt](#cài-đặt-và-khởi-chạy) ·
[Tài liệu kỹ thuật](#tài-liệu-kỹ-thuật) ·
[Lộ trình](#lộ-trình-phát-triển)

</div>

---

## Giới thiệu

Trong các ứng dụng nhắn tin thời gian thực, hình ảnh và video chứa nội dung bạo lực rất khó kiểm soát kịp thời nếu chỉ phụ thuộc vào báo cáo thủ công hoặc một ngưỡng lọc cố định. Ngưỡng quá chặt dễ chặn nhầm ảnh đời thường như món ăn, trò chơi hay tin tức, còn ngưỡng quá lỏng lại dễ bỏ lọt những tài khoản cố tình tái phạm nhiều lần.

**AegisChat** là nền tảng nhắn tin thời gian thực tích hợp hệ thống kiểm duyệt media theo bốn nhóm nhãn (*An toàn, Máu me, Vũ khí đe dọa, Ẩu đả*). Hệ thống tách hoàn toàn tác vụ suy luận AI khỏi luồng tin nhắn văn bản thông qua hàng đợi bất đồng bộ, đồng thời kết hợp mô hình **MobileNetV3-Large** tối ưu trên CPU (ONNX Runtime), ngưỡng xử lý động theo **Điểm Uy Tín**, cơ chế chặn tệp từ máy chủ cho tài khoản vị thành niên và bản đồ nhiệt **Grad-CAM** giúp kiểm duyệt viên đối chiếu trực quan trước khi ra quyết định.

---

## Giao diện hệ thống

### Không gian trò chuyện và hiển thị kiểm duyệt theo ngữ cảnh

<img src="docs/assets/chat-3col.png" alt="Không gian trò chuyện ba cột và hiển thị kiểm duyệt theo ngữ cảnh" width="100%"/>

Trong cửa sổ trò chuyện ba cột, các hình ảnh an toàn luôn hiển thị trực tiếp để giữ mạch hội thoại tự nhiên. Ngược lại, ảnh nghi ngờ máu me được chặn ngay kèm nút **Khiếu nại**, còn ảnh nghi ngờ vũ khí gửi đến tài khoản người lớn sẽ được làm mờ và cho phép chủ động nhấn **Xem ảnh**.

### Hậu kiểm trực quan với bản đồ nhiệt Grad-CAM

<img src="docs/assets/admin-gradcam.png" alt="Cổng quản trị hậu kiểm với bản đồ nhiệt Grad-CAM" width="100%"/>

Cổng quản trị cho phép kiểm duyệt viên nhận hoặc hủy nhận từng phiếu duyệt để tránh xử lý trùng lặp. Tại mỗi phiếu, hệ thống đặt ảnh gốc song song với bản đồ nhiệt Grad-CAM thật (`features.16.0`) cùng biểu đồ xác suất bốn lớp, giúp người duyệt hiểu rõ cơ sở dự đoán của mô hình trước khi đưa ra kết luận.

### Quản trị mô hình AI và kho mẫu học chủ động

<img src="docs/assets/admin-ai-model.png" alt="Giao diện quản trị mô hình AI và kho mẫu học chủ động" width="100%"/>

Phân hệ quản trị mô hình tổng hợp các chỉ số vận hành quan trọng như `Macro-F1`, `FPR` và số lượng mẫu đang chờ học lại. Quản trị viên cấp cao cũng có thể tải lên các ảnh mẫu đã gắn nhãn thủ công (`ADMIN_UPLOAD`) để chuẩn bị dữ liệu cho những đợt cập nhật mô hình tiếp theo.

---

## Tính năng nổi bật

### Nhắn tin thời gian thực và xác thực tài khoản

AegisChat hỗ trợ trò chuyện cá nhân (`1-1`) và trò chuyện nhóm với đầy đủ thư mục hộp thư (`INBOX`, `REQUEST`, `ARCHIVED`, `RESTRICTED`), biệt danh, màu chủ đề, chỉ báo đang gõ, trạng thái trực tuyến và kho chia sẻ phương tiện, tệp tin, liên kết. Về mặt xác thực, người dùng có thể đăng ký bằng email kèm mã OTP 6 chữ số (lưu băm trên Redis trong 10 phút) hoặc đăng nhập nhanh bằng Google OAuth 2.0 với luồng xác nhận tuổi ba bước trung lập dành cho tài khoản mới.

### Bảo vệ vị thành niên và Điểm Uy Tín động

Hệ thống áp dụng chính sách bảo vệ riêng biệt cho hai nhóm tuổi `MINOR` và `ADULT`. Tài khoản dưới 18 tuổi luôn bị khóa ở chế độ nghiêm ngặt và máy chủ chủ động ẩn đường dẫn (`mediaUrl = null`) đối với mọi tệp chưa được xác nhận an toàn, sau đó tự động nâng lên `ADULT` khi người dùng đủ tuổi nhưng vẫn duy trì lớp lọc mặc định. Song song đó, **Điểm Uy Tín động** (`0–100`) tự động siết chặt ngưỡng kiểm duyệt khi uy tín người gửi suy giảm, chuyển sang tiền kiểm (`PREMOD_HOLD`) khi dưới `50` điểm, tạm khóa gửi media (`MEDIA_RESTRICTED`) khi dưới `20` điểm và hoàn lại 100% điểm đã trừ nếu khiếu nại báo nhầm được duyệt an toàn.

### Hậu kiểm Grad-CAM và học chủ động

Để giữ hàng chờ duyệt luôn gọn gàng, hệ thống ưu tiên tạo phiếu đối với các tệp thuộc diện tiền kiểm (`PREMOD_HOLD`) cùng những phiếu khiếu nại hoặc báo cáo do người dùng chủ động gửi lên. Sau khi đối chiếu qua bản đồ nhiệt Grad-CAM, quản trị viên có thể bổ sung mẫu dữ liệu đã gắn nhãn để chạy quy trình tái huấn luyện tầng phân loại (`Live Head-Retrain`) trực tiếp trên CPU. Mọi phiên bản mô hình mới đều phải vượt qua cổng kiểm định tự động trước khi thay thế phiên bản đang hoạt động, đồng thời hỗ trợ quay lui nóng thông qua cặp trọng số lưu trên MinIO.

### Kiểm duyệt video hai pha

Với các tệp video `MP4` hoặc `WEBM` (dung lượng tối đa `50 MB` và thời lượng tối đa `60 s`), hệ thống triển khai quy trình phân tích hai pha nhằm tiết kiệm tài nguyên tính toán. Ở pha thứ nhất, mô hình tách khung khóa (`I-frame`), loại bỏ các cảnh đứng yên bằng `Grid Motion Diff 4×4` và suy luận theo lô bằng ONNX Runtime. Ở pha thứ hai, các phân đoạn nghi ngờ được soi kỹ hơn ở tốc độ `3–4 fps`, lưu lại khung bằng chứng `.webp` kèm bản đồ nhiệt Grad-CAM và đánh dấu trực tiếp trên thanh thời gian của video.

---

## Kiến trúc hệ thống

<img src="docs/assets/architecture.png" alt="Sơ đồ kiến trúc đa dịch vụ bất đồng bộ của AegisChat" width="100%"/>

Luồng tin nhắn văn bản được định tuyến trực tiếp qua backend và WebSocket để đảm bảo tốc độ phản hồi tức thì mà không đi qua tầng AI. Trong khi đó, hình ảnh và video được tải lên MinIO, khởi tạo bản ghi `PENDING` trong MongoDB rồi đẩy vào hai hàng đợi RabbitMQ riêng biệt (`moderation.image.queue` và `moderation.video.queue`), giúp các video dài không làm gián đoạn việc xử lý những hình ảnh đơn lẻ.

| Thành phần | Công nghệ chính | Vai trò trong hệ thống | Cổng mặc định |
| :--- | :--- | :--- | :--- |
| **Giao diện web** | React 18, TypeScript, Vite, TailwindCSS, STOMP/SockJS, Google Identity | Cửa sổ chat ba cột, luồng xác nhận tuổi Google, timeline video và cổng quản trị bốn tab | `5174` |
| **Dịch vụ Backend** | Java 25 LTS, Spring Boot 4.2.0, Spring Security, JPA, MongoDB, AMQP, WebSocket | REST API, JWT và Google Auth, ngưỡng xử lý động, lọc `mediaUrl` và đồng bộ dữ liệu | `8088` |
| **Dịch vụ AI** | Python 3.11–3.14, FastAPI, MobileNetV3-Large, PyTorch, ONNX Runtime, OpenCV, FFmpeg | Suy luận trên CPU, Grad-CAM (`features.16.0`), kiểm duyệt video hai pha và `Live Head-Retrain` | `8090` |
| **PostgreSQL** | PostgreSQL 16 | Lưu trữ 10 bảng nghiệp vụ ACID gồm tài khoản, phòng chat, phiếu duyệt, uy tín, phiên bản AI và nhật ký kiểm toán | `15432` |
| **MongoDB** | MongoDB 8 | Lưu trữ tin nhắn thông lượng cao kèm siêu dữ liệu AI, phân tích video và đồng bộ lũy đẳng | `17017` |
| **Redis** | Redis 7 | Bộ nhớ đệm xác suất thô theo `SHA-256` ảnh, trạng thái trực tuyến và mã OTP đã băm | `16379` |
| **MinIO** | MinIO S3 | Bốn bucket lưu trữ media gốc, bản đồ nhiệt Grad-CAM, khung bằng chứng video và mẫu học lại | `19000` / `19001` |
| **RabbitMQ** | RabbitMQ 3 | Điều phối hàng đợi kiểm duyệt và đồng bộ dữ liệu kèm hàng đợi lỗi (`moderation.dlq`, `db.sync.dlq`) | `25672` / `25673` |

---

## Mô hình AI và Kết quả đánh giá

### Trọng số mô hình và bộ dữ liệu

Để giữ kho mã nguồn gọn nhẹ, trọng số mô hình và bộ dữ liệu không được lưu trữ trên Git. Người dùng có thể tải trực tiếp tại **[AegisChat: Dataset & Models (Google Drive)](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8)**:

| Tệp trên Google Drive | Dung lượng | Vị trí đặt tại máy cục bộ | Mục đích sử dụng |
| :--- | :---: | :--- | :--- |
| `models/model_v1.0.onnx` | `16,82 MB` | `ai-service/models/model_v1.0.onnx` | Trọng số suy luận trên CPU (đóng gói trong một tệp duy nhất) |
| `models/model_v1.0.pth` | `17,07 MB` | `ai-service/models/model_v1.0.pth` | Checkpoint PyTorch phục vụ Grad-CAM và `Live Head-Retrain` |
| `aegis_dataset.zip` | `492,46 MB` | *(giải nén ngoài thư mục dự án khi huấn luyện)* | Bộ dữ liệu sạch gồm bốn lớp (`4.710` ảnh) |

### Bộ dữ liệu huấn luyện (4.710 ảnh)

Bộ dữ liệu được tổng hợp từ RLVS, Roboflow `blood_violence`, các tập ảnh vết thương và vũ khí trên Kaggle cùng nhóm ảnh đời thường dễ gây nhầm lẫn như 250 ảnh thực phẩm màu đỏ, 140 dụng cụ nhà bếp, 100 meme sạch, ảnh chụp màn hình và 35 ảnh súng game 3D. Sau khi loại bỏ tệp hỏng, ảnh sinh bởi AI, viền đen trắng dày và 432 cặp trùng lặp gần (`dHash ≤ 6`), toàn bộ ảnh được phân chia theo nhóm nguồn (`source_group`) nhằm ngăn chặn rò rỉ dữ liệu giữa các tập, đạt **`0` tệp lỗi** và **`0` ảnh trùng `SHA-256`**.

| Nhóm nhãn | `train` (70%) | `val` (15%) | `golden_test` (15%) | Tổng cộng |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | 840 | 180 | 180 | **1.200** |
| `Blood_Gore` | 812 | 174 | 174 | **1.160** |
| `Weapon_Threat` | 784 | 168 | 168 | **1.120** |
| `Fighting_Assault` | 863 | 184 | 183 | **1.230** |
| **Tổng cộng** | **3.299** | **706** | **705** | **4.710** |

### Đánh giá trên tập kiểm thử độc lập (705 ảnh)

<img src="docs/assets/golden-test-cm.png" alt="Ma trận nhầm lẫn trên 705 ảnh kiểm thử độc lập" width="100%"/>

Mô hình `v1.0.0` được huấn luyện trên Google Colab Pro (`NVIDIA L4 24 GB`) theo phương pháp học chuyển giao hai giai đoạn với hàm mất mát `Focal Loss` và `seed = 42`. Điểm kiểm tra tốt nhất đạt tại **Epoch 09** với `val_F1 = 0,9517` trước khi dừng sớm ở Epoch 14.

| Lớp nhãn / Chỉ số | Precision | Recall | F1-Score | Số mẫu |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | `0,9148` | `0,8944` | `0,9045` | 180 |
| `Blood_Gore` | `0,9598` | `0,9598` | `0,9598` | 174 |
| `Weapon_Threat` | `0,9306` | `0,9583` | `0,9443` | 168 |
| `Fighting_Assault` | `0,9560` | `0,9508` | `0,9534` | 183 |
| **Accuracy** | - | - | **`0,9404` (663/705)** | **705** |
| **Macro Average** | `0,9403` | `0,9408` | **`0,9405`** | **705** |

### Hiệu năng suy luận trên CPU

<img src="docs/assets/cpu-latency.png" alt="Biểu đồ so sánh độ trễ suy luận trên CPU giữa PyTorch gốc và ONNX Runtime" width="100%"/>

Việc chuyển đổi mô hình sang ONNX Runtime giúp rút ngắn đáng kể thời gian suy luận trên cùng CPU máy tính cá nhân. Với ảnh đơn, tốc độ đạt **`4,80 ms`** (nhanh hơn **5,93×** so với `28,46 ms` của PyTorch gốc), phân vị `p95` ở mức `6,05 ms` và độ trễ trọn vòng dịch vụ là `13,44 ms`.

| Hạng mục đo kiểm | Kết quả | Chi tiết |
| :--- | :--- | :--- |
| **PyTorch sang ONNX (`batch = 1`)** | `28,46 ms` giảm còn **`4,80 ms`** (`5,93×`) | Sai lệch xác suất tối đa `6,26e-7` |
| **PyTorch sang ONNX (`batch = 8`)** | `127,11 ms` giảm còn **`71,62 ms`** (`1,77×`) | Trung bình **`8,95 ms`/khung**, sai lệch `3,49e-6` |
| **Ngưỡng động (vũ khí `S_viol = 0,6554`)** | `BLURRED` (uy tín 100/60) chuyển sang **`BLOCKED`** (uy tín 35) | Ảnh dưa hấu (`0,0019`) luôn giữ trạng thái `SAFE` ở mọi mức uy tín |
| **Video hai pha (4 chuỗi từ `golden_test`)** | Cảnh tĩnh 30s giảm **`30 → 1`** (`96,7%`), vũ khí 20s giảm **`20 → 4`** (`80,0%`) | Cảnh hai đoạn ẩu đả bắt đủ cả hai (`56,7%`), cảnh động giữ `25/25` |
| **`Live Head-Retrain` (CPU)** | **`14,03 s`** cho mỗi chu kỳ | Tự động qua cổng kiểm định trước khi áp dụng, quay lui nóng trong **`99,3 ms`** |

### Khả năng phân biệt với ảnh thực phẩm màu đỏ

<img src="docs/assets/red-bias-test.jpg" alt="Kết quả phân loại trên ba ảnh thực phẩm màu đỏ và dao cắt bánh" width="100%"/>

Để kiểm tra xem mô hình có bị phụ thuộc máy móc vào sắc đỏ hay hình dáng vật dụng thường ngày hay không, hệ thống được thử nghiệm với các ảnh dưa hấu, mì Ý sốt cà chua và bánh kem có dao cắt. Cả ba trường hợp đều được phân loại chính xác là **`Safe`** với độ tin cậy vượt **`99,7%`**.

---

## Cài đặt và Khởi chạy

Nếu bạn đang sử dụng **bản `.zip` nộp bài** hoặc cài đặt lần đầu, vui lòng tham khảo hướng dẫn chi tiết từng bước tại **[HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md)**.

**Yêu cầu môi trường:** Docker Desktop đang ở trạng thái chạy, Java 25 LTS kèm Maven 3.9+, Python 3.11–3.14 và Node.js 22 LTS. Ngoài ra, có thể cài thêm FFmpeg và `ffprobe` nếu cần chạy chức năng kiểm duyệt video `MP4` hoặc `WEBM`.

### 1. Khởi động hạ tầng Docker và tạo tệp `.env`

```powershell
git clone https://github.com/dylangk2005/AegisChat.git
cd AegisChat
git checkout dev   # Nhánh tích hợp mới nhất

.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```

Lệnh trên sẽ tự động sao chép `.env.example` sang `.env`, khởi chạy năm dịch vụ nền, khởi tạo bốn bucket MinIO kèm dữ liệu mẫu, khai báo hàng đợi RabbitMQ và nạp sẵn 8 tài khoản demo vào PostgreSQL.

### 2. Kích hoạt suy luận AI thật (tùy chọn)

Tải hai tệp `model_v1.0.onnx` và `model_v1.0.pth` từ [Google Drive](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8), đặt vào thư mục `ai-service/models/` rồi cập nhật cấu hình sau trong tệp `.env`:

```env
AI_INFERENCE_MODE=onnx
```

Nếu chỉ muốn kiểm thử giao diện và luồng nhắn tin mà chưa cần tải trọng số mô hình, bạn có thể giữ nguyên giá trị mặc định `AI_INFERENCE_MODE=mock`.

### 3. Khởi chạy ba dịch vụ ứng dụng

Mở ba cửa sổ PowerShell riêng biệt và thực thi lần lượt các lệnh sau:

```powershell
# Cửa sổ 1: Backend (http://localhost:8088)
cd backend
mvn spring-boot:run

# Cửa sổ 2: AI Service (http://localhost:8090)
cd ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090

# Cửa sổ 3: Frontend (http://localhost:5174)
cd frontend
npm install
npm run dev
```

Sau khi các dịch vụ khởi động hoàn tất, bạn truy cập ứng dụng tại **http://localhost:5174** và kiểm tra trạng thái dịch vụ AI tại **http://localhost:8090/health** (trường `"mode": "onnx"` và `"modelVersion": "v1.0.0"`). Khi kết thúc phiên làm việc, dùng `.\scripts\dev.ps1 down` để dừng Docker nhưng vẫn giữ nguyên dữ liệu, hoặc dùng `.\scripts\dev.ps1 reset` để khôi phục dữ liệu mẫu ban đầu.

### Tài khoản demo

Toàn bộ 8 tài khoản được nạp sẵn từ `infra/postgres/02-seed.sql` đều sử dụng chung mật khẩu **`Aegis@2026`**:

| Tài khoản | Vai trò | Nhóm tuổi | Lá chắn | Uy tín / Trạng thái | Kịch bản sử dụng gợi ý |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `superadmin` | `SUPER_ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Cấu hình ngưỡng, `ADMIN_UPLOAD`, Retrain/Rollback và xem nhật ký kiểm toán |
| `admin` | `ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Nhận phiếu duyệt, đối chiếu Grad-CAM và quản lý người dùng |
| `hai` | `USER` | `ADULT` | `ON` | `96` / `GOOD` | Trò chuyện thông thường, bật/tắt lá chắn và gửi khiếu nại |
| `tam` | `USER` | `ADULT` | `ON` | `98` / `GOOD` | Trò chuyện nhóm và kiểm tra góc nhìn người nhận |
| `nam` | `USER` | `ADULT` | `ON` | `94` / `GOOD` | Trò chuyện nhóm và kiểm thử tải lên video |
| `kid_demo` | `USER` | `MINOR` | `LOCKED_STRICT` | `100` / `GOOD` | Kiểm chứng cơ chế ẩn `mediaUrl = null` đối với người dùng dưới 18 tuổi |
| `linh_ngo` | `USER` | `ADULT` | `ON` | `90` / `GOOD` | Tài khoản thành viên phổ thông |
| `spam_demo` | `USER` | `ADULT` | `ON` | `42` / `MONITORED` | Kiểm thử cơ chế tiền kiểm (`PREMOD_HOLD`) khi uy tín thấp |

<details>
<summary><b>Danh sách biến môi trường chính (<code>.env.example</code>)</b></summary>
<br/>

Không đưa tệp `.env` chứa thông tin thật lên kho mã nguồn Git.

| Biến | Giá trị mặc định | Bắt buộc | Mô tả |
| :--- | :--- | :---: | :--- |
| `POSTGRES_PORT` / `MONGO_PORT` / `REDIS_PORT` | `15432` / `17017` / `16379` | Có | Cổng kết nối riêng biệt cho ba cơ sở dữ liệu |
| `MINIO_PORT` / `MINIO_CONSOLE_PORT` | `19000` / `19001` | Có | Cổng API và giao diện quản trị MinIO |
| `RABBITMQ_PORT` / `RABBITMQ_MGMT_PORT` | `25672` / `25673` | Có | Cổng AMQP và giao diện quản trị RabbitMQ |
| `BACKEND_PORT` / `AI_SERVICE_PORT` / `FRONTEND_PORT` | `8088` / `8090` / `5174` | Có | Cổng chạy ba tiến trình ứng dụng |
| `JWT_SECRET` | *(giá trị dev)* | Có | Khóa ký JWT (tối thiểu `64` ký tự khi triển khai thực tế) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5174` | Có | Bổ sung tên miền tunnel (ví dụ `https://*.trycloudflare.com`) khi trình diễn từ xa |
| `AI_INFERENCE_MODE` | `mock` | Có | Chuyển sang `onnx` sau khi đặt `model_v1.0.{onnx,pth}` vào `ai-service/models/` |
| `AI_INTERNAL_API_KEY` | *(giá trị dev)* | Có | Khóa xác thực nội bộ cho các endpoint `/internal/v1/*` |
| `SMTP_USERNAME` / `SMTP_PASSWORD` / `SMTP_FROM` | *(trống)* | Tùy chọn | Mật khẩu ứng dụng Gmail 16 ký tự phục vụ gửi email OTP thật |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | *(trống)* | Tùy chọn | Dùng chung một OAuth 2.0 Web Client ID và khai báo origin trên Google Cloud Console |

</details>

---

## Tài liệu kỹ thuật

### Cấu trúc dự án

```text
aegischat/
├── backend/                  # Spring Boot 4.2 (Auth, Chat, STOMP, Trust, XAI, Polyglot Sync)
├── ai-service/               # FastAPI (ONNX/PyTorch, Grad-CAM, Video 2 pha, Live Retrain)
│   └── models/               # Đặt model_v1.0.onnx và model_v1.0.pth (bỏ qua trên Git)
├── frontend/                 # React, Vite, TypeScript và TailwindCSS
├── infra/                    # Script khởi tạo PostgreSQL, MongoDB, RabbitMQ, MinIO
├── scripts/dev.ps1           # Script quản lý Docker trên Windows (up/down/status/reset)
├── dataset/                  # manifest.csv và script làm sạch/kiểm định dữ liệu
├── docs/                     # Đặc tả L1–L3, Design System, sổ tay nhóm và ảnh README
├── docker-compose.yml        # Năm dịch vụ nền cùng minio-init
├── .env.example              # Mẫu biến môi trường (sao chép sang .env)
├── HUONG_DAN_SU_DUNG.md      # Hướng dẫn chạy thử và kịch bản chấm bài từ bản .zip
├── README.md                 # Tài liệu tiếng Việt (mặc định)
├── README.en.md              # Tài liệu tiếng Anh
└── LICENSE                   # Giấy phép MIT
```

### Kiểm thử và đóng gói

```powershell
# Backend: 80/80 ca kiểm thử JUnit 5 + Mockito vượt qua
cd backend; mvn test

# AI Service: 26/26 ca kiểm thử Pytest vượt qua
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend: kiểm tra kiểu TypeScript và build (2.130 modules, 0 lỗi)
cd frontend; npx tsc --noEmit; npm run build
```

### Bảo mật và quyền riêng tư

- **Xử lý AI hoàn toàn nội bộ:** Toàn bộ hình ảnh và video được phân tích ngay trên hạ tầng cục bộ, không gửi sang bất kỳ dịch vụ kiểm duyệt bên thứ ba nào.
- **Bảo vệ tài khoản vị thành niên:** Tài khoản `MINOR` không thể tắt lá chắn bảo vệ (`403`), không thể tự sửa ngày sinh và không bao giờ nhận đường dẫn tới các tệp chưa được xác nhận `SAFE`. Người dùng đăng nhập Google lần đầu luôn đi qua bước xác nhận tuổi trung lập.
- **Kiểm soát tệp tải lên và chống SSRF:** Chức năng nhập ảnh đại diện từ Google chỉ chấp nhận tên miền `https://*.googleusercontent.com`, giới hạn dung lượng tối đa `5 MB`, kiểm tra magic bytes và bắt buộc vượt qua bước quét an toàn của AI.
- **An toàn trong quá trình học chủ động:** Chỉ `ADMIN` và `SUPER_ADMIN` mới có quyền duyệt hoặc tải lên mẫu huấn luyện. Mỗi mô hình cập nhật đều phải vượt qua cổng kiểm định tự động trước khi triển khai, có lưu vết nhật ký kiểm toán và hỗ trợ quay lui nhanh.

<details>
<summary><b>Tổng quan API, hàng đợi RabbitMQ và kênh WebSocket</b></summary>
<br/>

Tài liệu hợp đồng kỹ thuật chi tiết được lưu tại [`docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md`](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md).

- **Auth:** `/api/v1/auth/register`, `login`, `refresh`, `verify-email`, `forgot-password`, `reset-password`, `google/config`, `google`
- **Friends và Rooms:** `/api/v1/users/search`, `/api/v1/friends/**`, `/api/v1/rooms`, `/rooms/search`, `/rooms/{id}/reopen`, `/rooms/{id}/messages`, `/rooms/{id}/shared`
- **Media và Appeals:** `POST /api/v1/messages/media` (`202 Accepted`), `GET .../stream`, `POST /api/v1/messages/{msgId}/appeal`
- **Profile và Shield:** `GET/PATCH /api/v1/users/me`, `.../avatar`, `.../shield` (`403` với `MINOR`), `.../trust-history`
- **Admin và Super Admin:** `/api/v1/admin/tickets/**` (`claim`, `unclaim`, `resolve`), `/api/v1/admin/users/**`, `/api/v1/super-admin/ai/{config,models,samples,retrain,rollback}`, `/audit-logs`
- **Internal AI (`X-Internal-Api-Key`):** `GET /health`, `POST /internal/v1/moderate/image`, `/internal/v1/retrain`, `/internal/v1/reload`
- **Hàng đợi RabbitMQ:** `moderation.image.queue`, `moderation.video.queue`, `moderation.result.queue`, `db.sync.queue`, cùng hai hàng đợi lỗi `moderation.dlq` và `db.sync.dlq`
- **Kênh STOMP:** `/app/chat.sendText`, `/app/chat.typing`, `/topic/room.{roomId}`, `/user/queue/room-events` (lọc URL riêng theo từng người nhận), `/user/queue/moderation-alerts`, `/user/queue/friend-events`, `/topic/admin.tickets`

</details>

---

## Lộ trình phát triển

- [ ] Mở rộng kho mẫu ảnh đời thường khó thông qua học chủ động để tiếp tục nâng độ chính xác lớp `Safe` (mục tiêu `FPR < 5%`).
- [ ] Mở rộng thử nghiệm quy trình kiểm duyệt video hai pha trên nhiều đoạn phim `.mp4` thực tế qua FFmpeg.
- [ ] Tích hợp thêm `TextPlugin` (nhận diện ngôn từ thù ghét tiếng Việt) và `AudioPlugin` (phát hiện âm thanh bạo lực).
- [ ] Lượng tử hóa `INT8` trên ONNX Runtime (mục tiêu `< 5 MB`) nhằm tăng tốc xử lý lô video `batch = 8`.
- [ ] Bổ sung triển khai HTTPS, quy trình CI/CD và giám sát trôi dữ liệu (Concept Drift) bằng Prometheus và Grafana.

---

## Nhóm thực hiện và Giấy phép

**Học phần:** Phát triển các Hệ thống Thông minh · Lớp `D23CQCNPM02-N` · Học viện Công nghệ Bưu chính Viễn thông (PTIT TP.HCM)

| MSSV | Họ và tên | Phụ trách chính |
| :--- | :--- | :--- |
| `N23DCCN153` | **Phạm Đình Hải** | Trưởng nhóm · Backend Core, Google Auth, XAI, Live Retrain, Admin Portal và mô hình ảnh `v1.0.0` |
| `N23DCCN189` | **Nguyễn Lê Hoài Tâm** | Phân hệ Vision AI và luồng xử lý ảnh |
| `N23DCCN175` | **Đặng Nguyễn Hoàng Nam** | Phân hệ Video AI và timeline cảnh báo |

Bộ dữ liệu huấn luyện được tổng hợp từ các nguồn mở phục vụ học thuật gồm RLVS, Roboflow `blood_violence`, các tập ảnh vết thương, vũ khí, thực phẩm và dụng cụ nhà bếp trên Kaggle cùng các mẫu ảnh đời thường sạch.

<details>
<summary><b>Tài liệu đặc tả nội bộ (Specs và Workspace)</b></summary>
<br/>

- [Quy tắc kho mã nguồn và phân vùng sở hữu (`AGENTS.md`)](AGENTS.md)
- [Chỉ mục đặc tả L1 / L2 / L3 (`docs/specs/README.md`)](docs/specs/README.md)
- [Thiết kế cơ sở dữ liệu đa mô hình (`L1-02`)](docs/specs/L1-system/02-database-polyglot.md)
- [Hợp đồng REST API, RabbitMQ và STOMP (`L1-03`)](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md)
- [Design System (`docs/design-system/DESIGN_SYSTEM.md`)](docs/design-system/DESIGN_SYSTEM.md)
- Sổ tay thành viên: [Hải](docs/team/HAI_WORKSPACE.md) · [Tâm](docs/team/TAM_WORKSPACE.md) · [Nam](docs/team/NAM_WORKSPACE.md)

</details>

Dự án được phát hành theo **[Giấy phép MIT](./LICENSE)**. Các tập dữ liệu gốc giữ nguyên giấy phép từ nhà cung cấp và chỉ được sử dụng cho mục đích học tập, nghiên cứu.
