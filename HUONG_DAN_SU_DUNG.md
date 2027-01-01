# HƯỚNG DẪN CÀI ĐẶT & SỬ DỤNG AEGISCHAT

Tài liệu này hướng dẫn từng bước cách dựng, chạy thử và trải nghiệm toàn bộ tính năng chính của **AegisChat** từ bản mã nguồn đóng gói `.zip` (hoặc clone từ GitHub) trên máy Windows.

---

## 1. Chuẩn bị trước khi chạy

### Phần mềm cần cài đặt
| Công cụ | Phiên bản khuyến nghị | Ghi chú |
| :--- | :--- | :--- |
| **Docker Desktop** | Bản mới nhất | Mở sẵn ở trạng thái `Engine running` |
| **Java (JDK)** | `25 LTS` | Kiểm tra bằng `java -version` |
| **Maven** | `3.9+` | Kiểm tra bằng `mvn -version` |
| **Python** | `3.11` – `3.14` | Kiểm tra bằng `python --version` |
| **Node.js** | `22 LTS` | Kiểm tra bằng `node -v` |
| **FFmpeg** *(tùy chọn)* | Bản mới nhất | Chỉ bắt buộc khi kiểm duyệt video `.mp4` / `.webm` |

### Tải trọng số mô hình AI (tùy chọn nếu muốn chạy AI thật)
Truy cập thư mục Google Drive chung:
**https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8**

Tải 2 tệp trong thư mục `models/` và chép vào đúng đường dẫn:
```text
aegischat/ai-service/models/model_v1.0.onnx   (16,82 MB)
aegischat/ai-service/models/model_v1.0.pth    (17,07 MB)
```
> *Không cần tải `aegis_dataset.zip` nếu chỉ chạy ứng dụng để trải nghiệm/chấm bài. Bộ zip ảnh chỉ dùng khi muốn kiểm tra hoặc huấn luyện lại dữ liệu.*

---

## 2. Khởi chạy hệ thống (khoảng 5 phút)

Mở **Windows PowerShell** tại thư mục `aegischat/` (nơi có file `docker-compose.yml`).

### Bước 1: Bật 5 dịch vụ nền trong Docker
```powershell
.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```
Lệnh trên tự động tạo file `.env` từ `.env.example` (nếu chưa có), khởi chạy **PostgreSQL**, **MongoDB**, **Redis**, **MinIO**, **RabbitMQ**, nạp sẵn bảng dữ liệu và **8 tài khoản demo**.

### Bước 2: Chọn chế độ chạy AI trong file `.env`
Mở file `aegischat/.env` bằng trình soạn thảo văn bản:

- **Chạy AI thật (khuyến nghị khi đã chép 2 file model ở Mục 1):** tìm dòng `AI_INFERENCE_MODE` và đổi thành:
  ```env
  AI_INFERENCE_MODE=onnx
  ```
- **Chạy nhanh không cần file model (chế độ giả lập):** giữ nguyên mặc định:
  ```env
  AI_INFERENCE_MODE=mock
  ```

*(Tùy chọn nâng cao — không bắt buộc khi chấm bằng tài khoản demo)*:
- Muốn test gửi **OTP email** khi đăng ký mới: điền `SMTP_USERNAME`, `SMTP_PASSWORD` (mật khẩu ứng dụng Gmail 16 ký tự) và `SMTP_FROM`.
- Muốn test **Đăng nhập bằng Google**: điền cùng một OAuth 2.0 Web Client ID vào cả `GOOGLE_CLIENT_ID` và `VITE_GOOGLE_CLIENT_ID`.

### Bước 3: Mở 3 cửa sổ PowerShell riêng để chạy ứng dụng

**Cửa sổ 1 — Backend (Spring Boot, cổng `8088`):**
```powershell
cd backend
mvn spring-boot:run
```

**Cửa sổ 2 — AI Service (FastAPI, cổng `8090`):**
```powershell
cd ai-service
# Chỉ cần chạy 2 dòng tạo venv + cài gói ở lần đầu tiên
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Khởi chạy dịch vụ AI
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090
```

**Cửa sổ 3 — Frontend (React + Vite, cổng `5174`):**
```powershell
cd frontend
# Chỉ cần chạy npm install ở lần đầu tiên
npm install
npm run dev
```

### Bước 4: Kiểm tra hệ thống đã sẵn sàng
- Mở trình duyệt truy cập giao diện: **http://localhost:5174**
- Kiểm tra nhanh sức khỏe dịch vụ AI: **http://localhost:8090/health**
  - Nếu đã bật AI thật sẽ thấy `"mode": "onnx"` và `"modelVersion": "v1.0.0"`.
- *(Tùy chọn)* Trang quản trị phụ:
  - MinIO Console: `http://localhost:19001` (`aegis_minio_admin` / `aegis_minio_secret_change_me`)
  - RabbitMQ UI: `http://localhost:25673` (`aegis_rmq` / `aegis_rmq_pass_change_me`)

---

## 3. Danh sách 8 tài khoản Demo

Tất cả tài khoản đều dùng chung mật khẩu: **`Aegis@2026`**

| Username | Vai trò | Nhóm tuổi | Lá chắn | Uy tín / Trạng thái | Gợi ý dùng để test |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `superadmin` | `SUPER_ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Toàn quyền Cổng quản trị + Tab Mô hình AI & Nhật ký |
| `admin` | `ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Duyệt phiếu Grad-CAM & quản lý người dùng |
| `hai` | `USER` | `ADULT` | `ON` | `96` / `GOOD` | Chat thường, bật/tắt lá chắn, khiếu nại |
| `tam` | `USER` | `ADULT` | `ON` | `98` / `GOOD` | Nhắn tin nhóm / đối chứng hiển thị |
| `nam` | `USER` | `ADULT` | `ON` | `94` / `GOOD` | Nhắn tin nhóm / test gửi video |
| `kid_demo` | `USER` | `MINOR` | `LOCKED_STRICT` | `100` / `GOOD` | Xem cơ chế ẩn cứng nội dung nhạy cảm `< 18` tuổi |
| `linh_ngo` | `USER` | `ADULT` | `ON` | `90` / `GOOD` | Tài khoản thành viên phổ thông |
| `spam_demo` | `USER` | `ADULT` | `ON` | `42` / `MONITORED` | Xem cơ chế tiền kiểm `PREMOD_HOLD` |

---

## 4. Kịch bản trải nghiệm nhanh 5 phút

1. **Nhắn tin & phân tầng hiển thị theo độ tuổi (~2 phút):**
   - Mở trình duyệt bình thường đăng nhập **`hai`** (`ADULT`), gửi tin nhắn văn bản và ảnh bất kỳ vào phòng nhóm.
   - Mở thêm 1 cửa sổ ẩn danh đăng nhập **`kid_demo`** (`MINOR`): vào **Cài đặt An toàn nội dung** ở cột trái sẽ thấy lá chắn bị khóa cứng, và mọi ảnh bị đánh dấu mờ/chặn đều bị máy chủ ẩn hoàn toàn đường dẫn (`mediaUrl = null`).
   - Quay lại tài khoản `hai`, bấm nút **Khiếu nại** dưới ảnh bị làm mờ/chặn để đẩy phiếu sang hàng chờ Admin.

2. **Kiểm tra tiền kiểm người gửi uy tín thấp (~1 phút):**
   - Đăng nhập **`spam_demo`** (`trust_score = 42`, trạng thái `MONITORED`) rồi gửi 1 ảnh. Tin ảnh sẽ được giữ lại kiểm tra trước khi phát tới người nhận nếu AI nghi ngờ (`PREMOD_HOLD`).

3. **Duyệt phiếu hậu kiểm & soi Grad-CAM (~1 phút):**
   - Đăng nhập **`admin`** → mở **Cổng quản trị** → tab **Duyệt nội dung**.
   - Chọn 1 phiếu (ví dụ phiếu `#6666-0001`), bấm **Nhận xử lý phiếu này**, đối sánh **Ảnh gốc ↔ Grad-CAM** (bấm vào ảnh để phóng to), xem biểu đồ xác suất 4 lớp.
   - Có thể bấm **Hủy nhận xử lý** để trả phiếu về hàng chờ, hoặc chọn kết luận **Duyệt an toàn / Xác nhận vi phạm**.

4. **Quản trị người dùng & Mô hình AI (~1 phút):**
   - Đăng nhập **`superadmin`** → tab **Quản lý người dùng** để xem danh sách phân trang, nhãn `Trẻ em`, thanh Điểm Uy Tín và thao tác khóa/điều chỉnh điểm.
   - Chuyển sang tab **Mô hình AI** để xem `Macro-F1`, chuyển đổi **Ma trận nhầm lẫn 4×4**, thanh trượt ngưỡng (`0,45` / `0,80`), khu vực tải ảnh mẫu thủ công **`ADMIN_UPLOAD`** (tối thiểu `10` mẫu sẵn sàng để chạy `Live Head-Retrain`) và tab **Nhật ký kiểm toán**.

---

## 5. Cách tắt và dọn dẹp môi trường

```powershell
# Tắt 3 cửa sổ PowerShell (Backend / AI / Frontend) bằng Ctrl + C

# Tắt 5 dịch vụ Docker nhưng GIỮ nguyên dữ liệu đã test
.\scripts\dev.ps1 down

# Chỉ dùng khi muốn xóa sạch toàn bộ dữ liệu và nạp lại 8 tài khoản demo ban đầu
.\scripts\dev.ps1 reset
```

---

## 6. Xử lý một số lỗi thường gặp

| Hiện tượng | Cách khắc phục |
| :--- | :--- |
| `Docker Desktop chua chay` | Mở Docker Desktop, chờ đèn xanh `Engine running` rồi chạy lại `.\scripts\dev.ps1 up`. |
| `http://localhost:8090/health` vẫn báo `"mode": "mock"` | Kiểm tra lại 2 file `.onnx` và `.pth` đã nằm đúng trong `ai-service/models/`, sửa `AI_INFERENCE_MODE=onnx` trong `.env`, rồi khởi động lại cửa sổ AI Service. |
| Lỗi báo trùng cổng (`port already in use`) | AegisChat đã dùng cổng riêng (`5174`, `8088`, `8090`, `15432–25673`). Kiểm tra xem có phiên cũ của chính dự án đang chạy chưa và tắt đi. |
| Gửi video `.mp4` báo lỗi không đọc được thời lượng | Máy chưa cài `ffmpeg` / `ffprobe` trong `PATH`. Cài FFmpeg (hoặc dùng `winget install Gyan.FFmpeg`) rồi mở lại cửa sổ terminal. |
| Đăng nhập Google báo lỗi origin không hợp lệ | Do tên miền/cổng đang mở chưa khai báo trong Google Cloud Console (Authorized JavaScript origins). Với mục đích chấm bài, có thể dùng 8 tài khoản demo có sẵn mà không cần cấu hình Google. |
