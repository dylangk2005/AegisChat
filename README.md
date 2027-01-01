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

Trong các ứng dụng nhắn tin thời gian thực, ảnh và video bạo lực rất khó ngăn chặn kịp thời nếu chỉ chờ người dùng báo cáo hoặc dùng một ngưỡng lọc cứng. Ngưỡng quá chặt dễ chặn nhầm ảnh đời thường, còn ngưỡng quá lỏng lại dễ bỏ lọt tài khoản tái phạm.

**AegisChat** giải quyết bài toán này bằng cách tích hợp AI phân loại media thành bốn nhóm gồm *An toàn, Máu me, Vũ khí đe dọa* và *Ẩu đả*. Tin nhắn chữ luôn gửi đi tức thì, còn ảnh và video được kiểm tra ở nền để giữ cho cuộc trò chuyện luôn mượt mà.

Hệ thống chạy nhẹ trên CPU nhờ mô hình **MobileNetV3-Large** kết hợp **ONNX Runtime**. Mức độ bảo vệ được điều chỉnh linh hoạt theo độ tuổi người nhận, **Điểm Uy Tín** người gửi và kèm bản đồ nhiệt **Grad-CAM** (vùng tô màu chỉ ra nơi AI đang chú ý) cho kiểm duyệt viên.

---

## Giao diện hệ thống

### Không gian trò chuyện và hiển thị kiểm duyệt theo ngữ cảnh

<img src="docs/assets/chat-3col.png" alt="Không gian trò chuyện ba cột và hiển thị kiểm duyệt theo ngữ cảnh" width="100%"/>

Trong cửa sổ trò chuyện ba cột, các hình ảnh an toàn luôn hiển thị trực tiếp để giữ mạch hội thoại tự nhiên.

Ảnh nghi ngờ máu me sẽ bị chặn kèm nút **Khiếu nại**. Với ảnh nghi ngờ vũ khí gửi cho người lớn, hệ thống chỉ làm mờ và cho phép chủ động nhấn **Xem ảnh**.

### Hậu kiểm trực quan với bản đồ nhiệt Grad-CAM

<img src="docs/assets/admin-gradcam.png" alt="Cổng quản trị hậu kiểm với bản đồ nhiệt Grad-CAM" width="100%"/>

Kiểm duyệt viên có thể nhận hoặc hủy nhận từng phiếu duyệt để tránh hai người xử lý trùng một nội dung.

Mỗi phiếu hiển thị lý do người dùng gửi kèm, đặt video hoặc ảnh gốc cạnh bản đồ nhiệt **Grad-CAM** (vùng tô màu chỉ ra nơi AI đang chú ý), thanh thời gian đánh dấu mốc vi phạm và tỷ lệ dự đoán bốn nhóm nội dung.

### Quản trị mô hình AI và kho mẫu học chủ động

<img src="docs/assets/admin-ai-model.png" alt="Giao diện quản trị mô hình AI và kho mẫu học chủ động" width="100%"/>

Trang quản trị mô hình hiển thị các chỉ số chính như độ chính xác tổng thể, tỷ lệ báo nhầm và số ảnh đang chờ học lại.

Quản trị viên cấp cao cũng có thể tải lên các ảnh mẫu đã gắn nhãn thủ công để chuẩn bị dữ liệu cho những đợt cập nhật mô hình tiếp theo.

---

## Tính năng nổi bật

### Nhắn tin thời gian thực và đăng nhập thuận tiện

AegisChat hỗ trợ trò chuyện cá nhân và trò chuyện nhóm với các thư mục hộp thư rõ ràng, biệt danh riêng, màu chủ đề, chỉ báo đang gõ và trạng thái trực tuyến. Mỗi phòng chat còn có kho chia sẻ ảnh, video, tệp tin và liên kết để tìm lại nhanh khi cần.

Người dùng có thể đăng ký bằng email kèm mã xác thực OTP 6 chữ số hoặc đăng nhập bằng tài khoản Google. Riêng tài khoản Google mới sẽ đi qua bước xác nhận ngày sinh trung lập trước khi vào ứng dụng.

### Bảo vệ người dùng dưới 18 tuổi và Điểm Uy Tín động

Với tài khoản dưới 18 tuổi, lớp lọc an toàn luôn được bật cố định và máy chủ sẽ ẩn hoàn toàn đường dẫn của mọi ảnh hoặc video chưa sạch. Khi đủ 18 tuổi, tài khoản tự động chuyển sang nhóm người lớn nhưng vẫn duy trì lớp bảo vệ mặc định.

Song song đó, mỗi người dùng có **Điểm Uy Tín** từ `0` đến `100`. Khi điểm giảm do vi phạm, hệ thống tự động siết mức lọc, giữ ảnh lại kiểm tra trước khi gửi hoặc tạm khóa gửi media. Nếu khiếu nại báo nhầm được duyệt an toàn, toàn bộ điểm đã trừ sẽ được hoàn lại.

### Hậu kiểm trực quan bằng Grad-CAM và học chủ động

Để hàng chờ duyệt luôn gọn gàng, hệ thống ưu tiên chuyển những ảnh cần tiền kiểm và các khiếu nại hoặc báo cáo do người dùng gửi lên cho kiểm duyệt viên.

Sau khi đối chiếu bằng bản đồ nhiệt Grad-CAM, quản trị viên có thể đưa các ảnh đã kiểm chứng vào kho học lại trên CPU. Mô hình mới phải vượt qua bước kiểm tra tự động trước khi áp dụng và luôn có thể quay lui về bản cũ chỉ trong tích tắc.

### Kiểm duyệt video hai bước tiết kiệm tài nguyên

Thay vì quét toàn bộ hàng nghìn khung hình gây nặng máy, hệ thống hỗ trợ video `MP4` hoặc `WEBM` (tối đa `50 MB` và `60 s`) bằng quy trình kiểm duyệt hai bước gọn nhẹ.

Ở bước đầu, hệ thống lướt nhanh các khung hình chính và bỏ qua những cảnh đứng yên. Ở bước sau, chỉ những đoạn có dấu hiệu bất thường mới được kiểm tra kỹ hơn, lưu ảnh bằng chứng và đánh dấu ngay trên thanh thời gian của video.

---

## Kiến trúc hệ thống

<img src="docs/assets/architecture.png" alt="Sơ đồ kiến trúc đa dịch vụ bất đồng bộ của AegisChat" width="100%"/>

Tin nhắn văn bản được gửi thẳng qua máy chủ và WebSocket để đạt tốc độ tức thì mà không đi qua tầng AI.

Ngược lại, ảnh và video được lưu vào MinIO rồi đưa vào hai hàng đợi nền riêng biệt trên RabbitMQ. Nhờ tách riêng luồng ảnh và luồng video, các đoạn phim dài không làm chậm việc kiểm duyệt ảnh đơn lẻ.

| Thành phần | Công nghệ chính | Vai trò chính | Cổng mặc định |
| :--- | :--- | :--- | :--- |
| **Giao diện web** | React 18, TypeScript, Vite, TailwindCSS | Cửa sổ chat ba cột, đăng nhập Google, thanh thời gian video và cổng quản trị | `5174` |
| **Máy chủ ứng dụng** | Java 25 LTS, Spring Boot 4.2.0, WebSocket | Xử lý đăng nhập, phòng chat, ngưỡng lọc động, bảo vệ đường dẫn và đồng bộ dữ liệu | `8088` |
| **Dịch vụ AI** | Python 3.11–3.14, FastAPI, ONNX Runtime, PyTorch | Phân loại ảnh trên CPU, vẽ bản đồ nhiệt Grad-CAM, lọc video hai bước và học lại | `8090` |
| **PostgreSQL** | PostgreSQL 16 | Lưu tài khoản, phòng chat, phiếu duyệt, lịch sử uy tín, phiên bản AI và nhật ký | `15432` |
| **MongoDB** | MongoDB 8 | Lưu tin nhắn và kết quả kiểm duyệt của từng ảnh hoặc video | `17017` |
| **Redis** | Redis 7 | Lưu tạm kết quả quét ảnh trùng lặp, trạng thái trực tuyến và mã xác thực OTP | `16379` |
| **MinIO** | MinIO S3 | Lưu tệp ảnh, video gốc, ảnh Grad-CAM, khung bằng chứng và mẫu học lại | `19000` / `19001` |
| **RabbitMQ** | RabbitMQ 3 | Hàng đợi nền giúp tách riêng việc kiểm duyệt ảnh, video và đồng bộ dữ liệu | `25672` / `25673` |

---

## Mô hình AI và Kết quả đánh giá

### Trọng số mô hình và bộ dữ liệu

Trọng số mô hình và bộ dữ liệu có dung lượng lớn nên được lưu trên Google Drive thay vì đẩy lên Git. Bạn có thể tải trực tiếp tại **[AegisChat: Dataset & Models (Google Drive)](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8)**.

| Tệp trên Google Drive | Dung lượng | Vị trí đặt tại máy | Công dụng |
| :--- | :---: | :--- | :--- |
| `models/model_v1.0.onnx` | `16,82 MB` | `ai-service/models/model_v1.0.onnx` | Mô hình tối ưu để phân loại ảnh nhanh trên CPU |
| `models/model_v1.0.pth` | `17,07 MB` | `ai-service/models/model_v1.0.pth` | Bản trọng số dùng cho Grad-CAM và học lại |
| `aegis_dataset.zip` | `492,46 MB` | *(giải nén ngoài thư mục dự án khi huấn luyện)* | Bộ dữ liệu sạch gồm bốn nhóm (`4.710` ảnh) |

### Bộ dữ liệu huấn luyện (4.710 ảnh)

Bộ dữ liệu được tổng hợp từ các tập dữ liệu mở như RLVS, Roboflow và Kaggle, kết hợp thêm ảnh đời thường dễ gây nhầm lẫn như món ăn màu đỏ, dụng cụ nhà bếp, meme sạch, ảnh chụp màn hình và súng trong trò chơi.

Trước khi huấn luyện, nhóm đã lọc bỏ ảnh hỏng, ảnh do AI tạo, ảnh trùng lặp và chia tách theo từng nguồn video để đảm bảo tập kiểm thử hoàn toàn mới lạ với mô hình.

| Nhóm nhãn | Huấn luyện (70%) | Xác thực (15%) | Kiểm thử độc lập (15%) | Tổng cộng |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | 840 | 180 | 180 | **1.200** |
| `Blood_Gore` | 812 | 174 | 174 | **1.160** |
| `Weapon_Threat` | 784 | 168 | 168 | **1.120** |
| `Fighting_Assault` | 863 | 184 | 183 | **1.230** |
| **Tổng cộng** | **3.299** | **706** | **705** | **4.710** |

### Đánh giá trên tập kiểm thử độc lập (705 ảnh)

<img src="docs/assets/golden-test-cm.png" alt="Ma trận nhầm lẫn trên 705 ảnh kiểm thử độc lập" width="100%"/>

Mô hình `v1.0.0` được huấn luyện trên Google Colab Pro bằng GPU `NVIDIA L4 24 GB`, sau đó đánh giá lại trên `705` ảnh hoàn toàn chưa từng xuất hiện khi học.

| Nhóm nhãn / Chỉ số | Precision | Recall | F1-Score | Số ảnh |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | `0,9148` | `0,8944` | `0,9045` | 180 |
| `Blood_Gore` | `0,9598` | `0,9598` | `0,9598` | 174 |
| `Weapon_Threat` | `0,9306` | `0,9583` | `0,9443` | 168 |
| `Fighting_Assault` | `0,9560` | `0,9508` | `0,9534` | 183 |
| **Accuracy** | - | - | **`0,9404` (663/705)** | **705** |
| **Macro Average** | `0,9403` | `0,9408` | **`0,9405`** | **705** |

### Tốc độ xử lý trên CPU

<img src="docs/assets/cpu-latency.png" alt="Biểu đồ so sánh độ trễ suy luận trên CPU giữa PyTorch gốc và ONNX Runtime" width="100%"/>

Khi chuyển sang định dạng **ONNX Runtime**, thời gian phân loại một ảnh đơn trên CPU giảm từ `28,46 ms` xuống còn **`4,80 ms`**, tức nhanh hơn **5,93 lần** so với bản PyTorch gốc.

Tính cả khâu tiền xử lý và phản hồi qua dịch vụ AI, mỗi ảnh hoàn tất trọn vòng chỉ trong **`13,44 ms`**, rất phù hợp để vận hành ngay trên máy tính cá nhân không cần card đồ họa.

| Hạng mục đo kiểm | Kết quả chính | Ý nghĩa thực tế |
| :--- | :--- | :--- |
| **Phân loại ảnh đơn (`batch = 1`)** | `28,46 ms` giảm còn **`4,80 ms`** (`5,93×`) | Trọn vòng dịch vụ chỉ `13,44 ms` trên CPU |
| **Phân loại lô video (`batch = 8`)** | `127,11 ms` giảm còn **`71,62 ms`** (`1,77×`) | Trung bình **`8,95 ms`** cho mỗi khung hình |
| **Ngưỡng động theo Điểm Uy Tín** | Làm mờ ở uy tín cao, chặn cứng ở uy tín thấp | Ảnh dưa hấu luôn được giữ là an toàn ở mọi mức |
| **Video hai bước (4 tệp MP4 qua FFmpeg)** | Cảnh tĩnh giảm **`30 → 1`** (`96,7%`, `1,57×`), vũ khí giảm **`20 → 3`** (`85,0%`, `1,36×`) | Bắt đủ hai đoạn ẩu đả (`83,3%`, `1,71×`), cảnh động an toàn không báo nhầm |
| **Học lại mô hình trên CPU** | **`14,03 s`** mỗi chu kỳ | Tự kiểm định trước khi thay thế, quay lui nóng trong **`99,3 ms`** |

### Khả năng phân biệt với ảnh thực phẩm màu đỏ

<img src="docs/assets/red-bias-test.jpg" alt="Kết quả phân loại trên ba ảnh thực phẩm màu đỏ và dao cắt bánh" width="100%"/>

Nhóm đã thử nghiệm trực tiếp với ảnh dưa hấu, mì Ý sốt cà chua và bánh kem có dao cắt để kiểm tra tình huống dễ gây nhầm. Cả ba trường hợp đều được nhận diện đúng là **`Safe`** với độ tin cậy vượt **`99,7%`**.

---

## Cài đặt và Khởi chạy

Nếu bạn mở dự án từ **bản `.zip` nộp bài** hoặc mới chạy lần đầu, hãy xem hướng dẫn chi tiết từng bước trong **[HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md)**.

### Chạy nhanh bằng 1 lệnh Docker (chỉ cần Docker Desktop)

Đây là cách gọn nhất để chạy thử hoặc chấm bài. Bạn không cần cài thêm Java, Python, Node.js hay FFmpeg trên máy.

```powershell
git clone https://github.com/dylangk2005/AegisChat.git
cd AegisChat
git checkout dev   # Nhánh tích hợp mới nhất

.\scripts\dev.ps1 up-all
# Hoặc: docker compose --profile app up -d --build
```

Sau khi hoàn tất, truy cập **http://localhost:5174** để sử dụng ngay (dừng bằng `.\scripts\dev.ps1 down-all`). Nếu muốn chạy AI thật, hãy chép `model_v1.0.onnx` và `model_v1.0.pth` vào `ai-service/models/` và đặt `AI_INFERENCE_MODE=onnx` trong `.env`.

### Chạy trực tiếp trên máy để lập trình

**Cần cài sẵn:** Docker Desktop (đang bật), Java 25 LTS kèm Maven 3.9+, Python 3.11–3.14 và Node.js 22 LTS. Bạn có thể cài thêm FFmpeg nếu muốn thử chức năng kiểm duyệt video `MP4` hoặc `WEBM`.

### 1. Bật các dịch vụ nền bằng Docker

```powershell
.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```

Lệnh này tự tạo tệp `.env` từ mẫu, bật năm dịch vụ nền, tạo sẵn các thư mục lưu trữ trên MinIO, khai báo hàng đợi RabbitMQ và nạp 8 tài khoản dùng thử.

### 2. Bật chế độ AI thật (tùy chọn)

Tải `model_v1.0.onnx` và `model_v1.0.pth` từ [Google Drive](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8) bỏ vào thư mục `ai-service/models/`, sau đó đổi một dòng trong `.env`:

```env
AI_INFERENCE_MODE=onnx
```

Nếu bạn chỉ muốn xem giao diện và luồng nhắn tin mà chưa tải tệp mô hình, hãy giữ nguyên giá trị mặc định `AI_INFERENCE_MODE=mock`.

### 3. Chạy ba dịch vụ ứng dụng

Mở ba cửa sổ PowerShell riêng biệt và chạy lần lượt từng nhóm lệnh dưới đây:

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

Mở **http://localhost:5174** để bắt đầu trải nghiệm, và kiểm tra nhanh dịch vụ AI tại **http://localhost:8090/health**. Khi nghỉ, dùng `.\scripts\dev.ps1 down` để tắt Docker nhưng giữ lại dữ liệu, hoặc `.\scripts\dev.ps1 reset` để nạp lại dữ liệu mẫu từ đầu.

### Tài khoản demo

Cả 8 tài khoản dùng thử đều sử dụng chung mật khẩu **`Aegis@2026`**:

| Tài khoản | Vai trò | Nhóm tuổi | Uy tín | Kịch bản gợi ý |
| :--- | :--- | :---: | :---: | :--- |
| `superadmin` | Quản trị cấp cao | Người lớn | `100` | Chỉnh ngưỡng lọc, nạp mẫu học lại, quay lui mô hình và xem nhật ký |
| `admin` | Kiểm duyệt viên | Người lớn | `100` | Nhận phiếu duyệt, xem bản đồ nhiệt Grad-CAM và quản lý tài khoản |
| `hai` | Thành viên | Người lớn | `96` | Nhắn tin thường ngày, bật/tắt lá chắn và gửi khiếu nại |
| `tam` | Thành viên | Người lớn | `98` | Trò chuyện nhóm và kiểm tra góc nhìn người nhận |
| `nam` | Thành viên | Người lớn | `94` | Trò chuyện nhóm và thử tải lên video |
| `kid_demo` | Thành viên | Dưới 18 tuổi | `100` | Kiểm tra cơ chế khóa cứng bảo vệ và ẩn ảnh chưa an toàn |
| `linh_ngo` | Thành viên | Người lớn | `90` | Tài khoản người dùng thông thường |
| `spam_demo` | Thành viên | Người lớn | `42` | Kiểm tra luồng giữ ảnh lại kiểm duyệt trước khi hiển thị |

<details>
<summary><b>Xem danh sách biến môi trường (<code>.env.example</code>)</b></summary>
<br/>

Không đưa tệp `.env` chứa thông tin thật lên Git.

| Biến | Giá trị mặc định | Bắt buộc | Mô tả |
| :--- | :--- | :---: | :--- |
| `POSTGRES_PORT` / `MONGO_PORT` / `REDIS_PORT` | `15432` / `17017` / `16379` | Có | Cổng riêng cho ba cơ sở dữ liệu |
| `MINIO_PORT` / `MINIO_CONSOLE_PORT` | `19000` / `19001` | Có | Cổng API và giao diện quản lý MinIO |
| `RABBITMQ_PORT` / `RABBITMQ_MGMT_PORT` | `25672` / `25673` | Có | Cổng kết nối và giao diện quản lý RabbitMQ |
| `BACKEND_PORT` / `AI_SERVICE_PORT` / `FRONTEND_PORT` | `8088` / `8090` / `5174` | Có | Cổng chạy ba dịch vụ ứng dụng |
| `JWT_SECRET` | *(giá trị dev)* | Có | Khóa ký mã đăng nhập (tối thiểu `64` ký tự khi chạy thật) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5174` | Có | Thêm tên miền tunnel khi cần trình diễn từ xa |
| `AI_INFERENCE_MODE` | `mock` | Có | Đổi thành `onnx` sau khi chép hai tệp trọng số vào `ai-service/models/` |
| `AI_INTERNAL_API_KEY` | *(giá trị dev)* | Có | Khóa xác thực nội bộ giữa Backend và AI Service |
| `SMTP_USERNAME` / `SMTP_PASSWORD` / `SMTP_FROM` | *(trống)* | Tùy chọn | Mật khẩu ứng dụng Gmail 16 ký tự để gửi OTP email thật |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | *(trống)* | Tùy chọn | OAuth 2.0 Web Client ID cho nút đăng nhập Google |

</details>

---

## Tài liệu kỹ thuật

### Cấu trúc dự án

```text
aegischat/
├── backend/                  # Dịch vụ Backend (Spring Boot 4.2)
├── ai-service/               # Dịch vụ AI (FastAPI, ONNX Runtime, Grad-CAM, Video)
│   └── models/               # Nơi đặt model_v1.0.onnx và model_v1.0.pth
├── frontend/                 # Giao diện web (React, Vite, TypeScript)
├── infra/                    # Tập lệnh khởi tạo cơ sở dữ liệu và hàng đợi
├── scripts/dev.ps1           # Công cụ bật/tắt hạ tầng Docker trên Windows
├── dataset/                  # Tệp thống kê và công cụ chuẩn bị dữ liệu
├── docs/                     # Tài liệu hệ thống, bảng thuật ngữ và ảnh minh họa
├── docker-compose.yml        # Cấu hình năm dịch vụ nền trong Docker
├── .env.example              # Tệp mẫu cấu hình môi trường
├── HUONG_DAN_SU_DUNG.md      # Hướng dẫn chạy thử từ bản đóng gói .zip
├── README.md                 # Tài liệu tiếng Việt (mặc định)
├── README.en.md              # Tài liệu tiếng Anh
└── LICENSE                   # Giấy phép MIT
```

### Kiểm thử và đóng gói

```powershell
# Backend: 80/80 ca kiểm thử JUnit 5 vượt qua
cd backend; mvn test

# AI Service: 26/26 ca kiểm thử Pytest vượt qua
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend: kiểm tra kiểu dữ liệu và đóng gói (2.130 modules, 0 lỗi)
cd frontend; npx tsc --noEmit; npm run build
```

### Bảo mật và quyền riêng tư

- **Xử lý AI hoàn toàn nội bộ:** Ảnh và video chỉ được phân tích ngay trên máy chủ của hệ thống, không gửi ra dịch vụ kiểm duyệt bên thứ ba.
- **Bảo vệ người dưới 18 tuổi:** Tài khoản vị thành niên không thể tắt lá chắn an toàn, không sửa được ngày sinh và không nhận đường dẫn tới tệp chưa được xác nhận sạch.
- **Kiểm tra ảnh đại diện an toàn:** Khi lấy ảnh đại diện từ Google, hệ thống chỉ chấp nhận máy chủ chính thức của Google, kiểm tra định dạng tệp thật (`≤ 5 MB`) và quét an toàn trước khi lưu.
- **An toàn khi cập nhật mô hình:** Chỉ quản trị viên mới có quyền nạp hoặc duyệt ảnh mẫu, và mọi mô hình mới đều phải qua kiểm định tự động trước khi áp dụng.

<details>
<summary><b>Tổng quan API, hàng đợi RabbitMQ và kênh WebSocket</b></summary>
<br/>

Chi tiết hợp đồng giao tiếp xem tại [`docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md`](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md).

- **Xác thực:** `/api/v1/auth/register`, `login`, `refresh`, `verify-email`, `forgot-password`, `reset-password`, `google/config`, `google`
- **Bạn bè và phòng chat:** `/api/v1/users/search`, `/api/v1/friends/**`, `/api/v1/rooms`, `/rooms/search`, `/rooms/{id}/reopen`, `/rooms/{id}/messages`, `/rooms/{id}/shared`
- **Media và khiếu nại:** `POST /api/v1/messages/media`, `GET .../stream`, `POST /api/v1/messages/{msgId}/appeal`
- **Hồ sơ và lá chắn:** `GET/PATCH /api/v1/users/me`, `.../avatar`, `.../shield`, `.../trust-history`
- **Quản trị:** `/api/v1/admin/tickets/**`, `/api/v1/admin/users/**`, `/api/v1/super-admin/ai/{config,models,samples,retrain,rollback}`, `/audit-logs`
- **Nội bộ AI:** `GET /health`, `POST /internal/v1/moderate/image`, `/internal/v1/retrain`, `/internal/v1/reload`
- **Hàng đợi RabbitMQ:** `moderation.image.queue`, `moderation.video.queue`, `moderation.result.queue`, `db.sync.queue`, `moderation.dlq`, `db.sync.dlq`
- **Kênh STOMP:** `/app/chat.sendText`, `/app/chat.typing`, `/topic/room.{roomId}`, `/user/queue/room-events`, `/user/queue/moderation-alerts`, `/user/queue/friend-events`, `/topic/admin.tickets`

</details>

---

## Lộ trình phát triển

- [ ] Bổ sung thêm ảnh đời thường khó thông qua học chủ động để giảm tỷ lệ báo nhầm xuống dưới `5%`.
- [ ] Mở rộng kiểm thử quy trình lọc video hai bước trên nhiều đoạn phim `.mp4` quay thực tế.
- [ ] Phát triển thêm mô-đun phát hiện ngôn từ thù ghét tiếng Việt và âm thanh bạo lực.
- [ ] Nén mô hình sang dạng `INT8` (mục tiêu dưới `5 MB`) để tăng tốc xử lý video theo lô.
- [ ] Bổ sung triển khai HTTPS, quy trình tự động hóa CI/CD và bảng theo dõi độ ổn định mô hình.

---

## Nhóm thực hiện và Giấy phép

**Học phần:** Phát triển các Hệ thống Thông minh · Lớp `D23CQCNPM02-N` · Học viện Công nghệ Bưu chính Viễn thông (PTIT TP.HCM)

| MSSV | Họ và tên | Phụ trách chính |
| :--- | :--- | :--- |
| `N23DCCN153` | **Phạm Đình Hải** | Trưởng nhóm · Backend lõi, Đăng nhập Google, Grad-CAM, Học lại mô hình, Cổng quản trị và mô hình ảnh `v1.0.0` |
| `N23DCCN189` | **Nguyễn Lê Hoài Tâm** | Phân hệ AI hình ảnh và luồng kiểm duyệt ảnh |
| `N23DCCN175` | **Đặng Nguyễn Hoàng Nam** | Phân hệ AI video và thanh thời gian cảnh báo |

Bộ dữ liệu huấn luyện được tổng hợp từ các nguồn mở phục vụ học thuật gồm RLVS, Roboflow, các bộ ảnh công khai trên Kaggle và ảnh đời thường sạch.

Để tìm hiểu sâu hơn về cách sử dụng hoặc cấu trúc bên trong, bạn có thể xem **[Hướng dẫn cài đặt và sử dụng](./HUONG_DAN_SU_DUNG.md)** và **[Cổng tài liệu hệ thống (`docs/README.md`)](./docs/README.md)**.

Dự án được phát hành theo **[Giấy phép MIT](./LICENSE)**. Các tập dữ liệu gốc giữ nguyên giấy phép từ nhà cung cấp và chỉ dùng cho mục đích học tập, nghiên cứu.
