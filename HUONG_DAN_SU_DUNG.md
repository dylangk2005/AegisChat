# Hướng dẫn Cài đặt và Sử dụng AegisChat

Tài liệu này hướng dẫn từng bước cách bật, chạy thử và trải nghiệm **AegisChat** trên máy Windows. Bạn có thể làm theo hướng dẫn này dù giải nén bản `.zip` nộp bài hay tải từ GitHub.

[Chuẩn bị](#1-chuẩn-bị-trước-khi-chạy) ·
[Khởi chạy](#2-khởi-chạy-hệ-thống-khoảng-5-phút) ·
[Tài khoản dùng thử](#3-danh-sách-8-tài-khoản-dùng-thử) ·
[Kịch bản 5 phút](#4-kịch-bản-trải-nghiệm-nhanh-trong-5-phút) ·
[Tắt hệ thống](#5-cách-tắt-và-làm-mới-dữ-liệu) ·
[Xử lý lỗi](#6-xử-lý-các-lỗi-thường-gặp)

Trước khi bắt đầu, bạn có thể chọn một trong hai cách khởi chạy:

- **Cách A (Khuyên dùng, đúng 1 lệnh bằng Docker):** Máy chỉ cần cài duy nhất **Docker Desktop**, không cần cài Java, Python, Node.js hay FFmpeg.
- **Cách B (Chạy trực tiếp để lập trình):** Chỉ bật 5 dịch vụ nền bằng Docker, còn Backend, AI và Frontend chạy bằng 3 cửa sổ PowerShell riêng.

---

## 1. Chuẩn bị trước khi chạy

Nếu bạn tải bản nén `.zip`, hãy giải nén vào thư mục ngắn và không có dấu tiếng Việt (ví dụ `D:\AegisChat\`). Cách này giúp tránh lỗi đường dẫn quá dài trên Windows khi cài thư viện Python hoặc Node.js.

### Phần mềm cần cài sẵn

| Công cụ | Phiên bản gợi ý | Ghi chú |
| :--- | :--- | :--- |
| **Docker Desktop** | Bản mới nhất | Mở sẵn và chờ trạng thái `Engine running` |
| **Java (JDK)** | `25 LTS` | Dùng để chạy máy chủ Backend |
| **Maven** | `3.9+` | Công cụ biên dịch và chạy Spring Boot |
| **Python** | `3.11` đến `3.14` | Dùng để chạy dịch vụ AI |
| **Node.js** | `22 LTS` | Dùng để chạy giao diện web |
| **FFmpeg** *(tùy chọn)* | Bản mới nhất | Chỉ cần khi muốn thử kiểm duyệt video `.mp4` hoặc `.webm` |

Mở **Windows PowerShell** và dán đoạn lệnh sau để kiểm tra nhanh cả 5 công cụ trong một lượt:

```powershell
docker --version; java -version; mvn -version; python --version; node -v
```

### Tải trọng số mô hình AI (cho Cách 1)

Mở thư mục Google Drive của nhóm để tải hai tệp mô hình:

**https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8**

Tải hai tệp trong thư mục `models/` và chép vào đúng đường dẫn dưới đây:

```text
aegischat/ai-service/models/model_v1.0.onnx   (16,82 MB)
aegischat/ai-service/models/model_v1.0.pth    (17,07 MB)
```

Bạn **không cần** tải tệp `aegis_dataset.zip` nếu chỉ muốn chạy thử hoặc chấm bài. Bộ ảnh này chỉ dùng khi kiểm tra hoặc huấn luyện lại mô hình.

---

## 2. Khởi chạy hệ thống (khoảng 5 phút)

Mở **Windows PowerShell** ngay trong thư mục `aegischat/` (nơi có tệp `docker-compose.yml`).

### Cách A: Chạy trọn bộ bằng 1 lệnh Docker (khuyên dùng)

Nếu đã chép sẵn hai tệp mô hình ở Mục 1 vào `ai-service/models/`, hãy đảm bảo trong `.env` có dòng `AI_INFERENCE_MODE=onnx` (nếu chưa có mô hình thì giữ `mock`).

```powershell
.\scripts\dev.ps1 up-all
# Hoặc chạy trực tiếp bằng Docker Compose:
docker compose --profile app up -d --build
```

Lần đầu máy sẽ tự tải image và build cả 3 ứng dụng (khoảng 3 đến 6 phút). Từ lần sau trở đi chỉ mất khoảng 15 giây là mở được **http://localhost:5174**.

### Cách B: Chạy trực tiếp trên máy để lập trình

#### Bước 1: Bật năm dịch vụ nền trong Docker

```powershell
.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```

Nếu PowerShell báo chặn chạy tệp `.ps1`, bạn dùng lệnh dự phòng sau:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\dev.ps1 up
```

Lệnh này tự tạo tệp `.env` từ `.env.example` nếu chưa có. Sau đó nó bật **PostgreSQL**, **MongoDB**, **Redis**, **MinIO**, **RabbitMQ** và nạp sẵn **8 tài khoản dùng thử**.

### Bước 2: Chọn chế độ chạy AI trong tệp `.env`

Mở tệp `aegischat/.env` bằng trình soạn thảo bất kỳ và tìm dòng `AI_INFERENCE_MODE`.

- **Cách 1 (AI thật):** sau khi đã chép đủ hai tệp mô hình ở Mục 1, đổi thành `AI_INFERENCE_MODE=onnx`.
- **Cách 2 (chế độ giả lập):** giữ nguyên mặc định `AI_INFERENCE_MODE=mock`.

Các phần cấu hình gửi mã OTP qua email (`SMTP_*`) hoặc đăng nhập Google (`GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`) là **tùy chọn**. Khi chấm bài bằng tài khoản dùng thử, bạn không cần điền các mục này.

### Bước 3: Mở ba cửa sổ PowerShell để chạy ứng dụng

Hãy **giữ cả ba cửa sổ này luôn mở** trong suốt quá trình sử dụng. Đóng một cửa sổ sẽ làm dừng phần dịch vụ tương ứng.

**Cửa sổ 1: Máy chủ Backend (cổng `8088`)**

```powershell
cd backend
mvn spring-boot:run
```

Chờ đến khi thấy dòng `Started AegisChatApplication` là Backend đã sẵn sàng (lần đầu tải gói Maven có thể mất 1 đến 2 phút).

**Cửa sổ 2: Dịch vụ AI (cổng `8090`)**

```powershell
cd ai-service

# Chỉ chạy 2 dòng này ở lần đầu tiên để tạo môi trường và cài thư viện
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Khởi chạy dịch vụ AI (những lần sau chỉ cần chạy dòng này)
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090
```

Chờ đến khi thấy dòng `Uvicorn running on http://0.0.0.0:8090` là dịch vụ AI đã sẵn sàng (lần đầu cài thư viện Python thường mất 2 đến 3 phút).

**Cửa sổ 3: Giao diện web Frontend (cổng `5174`)**

```powershell
cd frontend

# Chỉ chạy npm install ở lần đầu tiên
npm install

# Khởi chạy giao diện web (những lần sau chỉ cần chạy dòng này)
npm run dev
```

Chờ đến khi thấy dòng `Local: http://localhost:5174/` là giao diện đã sẵn sàng.

### Bước 4: Kiểm tra hệ thống đã sẵn sàng

Mở trình duyệt truy cập **http://localhost:5174** để bắt đầu sử dụng ứng dụng.

Bạn có thể kiểm tra nhanh dịch vụ AI tại **http://localhost:8090/health**. Nếu đã bật AI thật, trang sẽ hiển thị `"mode": "onnx"` và `"modelVersion": "v1.0.0"`.

Khi cần xem trang quản lý hạ tầng, mở MinIO tại `http://localhost:19001` (`aegis_minio_admin` / `aegis_minio_secret_change_me`) hoặc RabbitMQ tại `http://localhost:25673` (`aegis_rmq` / `aegis_rmq_pass_change_me`).

---

## 3. Danh sách 8 tài khoản dùng thử

Tất cả tài khoản dưới đây đều dùng chung mật khẩu **`Aegis@2026`**:

| Tài khoản | Vai trò | Nhóm tuổi | Điểm Uy Tín | Kịch bản nên thử |
| :--- | :--- | :---: | :---: | :--- |
| `superadmin` | Quản trị cấp cao | Người lớn | `100` | Dùng toàn bộ cổng quản trị, tab Mô hình AI và Nhật ký |
| `admin` | Kiểm duyệt viên | Người lớn | `100` | Duyệt phiếu với bản đồ nhiệt Grad-CAM và quản lý người dùng |
| `hai` | Thành viên | Người lớn | `96` | Nhắn tin thường ngày, bật/tắt lá chắn và gửi khiếu nại |
| `tam` | Thành viên | Người lớn | `98` | Nhắn tin nhóm và xem giao diện phía người nhận |
| `nam` | Thành viên | Người lớn | `94` | Nhắn tin nhóm và thử tải lên video |
| `kid_demo` | Thành viên | Dưới 18 tuổi | `100` | Xem cách hệ thống khóa lọc cứng và ẩn ảnh nhạy cảm |
| `linh_ngo` | Thành viên | Người lớn | `90` | Tài khoản thành viên thông thường |
| `spam_demo` | Thành viên | Người lớn | `42` | Xem cách hệ thống giữ ảnh kiểm tra trước khi gửi |

---

## 4. Kịch bản trải nghiệm nhanh trong 5 phút

### Bước 1: Nhắn tin và bảo vệ theo độ tuổi (2 phút)

- **Thao tác:** Đăng nhập **`hai`** trên cửa sổ thường, gửi một tin nhắn chữ và thử gửi một ảnh đồ ăn màu đỏ (như dưa hấu hoặc mì Ý) vào phòng nhóm. Sau đó mở thêm một cửa sổ ẩn danh đăng nhập **`kid_demo`** rồi vào mục **Cài đặt An toàn nội dung** ở cột bên trái.
- **Kết quả mong đợi:** Tin nhắn chữ gửi đi tức thì và ảnh đồ ăn màu đỏ hiển thị bình thường không bị chặn nhầm. Ở tài khoản **`kid_demo`**, lá chắn luôn ở trạng thái khóa bật và mọi ảnh nghi ngờ đều bị ẩn hoàn toàn đường dẫn từ máy chủ. Nếu bên **`hai`** có ảnh bị làm mờ hoặc chặn, bạn có thể nhấn **Khiếu nại** để chuyển sang hàng chờ duyệt.

### Bước 2: Giữ ảnh với tài khoản uy tín thấp (1 phút)

- **Thao tác:** Đăng nhập tài khoản **`spam_demo`** (đang có **42 điểm uy tín**) rồi gửi một bức ảnh vào phòng chat.
- **Kết quả mong đợi:** Nếu hệ thống phát hiện dấu hiệu nghi ngờ, ảnh sẽ được giữ lại kiểm tra trước khi hiển thị cho người nhận.

### Bước 3: Duyệt phiếu và xem bản đồ nhiệt Grad-CAM (1 phút)

- **Thao tác:** Đăng nhập **`admin`**, mở **Cổng quản trị**, vào tab **Duyệt nội dung**, chọn phiếu mẫu **`#6666-0001`** và nhấn **Nhận xử lý phiếu này**. Bấm vào ảnh để phóng to so sánh, sau đó thử **Hủy nhận xử lý**, **Duyệt an toàn** hoặc **Xác nhận vi phạm**.
- **Kết quả mong đợi:** Bạn sẽ thấy **Ảnh gốc** đặt cạnh **bản đồ nhiệt Grad-CAM** thật cùng biểu đồ xác suất của bốn nhóm nội dung, giúp hiểu rõ vùng nào khiến AI chú ý trước khi kết luận.

### Bước 4: Quản lý người dùng và mô hình AI (1 phút)

- **Thao tác:** Đăng nhập **`superadmin`**, lần lượt mở tab **Quản lý người dùng**, tab **Mô hình AI** và tab **Nhật ký kiểm toán**.
- **Kết quả mong đợi:** Bạn xem được danh sách tài khoản kèm nhãn độ tuổi và Điểm Uy Tín, theo dõi độ chính xác, ma trận nhầm lẫn, thanh trượt ngưỡng lọc, khu vực tải ảnh mẫu gắn nhãn thủ công và toàn bộ lịch sử thao tác quản trị.

---

## 5. Cách tắt và làm mới dữ liệu

```powershell
# Tắt trọn bộ 8 dịch vụ Docker (khi dùng Cách A) nhưng GIỮ NGUYÊN dữ liệu
.\scripts\dev.ps1 down-all

# Hoặc tắt 5 dịch vụ nền (khi dùng Cách B)
.\scripts\dev.ps1 down

# Chỉ dùng khi muốn xóa sạch dữ liệu thử và nạp lại 8 tài khoản ban đầu
.\scripts\dev.ps1 reset
```

---

## 6. Xử lý các lỗi thường gặp

| Hiện tượng | Cách khắc phục |
| :--- | :--- |
| Báo `Docker Desktop chua chay hoac chua san sang` | Mở Docker Desktop, chờ biểu tượng chuyển sang `Engine running` rồi chạy lại `.\scripts\dev.ps1 up`. |
| Lỗi `running scripts is disabled on this system` | PowerShell đang chặn chạy tệp `.ps1`. Dùng lệnh `powershell -ExecutionPolicy Bypass -File .\scripts\dev.ps1 up`. |
| Lần đầu chạy bị dừng lâu ở bước cài thư viện | Khi chạy `mvn spring-boot:run`, `pip install` hoặc `npm install` lần đầu, máy cần tải gói từ mạng nên mất 2 đến 4 phút là hoàn toàn bình thường. |
| Trang `http://localhost:8090/health` vẫn báo `"mode": "mock"` | Kiểm tra lại hai tệp `.onnx` và `.pth` đã đặt đúng trong `ai-service/models/`, đổi `AI_INFERENCE_MODE=onnx` trong `.env` rồi khởi động lại cửa sổ Dịch vụ AI. |
| Báo lỗi trùng cổng mạng | AegisChat đã tách riêng dải cổng (`5174`, `8088`, `8090`, `15432` đến `25673`). Hãy kiểm tra xem có phiên chạy cũ nào của dự án chưa tắt hay không. |
| Gửi video `.mp4` báo lỗi đọc thời lượng | Máy chưa cài `ffmpeg` và `ffprobe`. Cài bằng lệnh `winget install Gyan.FFmpeg`, sau đó mở lại cửa sổ PowerShell. |
| Đăng nhập Google báo lỗi tên miền không hợp lệ | Tên miền đang mở chưa được khai báo trên Google Cloud Console. Khi chấm bài, bạn chỉ cần dùng 8 tài khoản dùng thử có sẵn. |
