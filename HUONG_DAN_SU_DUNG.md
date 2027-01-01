# HƯỚNG DẪN CÀI ĐẶT VÀ SỬ DỤNG AEGISCHAT

Tài liệu này hướng dẫn từng bước cách bật, chạy thử và trải nghiệm các tính năng chính của **AegisChat** trên máy Windows. Bạn có thể làm theo hướng dẫn này dù tải bản `.zip` nộp bài hay clone từ GitHub.

---

## 1. Chuẩn bị trước khi chạy

### Phần mềm cần cài sẵn

| Công cụ | Phiên bản gợi ý | Ghi chú |
| :--- | :--- | :--- |
| **Docker Desktop** | Bản mới nhất | Mở sẵn và chờ trạng thái `Engine running` |
| **Java (JDK)** | `25 LTS` | Kiểm tra bằng lệnh `java -version` |
| **Maven** | `3.9+` | Kiểm tra bằng lệnh `mvn -version` |
| **Python** | `3.11` đến `3.14` | Kiểm tra bằng lệnh `python --version` |
| **Node.js** | `22 LTS` | Kiểm tra bằng lệnh `node -v` |
| **FFmpeg** *(tùy chọn)* | Bản mới nhất | Chỉ cần khi muốn thử kiểm duyệt video `.mp4` hoặc `.webm` |

### Tải trọng số mô hình AI (tùy chọn)

Nếu muốn chạy kiểm duyệt ảnh bằng AI thật, bạn hãy mở thư mục Google Drive của nhóm:

**https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8**

Tải hai tệp trong thư mục `models/` và chép vào đúng vị trí sau:

```text
aegischat/ai-service/models/model_v1.0.onnx   (16,82 MB)
aegischat/ai-service/models/model_v1.0.pth    (17,07 MB)
```

Bạn **không cần** tải tệp `aegis_dataset.zip` nếu chỉ muốn chạy thử hoặc chấm bài. Tệp dữ liệu này chỉ dùng khi muốn kiểm tra hoặc huấn luyện lại mô hình.

---

## 2. Khởi chạy hệ thống (khoảng 5 phút)

Mở **Windows PowerShell** tại thư mục `aegischat/` (nơi có tệp `docker-compose.yml`).

### Bước 1: Bật năm dịch vụ nền trong Docker

```powershell
.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```

Lệnh trên tự động tạo tệp `.env` từ `.env.example` nếu chưa có. Sau đó nó bật **PostgreSQL**, **MongoDB**, **Redis**, **MinIO**, **RabbitMQ** và nạp sẵn **8 tài khoản dùng thử**.

### Bước 2: Chọn chế độ chạy AI trong tệp `.env`

Mở tệp `aegischat/.env` bằng trình soạn thảo bất kỳ và tìm dòng `AI_INFERENCE_MODE`.

- **Chạy AI thật** (khi đã chép đủ hai tệp mô hình ở Mục 1): đổi thành `AI_INFERENCE_MODE=onnx`.
- **Chạy nhanh chế độ giả lập** (không cần tải tệp mô hình): giữ nguyên mặc định `AI_INFERENCE_MODE=mock`.

Các phần cấu hình gửi mã OTP qua email (`SMTP_*`) hoặc đăng nhập Google (`GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`) là **tùy chọn**. Khi chấm bài bằng tài khoản dùng thử, bạn không cần điền các mục này.

### Bước 3: Mở ba cửa sổ PowerShell để chạy ứng dụng

**Cửa sổ 1: Máy chủ Backend (cổng `8088`)**

```powershell
cd backend
mvn spring-boot:run
```

**Cửa sổ 2: Dịch vụ AI (cổng `8090`)**

```powershell
cd ai-service
# Chỉ cần chạy 2 dòng tạo môi trường và cài thư viện ở lần đầu tiên
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Bật dịch vụ AI
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090
```

**Cửa sổ 3: Giao diện web Frontend (cổng `5174`)**

```powershell
cd frontend
# Chỉ cần chạy npm install ở lần đầu tiên
npm install
npm run dev
```

### Bước 4: Kiểm tra hệ thống đã sẵn sàng

Mở trình duyệt vào địa chỉ **http://localhost:5174** để sử dụng ứng dụng.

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

### Bước 1: Nhắn tin và xem cách bảo vệ theo độ tuổi (2 phút)

Đăng nhập tài khoản **`hai`** trên cửa sổ trình duyệt thường, sau đó gửi tin nhắn chữ và một tấm ảnh bất kỳ vào phòng chat nhóm.

Mở thêm một cửa sổ ẩn danh và đăng nhập **`kid_demo`**. Vào mục **Cài đặt An toàn nội dung** ở cột bên trái, bạn sẽ thấy lá chắn luôn bị khóa bật và mọi ảnh bị nghi ngờ đều bị ẩn hoàn toàn đường dẫn từ máy chủ.

Quay lại cửa sổ của **`hai`**. Nếu có ảnh bị làm mờ hoặc chặn, bạn có thể nhấn nút **Khiếu nại** để chuyển ảnh đó sang hàng chờ của kiểm duyệt viên.

### Bước 2: Thử luồng giữ ảnh với tài khoản uy tín thấp (1 phút)

Đăng nhập tài khoản **`spam_demo`** (đang có **42 điểm uy tín**) rồi gửi một bức ảnh. Nếu hệ thống phát hiện dấu hiệu nghi ngờ, ảnh sẽ được giữ lại để kiểm tra trước khi phát tới người nhận.

### Bước 3: Duyệt phiếu và xem bản đồ nhiệt Grad-CAM (1 phút)

Đăng nhập **`admin`**, mở **Cổng quản trị** và chọn tab **Duyệt nội dung**.

Chọn một phiếu đang chờ (ví dụ `#6666-0001`) rồi nhấn **Nhận xử lý phiếu này**. Bạn có thể phóng to để so sánh **Ảnh gốc** với **vùng AI chú ý (Grad-CAM)**, đồng thời xem biểu đồ xác suất của bốn nhóm nội dung.

Khi hoàn tất, bạn có thể nhấn **Hủy nhận xử lý** để trả phiếu về hàng chờ, hoặc chọn **Duyệt an toàn** hay **Xác nhận vi phạm**.

### Bước 4: Quản lý người dùng và mô hình AI (1 phút)

Đăng nhập **`superadmin`** và mở tab **Quản lý người dùng** để xem danh sách tài khoản, nhãn nhóm tuổi, thanh Điểm Uy Tín và thao tác khóa hoặc điều chỉnh điểm.

Tiếp theo, chuyển sang tab **Mô hình AI** để theo dõi độ chính xác, ma trận nhầm lẫn, thanh trượt ngưỡng lọc và khu vực tải ảnh mẫu gắn nhãn thủ công phục vụ cập nhật mô hình. Bạn cũng có thể mở tab **Nhật ký kiểm toán** để tra cứu lịch sử thao tác quản trị.

---

## 5. Cách tắt và làm mới dữ liệu

```powershell
# Tắt 3 cửa sổ PowerShell (Backend / AI / Frontend) bằng phím Ctrl + C

# Tắt 5 dịch vụ Docker nhưng GIỮ NGUYÊN dữ liệu đã thử nghiệm
.\scripts\dev.ps1 down

# Chỉ dùng khi muốn xóa sạch dữ liệu thử và nạp lại 8 tài khoản ban đầu
.\scripts\dev.ps1 reset
```

---

## 6. Xử lý các lỗi thường gặp

| Hiện tượng | Cách khắc phục |
| :--- | :--- |
| Báo `Docker Desktop chưa chạy` | Mở Docker Desktop, chờ biểu tượng chuyển sang `Engine running` rồi chạy lại `.\scripts\dev.ps1 up`. |
| Trang `http://localhost:8090/health` vẫn báo `"mode": "mock"` | Kiểm tra lại hai tệp `.onnx` và `.pth` đã đặt đúng trong `ai-service/models/`, đổi `AI_INFERENCE_MODE=onnx` trong `.env` rồi khởi động lại cửa sổ Dịch vụ AI. |
| Báo lỗi trùng cổng mạng | AegisChat đã tách riêng dải cổng (`5174`, `8088`, `8090`, `15432` đến `25673`). Hãy kiểm tra xem có phiên chạy cũ nào của dự án chưa tắt hay không. |
| Gửi video `.mp4` báo lỗi đọc thời lượng | Máy chưa cài `ffmpeg` và `ffprobe`. Cài bằng lệnh `winget install Gyan.FFmpeg`, sau đó mở lại cửa sổ PowerShell. |
| Đăng nhập Google báo lỗi tên miền không hợp lệ | Tên miền đang mở chưa được khai báo trên Google Cloud Console. Khi chấm bài, bạn chỉ cần dùng 8 tài khoản dùng thử có sẵn. |
