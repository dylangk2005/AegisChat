# Cổng Tài liệu AegisChat

Thư mục `docs/` lưu toàn bộ tài liệu kiến trúc, quy ước giao diện, sổ tay nhóm và ảnh minh họa của dự án **AegisChat**.

Nếu bạn mới tiếp cận dự án hoặc đang chấm bài, hãy bắt đầu từ bảng **Bản đồ tài liệu** dưới đây để chọn đúng tệp cần đọc.

---

## 1. Bản đồ tài liệu

| Nhu cầu đọc | Tài liệu nên mở | Mô tả ngắn |
| :--- | :--- | :--- |
| **Chạy thử ứng dụng lần đầu** | [HUONG_DAN_SU_DUNG.md](../HUONG_DAN_SU_DUNG.md) | Hướng dẫn từng bước từ lúc bật Docker đến kịch bản trải nghiệm 5 phút |
| **Hiểu tổng quan kiến trúc** | [L1-01: Kiến trúc và cổng dịch vụ](./specs/L1-system/01-architecture-and-ports.md) | Cách 8 thành phần phối hợp, cổng chạy riêng và chính sách bảo vệ |
| **Xem cấu trúc cơ sở dữ liệu** | [L1-02: Thiết kế cơ sở dữ liệu](./specs/L1-system/02-database-polyglot.md) | Vai trò của PostgreSQL, MongoDB, Redis, MinIO và cách đồng bộ dữ liệu |
| **Tra cứu API và luồng nhắn tin** | [L1-03: Hợp đồng API, RabbitMQ và WebSocket](./specs/L1-system/03-api-rabbitmq-stomp-contract.md) | Danh sách đường dẫn API, cấu trúc hàng đợi nền và sự kiện thời gian thực |
| **Hiểu quy trình đặc tả 3 cấp** | [Quy chuẩn thư mục Specs](./specs/README.md) | Cách nhóm chia tài liệu thành `L1`, `L2`, `L3` và duyệt thay đổi |
| **Xem quy chuẩn giao diện** | [Design System](./design-system/DESIGN_SYSTEM.md) | Bảng màu, bố cục, biểu tượng và ảnh giao diện tham chiếu |
| **Xem phần việc của từng thành viên** | [Hải](./team/HAI_WORKSPACE.md) · [Tâm](./team/TAM_WORKSPACE.md) · [Nam](./team/NAM_WORKSPACE.md) | Sổ tay tóm tắt thuật toán và phạm vi phụ trách của mỗi người |

Hai thư mục [`specs/L2-features/`](./specs/) và [`specs/L3-tasks/`](./specs/) chứa đặc tả chi tiết và danh sách đầu việc kỹ thuật phục vụ trực tiếp cho nhóm phát triển.

---

## 2. Giải thích nhanh các thuật ngữ thường gặp

Bảng dưới đây giải thích ngắn gọn những khái niệm xuất hiện nhiều trong báo cáo và tài liệu của AegisChat.

| Thuật ngữ | Giải thích dễ hiểu |
| :--- | :--- |
| **Grad-CAM** | Kỹ thuật tô màu nhiệt lên ảnh để chỉ rõ vùng nào khiến AI đưa ra kết quả nghi ngờ, giúp kiểm duyệt viên không phải đoán mò. |
| **ONNX Runtime** | Công cụ chạy mô hình AI đã tối ưu sẵn, giúp phân loại ảnh nhanh hơn gần 6 lần trên CPU thông thường mà không cần card đồ họa. |
| **MobileNetV3-Large** | Kiến trúc mạng AI gọn nhẹ được chọn cho AegisChat vì cân bằng tốt giữa độ chính xác và tốc độ trên máy tính cá nhân. |
| **Điểm Uy Tín** | Thang điểm từ `0` đến `100` gắn với mỗi tài khoản. Điểm càng giảm do vi phạm thì hệ thống càng tự động siết chặt mức lọc. |
| **Lá chắn nội dung** | Chế độ lọc ảnh và video nhạy cảm. Người lớn có thể tự bật hoặc tắt, còn tài khoản dưới 18 tuổi luôn bị khóa bật cố định. |
| **Tiền kiểm** | Cơ chế giữ ảnh lại để AI quét xong trước khi hiển thị cho người nhận, chỉ áp dụng khi người gửi có Điểm Uy Tín thấp. |
| **Học chủ động** | Quy trình đưa những ảnh khó đã được kiểm duyệt viên gán nhãn chuẩn quay lại dạy thêm cho mô hình để giảm dần sai sót. |
| **Hàng đợi nền (RabbitMQ)** | Hệ thống xếp hàng giúp xử lý ảnh và video ở phía sau, tách biệt hoàn toàn để tin nhắn văn bản luôn gửi đi tức thì. |
| **Kiểm duyệt video hai bước** | Cách lướt nhanh các khung hình chính để bỏ qua cảnh tĩnh trước, rồi mới kiểm tra kỹ những đoạn có dấu hiệu bất thường. |
| **Quay lui phiên bản (Rollback)** | Thao tác chuyển nhanh về phiên bản mô hình AI ổn định trước đó nếu đợt cập nhật mới chưa đạt kết quả như mong đợi. |
