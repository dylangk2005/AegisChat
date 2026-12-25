# Bộ Tham chiếu Giao diện Thật (`docs/design-system/references/`)

> Thư mục này chứa **4 ảnh chụp thật** do người dùng chọn lọc từ **`shadcn-admin`** & **X/Twitter Sensitive Media Warning**, kết hợp với trang xem trước tương tác [`../design-preview.html`](../design-preview.html) và bộ Logo [`../logo.svg`](../logo.svg) để làm chuẩn thẩm mỹ cho Bước 6.

---

## 1. Danh sách Tài nguyên Tham chiếu Chuẩn

| Tên file | Nguồn thật | Thể hiện gì cho Agent học theo? |
| :--- | :--- | :--- |
| [`ref-chat-layout.png`](./ref-chat-layout.png) | **`shadcn-admin /chats`** (Light Mode, đã cắt viền trình duyệt) | Cấu trúc App Shell (`Sidebar` trái + `Inbox` tìm kiếm + khung chat thoáng, viền `1px` sắc nét). |
| [`ref-blur-warning.png`](./ref-blur-warning.png) | **X / Twitter Sensitive Content Warning** | Lớp phủ tối bán trong suốt tinh tế (`bg-slate-900/75 backdrop-blur-md`), icon mắt gạch chéo nét mảnh, 1 câu ngắn và nút pill **`Show / Xem ảnh`** gọn gàng ở góc dưới phải. |
| [`ref-admin-dashboard.png`](./ref-admin-dashboard.png) | **`shadcn-admin /tasks`** (Light Mode, đã cắt viền trình duyệt) | Mật độ bảng `Data Table`, thanh lọc `+ Status` / `+ Priority`, badge phẳng cho **Admin Moderation Queue**. |
| [`ref-model-metrics.png`](./ref-model-metrics.png) | **`shadcn-admin` Dashboard** (Light Mode, đã cắt viền trình duyệt) | Hàng 4 thẻ KPI trên cùng, biểu đồ cột tối giản (`Recharts`) và danh sách lịch sử bên dưới cho **Super Admin Model Registry**. |
| [`../design-preview.html`](../design-preview.html) | **AegisChat Custom Preview** *(Mục 4 & Brand Kit)* | Bản ghép đồng bộ bảng màu **Aegis Sapphire (`#2563EB`) + Cool Slate (`#F8FAFC`)**, **Logo SVG (`logo.svg`)**, lớp phủ mờ X-style, Video Timeline chấm đỏ và **Mục 4: Trang Kết bạn (`/friends`)**. |

---

## 2. Quy tắc Sử dụng cho Agent (Antigravity & Claude Code)
1. Đọc [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) để lấy đúng mã màu **Aegis Sapphire** (`#2563EB`, `#EFF6FF`, `#F8FAFC`, `#E2E8F0`, `#0F172A`, `#64748B`).
2. Tham chiếu bố cục từ 4 ảnh `.png` trong thư mục này và [`../design-preview.html`](../design-preview.html) (đặc biệt cho trang `/friends` và lớp phủ mờ kiểu X).
3. Giữ nguyên tỷ lệ khoảng trắng, viền mảnh `1px` của `shadcn-admin` — tuyệt đối không biến tấu sang dark neon hay gradient lòe loẹt.
