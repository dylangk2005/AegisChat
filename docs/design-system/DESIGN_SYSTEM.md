# AegisChat v2.1 — Design System ("Aegis Sapphire + Floating Islands")

> **Bắt buộc:** Mọi thành viên (**Hải, Tâm, Nam**) và AI Agent phải đọc tài liệu này, mở xem [design-preview.html](./design-preview.html) và kiểm tra 4 ảnh thật trong [`references/`](./references/README.md) trước khi viết bất kỳ component React/Tailwind nào.

---

## 1. Nhận diện Thương hiệu & Tech Stack
- **Logo Chính thức (Kiểu A — Chat-Shield Monogram):**
  - Icon: [`logo.svg`](./logo.svg) (Khiên bo tròn khuyết đuôi bong bóng chat + chữ `A` lá chắn trên nền `#2563EB`).
  - Wordmark: [`logo-wordmark.svg`](./logo-wordmark.svg) (`Aegis` `#050505` + `Chat` `#2563EB`, tagline `Talk Freely. Stay Safe.`).
  - Đặt logo trong đầu menu `☰`, màn hình Đăng nhập/Đăng ký (`logo-wordmark.svg`), trang Quản trị AI và dùng `logo.svg` làm Favicon.
- **UI Primitives:** `shadcn/ui` (`frontend/src/components/ui/`): `Button`, `Input`, `Dialog`, `Badge`, `Card`, `Table`, `Tabs`, `Switch`, `Tooltip`, `Avatar`, `ScrollArea`, `Separator`, `Alert`.
- **Styling & Chuyển động:** `TailwindCSS` + CSS Variables đồng bộ toàn app theo kiến trúc **Floating Islands trên nền Wallpaper toàn màn hình** (tham khảo Telegram Web K nhưng mang bản sắc riêng **Aegis Sapphire** + hỗ trợ **Light `Aegis Ice`** & **Dark `Aegis Midnight`**), dùng easing mượt `cubic-bezier(0.22, 1, 0.36, 1)`.
- **Icons:** **`Lucide React`** duy nhất (`strokeWidth={1.75}` hoặc `2`). Tuyệt đối **không** dùng emoji (`🔥`, `🛡️`, `⚠️`, `✅`) làm icon trong giao diện.
- **Charts:** **`Recharts`** cho biểu đồ xác suất 4 lớp (`BarChart`) và tiến hóa `Macro-F1` `v1.0 → v1.1` (`BarChart`/`LineChart`).
- **Typography:** **`Be Vietnam Pro`** (ưu tiên số 1 cho dấu tiếng Việt chuẩn) + **`Inter`**; dùng **`JetBrains Mono`** / `ui-monospace` cho hash `SHA-256`, `trust_score`, timestamp, `Macro-F1` và mã Ticket.

---

## 2. Bảng màu Thương hiệu — **Aegis Sapphire + Dual Mode (`Aegis Ice` / `Aegis Midnight`)**

Kết hợp **Aegis Sapphire (`#2563EB`)** đồng nhất trên Chat, Bạn bè, Cài đặt và Cổng Quản trị AI, cùng hai chế độ nền **Floating Islands**:
- **Light (`Aegis Ice`):** Nền wallpaper `#DCE8F8` phủ họa tiết *Aegis Shield SVG*, Đảo nổi `#FFFFFF` (`rounded-[18px]`, `border: 1px solid #E2E8F0`), bong bóng đối phương `#FFFFFF`, pill tìm kiếm `#F1F5F9`.
- **Dark (`Aegis Midnight`):** Nền wallpaper `#0B1120` phủ họa tiết *Aegis Shield SVG*, Đảo nổi `#111827` (`border: 1px solid #1E293B`), bong bóng đối phương `#1E293B`, pill tìm kiếm `#1E293B`, phòng đang chọn `#2563EB` chữ trắng.

| Token | Light (`Aegis Ice`) | Dark (`Aegis Midnight`) | Mục đích sử dụng |
| :--- | :---: | :---: | :--- |
| `--brand-primary` | `#2563EB` | `#2563EB` | Phòng đang chọn, bong bóng chat mình, nút hành động chính, biểu đồ chính |
| `--brand-hover` | `#1D4ED8` | `#3B82F6` | Trạng thái hover của nút chính |
| `--brand-tint` | `#EFF6FF` | `#1E293B` | Mục menu hover, nền nhấn nhẹ |
| `--brand-tint-text` | `#1E40AF` | `#93C5FD` | Chữ trên nền `--brand-tint` |
| `--bg-wallpaper` | `#DCE8F8` | `#0B1120` | Nền tràn viền `100vw × 100vh` phía sau 3 Đảo nổi |
| `--bg-island` | `#FFFFFF` | `#111827` | Nền Đảo Trái, Đảo Phải, Floating Header, Floating Composer, Cổng Quản trị |
| `--bg-surface` | `#F1F5F9` | `#1E293B` | Ô tìm kiếm pill, nút phụ, khung `MINOR` khóa cứng, thẻ chi tiết |
| `--border-hairline` | `#E2E8F0` | `#1E293B` | Viền `1px solid` quanh đảo, ngăn cách bảng & card |
| `--text-primary` | `#0F172A` | `#F8FAFC` | Tiêu đề, nội dung tin nhắn, tên người dùng |
| `--text-secondary` | `#64748B` | `#94A3B8` | Nhãn phụ, thời gian, mô tả |
| `--status-safe` | `#15803D` | `#22C55E` | Trạng thái `SAFE` / `APPROVE_SAFE` / `DEPLOYED` |
| `--status-warning` | `#B45309` | `#F59E0B` | Trạng thái `BLURRED` / `PREMOD_HOLD` / `UNCERTAIN_AUTO_FLAG` |
| `--status-danger` | `#DC2626` | `#EF4444` | Badge số chưa đọc (chữ trắng `#FFFFFF`), `BLOCKED` / `CONFIRM_VIOLATION` / chấm đỏ Timeline |

### CSS Variables chuẩn (`frontend/src/index.css`)
```css
:root {
  --background: 214 68% 92%;       /* #DCE8F8 Aegis Ice Wallpaper */
  --foreground: 222 47% 11%;       /* #0F172A */
  --card: 0 0% 100%;               /* #FFFFFF Island */
  --card-foreground: 222 47% 11%;
  --muted: 210 40% 96%;            /* #F1F5F9 */
  --muted-foreground: 215 16% 47%; /* #64748B */
  --border: 214 32% 91%;           /* #E2E8F0 */
  --primary: 221 83% 53%;          /* #2563EB */
  --primary-foreground: 0 0% 100%;
  --accent: 214 100% 97%;          /* #EFF6FF */
  --accent-foreground: 224 76% 40%;/* #1E40AF */
  --radius: 1.125rem;              /* 18px Island */
}

.dark {
  --background: 222 47% 8%;        /* #0B1120 Aegis Midnight Wallpaper */
  --foreground: 210 40% 98%;       /* #F8FAFC */
  --card: 221 39% 11%;             /* #111827 Island */
  --card-foreground: 210 40% 98%;
  --muted: 217 33% 17%;            /* #1E293B */
  --muted-foreground: 215 20% 65%; /* #94A3B8 */
  --border: 217 33% 17%;           /* #1E293B */
  --accent: 217 33% 17%;
  --accent-foreground: 213 94% 78%;
}
```

---

## 3. Danh sách Luật Cấm ("Anti AI-Slop")

1. **CẤM** nền tối kiểu cyberpunk/neon hoặc gradient tím-xanh (`bg-gradient-to-r from-purple-500 to-cyan-500`).
2. **CẤM** glassmorphism trang trí lòe loẹt (chỉ dùng `backdrop-blur-md` trên lớp phủ tối trung tính `bg-slate-900/75` cho đúng trạng thái làm mờ ảnh nhạy cảm `BLURRED` kiểu X/Twitter).
3. **CẤM** dùng emoji (`🛡️`, `🔥`, `🚫`, `✅`) thay cho icon UI; mọi icon phải import từ `lucide-react`.
4. **CẤM** nhồi nhiều card đổ bóng sặc sỡ (`shadow-xl`, `shadow-colored`) hoặc bo góc quá mức bên trong Workspace.
5. **CẤM** render thẻ `<img>` hoặc `<video>` khi `mediaUrl === null` (tài khoản `MINOR` với nội dung non-`SAFE`, hoặc mọi tài khoản với `BLOCKED`), và **CẤM** gắn nút "Mở khóa / Xem ảnh" cho tài khoản `MINOR`.

---

## 4. Đặc tả App Shell & 5 Màn hình Chuẩn

### 4.0. Kiến trúc Điều hướng — Floating Islands + Push/Pop Drawer (`0` Thanh ngoài cùng)
Toàn bộ màn hình `100vw × 100vh` được phủ **Aegis Shield Wallpaper** (Light `Aegis Ice #DCE8F8` hoặc Dark `Aegis Midnight #0B1120` bật/tắt ngay trong menu `☰`). Ba khối chức năng nổi lên trên dạng **Đảo bo góc `18px`** có đổ bóng nhẹ — **không thanh Top Bar, không thanh dọc ngoài cùng**.
- **Menu `☰` (Spring Pop `220ms` ở góc trên trái Đảo Trái):** Hồ sơ cá nhân (`Nguyễn Hải` / `@hai` + chấm xanh) · `Bạn bè & Lời mời` (badge đỏ) · `Tin nhắn đang chờ` (badge đỏ) · `Đoạn chat đã lưu trữ` · `Cài đặt` · `Quản trị hệ thống` *(mở cổng toàn màn hình riêng)* · Công tắc **Chế độ tối** · Công tắc **Xem thử tài khoản trẻ em**.
- **Hiệu ứng trượt tại chỗ (`280–320ms cubic-bezier(0.22, 1, 0.36, 1)`):** Chọn *Bạn bè*, *Cài đặt & Hồ sơ*, *Tin nhắn đang chờ*... sẽ trượt ngăn kéo ngang mượt ngay bên trong Đảo Trái (giữ nguyên khung chat đang mở ở giữa).

### 4.1. Màn hình 1 — Chats (3 Đảo Nổi + Header & Composer Viên Thuốc)
- **Đảo Trái (`332px`, `rounded-[18px]`):**
  - Hàng đầu: nút **`☰`** (chấm đỏ khi có thông báo) + ô tìm kiếm pill; 3 tab gạch chân (`Tất cả` | `Chưa đọc` | `Nhóm`).
  - Hội thoại đang chọn tô nền **`#2563EB` chữ trắng** nổi bật; nhóm chưa có ảnh dùng **`GroupAvatar`** `2×2` (`4` avatar cho nhóm `3–4` người, `3` avatar + ô số lượng cho nhóm `≥ 5` người); số tin chưa đọc nền đỏ `#DC2626` chữ trắng `#FFFFFF`.
  - **Nút nổi tròn FAB `✎` góc dưới phải:** Mở card **`Tin nhắn mới`** (`Đến:` + `Danh bạ của bạn`) ngay giữa màn hình.
- **Khung Chat giữa (`max-w-[740px]`, căn giữa trên nền Wallpaper):**
  - **Floating Pill Header (`rounded-[26px]`):** Avatar (`GroupAvatar` hoặc đơn) + Tên phòng + trạng thái hoạt động (`Đang hoạt động` — **ẩn số thành viên**); nút tròn **`(i)`** đặc kiểu Messenger bật/tắt Đảo Phải (bấm thẳng lên header cũng trượt đóng/mở Đảo Phải).
  - **Luồng tin nhắn:** Bong bóng đối phương `#FFFFFF` (Light) / `#1E293B` (Dark), bong bóng mình `--room-theme` (`#2563EB`), hiệu ứng `pop-in` khi gửi tin mới, mốc giờ dạng pill căn giữa, nút nổi tròn `↓` cuộn xuống đáy.
  - **Floating Pill Composer (`rounded-[26px]`):** Nút kẹp giấy Đính kèm (`Paperclip`) bật menu nổi spring pop (`Ảnh hoặc Video` đi qua AI Vision • `Tài liệu` PDF/DOCX/ZIP lưu thẳng MinIO) kèm dải xem trước tệp phía trên ô nhập, tách rời với **nút tròn Gửi (`46px`)** bên phải.
- **Đảo Phải (`320px`, `rounded-[18px]`, trượt spring `320ms` từ mép phải — tự phân biệt `Group Info` vs `User Info`, dùng thanh pill tab trượt ngang `.pill-tabs` + ngăn kéo trượt `Tùy chỉnh` mở từ nút cây bút góc trên phải):**
  - *Phòng Nhóm (`Group Info`):* Nút cây bút **`✎`** góc trên phải trượt sang ngăn kéo `Tùy chỉnh` (*Đổi tên, Đổi ảnh nhóm, 5 preset Đổi chủ đề nền & đoạn chat, Biệt danh*) • `GroupAvatar` `74px` + 3 ô hành động nhanh (`Thông báo` bật/tắt `Đã tắt`, `Tìm kiếm`, `Rời nhóm`) + 4 pill tabs trượt ngang (`Thành viên` có badge `Chủ phòng` & nút tròn nổi `+` • `Phương tiện` lọc `Tất cả | Ảnh | Video` chia theo Tháng và chỉ hiện media `SAFE` • `Tệp` chia theo tháng • `Liên kết` chia theo tháng).
  - *Phòng 1-1 (`User Info`):* Nút **`✎`** mở `Tùy chỉnh` (chủ đề & biệt danh) • Avatar đơn `74px` + `Đang hoạt động` + 3 ô hành động nhanh (`Thông báo`, `Tìm kiếm`, `Lưu trữ`) + thẻ `@username` kèm nút `Hạn chế` / `Chặn` + 3 pill tabs trượt ngang (`Phương tiện` lọc `Tất cả | Ảnh | Video` • `Tệp` • `Liên kết`).

### 4.2. Màn hình 2 — Khung Ảnh / Video (`MINOR` vs `ADULT`) & Lý do Thân thiện

> **Nguyên tắc hiển thị phía User:** Trong khung chat của người dùng bình thường, **KHÔNG** hiển thị `%` xác suất, tên enum tiếng Anh (`Fighting_Assault`) hay thông số kỹ thuật (`Grid Diff`, `S_viol`); chỉ hiển thị **lý do bằng tiếng Việt tự nhiên**. Toàn bộ thông số kỹ thuật chỉ hiển thị ở màn hình **Admin / Super Admin**.

- **Bảng ánh xạ lý do hiển thị phía User:**
  - `Blood_Gore` → *"Bị ẩn vì có thể chứa cảnh máu me hoặc thương tích."*
  - `Weapon_Threat` → *"Bị ẩn vì có thể chứa hình ảnh vũ khí hoặc đe dọa."*
  - `Fighting_Assault` → *"Bị ẩn vì có thể chứa cảnh xô xát hoặc bạo lực."*

| Chế độ Người nhận | Trạng thái hiển thị | Quy tắc render bắt buộc |
| :--- | :--- | :--- |
| **`MINOR` (`LOCKED_STRICT`)** | **Ẩn hoàn toàn** (`mediaUrl === null`) | Khung `#F1F5F9` viền `#E2E8F0`, icon `ShieldOff` (`#64748B`), tiêu đề *"Ảnh/Video này đã bị ẩn"* + lý do tiếng Việt gọn (*"Bị ẩn vì có thể chứa..."* — không hiện cụm *"dưới 18 tuổi"*). **Không `<img>`/`<video>`, không nút mở.** |
| **`ADULT` (`Shield = ON`)** | **Làm mờ / Che kín `BLURRED`** *(Kiểu X/Twitter)* | Cả **Ảnh** và **Video** đều mặc định bị che bởi lớp phủ `bg-slate-900/75 backdrop-blur-md`: icon `EyeOff`, badge **`Ảnh bị ẩn`** / **`Video bị ẩn`** (+ thời lượng nếu là Video), 1 câu lý do tiếng Việt, link nhỏ **"Báo cáo nhầm"** (trái) và nút pill **"Xem ảnh"** / **"Xem video"** (phải). Sau khi bấm xem, chỉ hiện ảnh/trình phát video sạch sẽ kèm nút nhỏ **"Ẩn lại"** ở góc trên phải (**không** gắn thanh đoạn nghi ngờ ở chat user). |
| **`ADULT` (`Shield = OFF`)** | **Xem bình thường** (nếu dưới ngưỡng client) | Hiển thị ảnh/video bình thường kèm tùy chọn báo cáo nhầm. |
| **Mọi tài khoản khi `BLOCKED`** | **Chặn tuyệt đối** (`mediaUrl === null`) | Khung nền `#FEE2E2` viền `#FCA5A5`, icon `Ban` (`#DC2626`), hiển thị lý do bị chặn; người gửi thấy nút **"Khiếu nại"**. |

### 4.3. Màn hình 3 — Ngăn kéo Bạn bè & Lời mời (Trượt ngang trong Đảo Trái)
- **Mở mượt mà tại chỗ (`pushLeftPane('friends')`):** Từ menu `☰` → `Bạn bè & Lời mời`, ngăn kéo trượt từ phải sang (`280ms cubic-bezier(0.22, 1, 0.36, 1)`) thay thế nội dung Đảo Trái mà vẫn giữ nguyên khung chat đang mở ở giữa; nút **`←`** góc trên trái trả về danh sách chat ngay lập tức (`popLeftPane()`).
- **Thành phần bên trong Đảo Trái (`332px`):**
  - Header: nút **`←`**, tiêu đề `Bạn bè`, và nút `+` thêm bạn mới.
  - 3 tab pill gọn: **`Lời mời`** (badge đỏ chữ trắng số `PENDING`) | **`Bạn bè`** | **`Tìm mới`**.
  - *Lời mời kết bạn:* Danh sách thẻ gọn với Avatar đơn tối giản, tên + `@username` + bạn chung, 2 nút ngang **`Xác nhận`** (`#2563EB`, tự mở phòng `DIRECT` ở khung chat giữa) và **`Xóa`**.
  - *Tất cả bạn bè:* Ô tìm kiếm nhanh + danh sách bạn bè kèm chấm xanh hoạt động, nút **`Nhắn tin`** (`whitespace-nowrap shrink-0`, mở thẳng phòng `DIRECT` mà không đóng ngữ cảnh) (**không** gắn nhãn `ADULT`/`MINOR` hay `< 18 tuổi`).
  - *Tìm bạn mới:* Ô tìm kiếm theo tên/`@username` (ẩn email & ngày sinh) + nút **`Thêm bạn`** chuyển trạng thái thành **`Đã gửi`**.

### 4.4. Màn hình 4 — Cổng Quản trị Hệ thống (Floating Islands + 4 Phân khu Thực tế)
- **Kiến trúc Floating Islands đồng nhất với Chat (`#portal-overlay`, mở trượt mượt từ `Quản trị hệ thống` trong `☰`, hỗ trợ `Esc` để đóng):** Đặt trên cùng nền Aegis Wallpaper; **Sidebar trái (`236px`, `rounded-[18px]`)** và **Vùng nội dung chính (`rounded-[18px]`)** là 2 đảo nổi song song, gồm 4 mục (`Duyệt nội dung`, `Người dùng`, `Mô hình AI`, `Nhật ký hoạt động`) và nút **`← Quay lại đoạn chat`**. Mọi nút hành động chính dùng chung chuẩn `36px` (`rounded-[10px]`), nút trong bảng dùng chuẩn `30px` (`rounded-[8px]`).
- **Tab 1 — `Duyệt nội dung` (chia 2 cột Trái–Phải Master-Detail):**
  - *Cột trái (`356px`):* Tiêu đề **`Hàng chờ duyệt`** kèm badge tổng số, ô tìm kiếm, chip lọc (`Tất cả | AI phân vân | Khiếu nại | Tạm giữ`), thẻ phiếu có nhãn **`Bạn đang xử lý`** khi đã nhận, và **phân trang số gọn (`< 1 2 3 … 16 >`)** đồng bộ với bảng *Người dùng* & *Nhật ký hoạt động*.
  - *Cột phải:* Tiêu đề phiếu kèm trạng thái nhận xử lý (**`Chưa có người nhận`** / **`Bạn đang xử lý`**), thanh thông tin 3 cột có icon (**`Người gửi | Đoạn chat | Thời gian gửi`**), đối sánh **Nội dung gốc ↔ Vùng AI chú ý (Grad-CAM)** (khi chọn phiếu Video, **`VideoTimelinePanel.tsx`** hiển thị cả thanh chấm đỏ lẫn các chip mốc giây dễ bấm để tua `<video>` và đổi ảnh Grad-CAM tương ứng), thanh phân bố 4 lớp tiếng Việt, và khung **`Quyết định của bạn`** khóa tạm bằng lớp phủ **`Nhận xử lý phiếu này`**; bấm **`Duyệt an toàn (Hoàn điểm)`** tự áp nhãn `Safe` và tự động chuyển sang phiếu chờ kế tiếp.
- **Tab 2 — `Người dùng`:** Tìm kiếm + chip lọc (`Tất cả | Cần chú ý | Trẻ em | Kiểm duyệt viên | Đang bị khóa`) + bảng 5 cột cân đối (`Người dùng` kèm avatar & nhãn `Trẻ em` nếu dưới 18 tuổi, `Vai trò`, thanh `Độ tin cậy`, `Trạng thái` thống nhất: *Hoạt động / Đang giám sát / Hạn chế gửi ảnh / Đang bị khóa*, và 1 nút **`Quản lý`** đồng nhất) + phân trang số (`< 1 2 3 … 35 >`). Bấm **`Quản lý`** mở **Ngăn kéo trượt ngữ cảnh từ bên phải** (nếu đang bị khóa hiển thị nổi bật khối Mở khóa ở đầu; nếu đang hoạt động có preset điểm uy tín nhanh + slider, hoặc khóa tài khoản theo thời hạn & lý do).

### 4.5. Màn hình 5 — Mô hình AI & Nhật ký Hoạt động (`SUPER_ADMIN`)
- **`Mô hình AI`:** 4 KPI cards đồng chiều cao (`Phiên bản đang dùng`, `Độ chính xác Macro-F1`, `Tỷ lệ chặn nhầm`, `Mẫu mới chờ học`) + nút **`Huấn luyện cập nhật AI`** (mở hộp thoại xác nhận xem trước số mẫu mới & version tag), biểu đồ `Recharts` qua các phiên bản, bảng lịch sử phiên bản kèm nút **`Khôi phục`** (có hộp thoại xác nhận 1 bước), và thẻ **`Ngưỡng kiểm duyệt tự động`** dùng **3 preset 1-click (`Nới lỏng | Cân bằng | Nghiêm ngặt`) + thanh phân vùng 3 màu + slider ràng buộc (`Làm mờ < Chặn`)** và mục thu gọn cho tham số nâng cao (`Entropy` / `Margin`).
- **`Nhật ký hoạt động`:** Bảng nhật ký có ô tìm kiếm nhanh + phân trang số, ghi lại các thao tác duyệt phiếu, điều chỉnh điểm và cập nhật mô hình bằng badge và câu tiếng Việt dễ đọc.

### 4.6. Màn hình 6 — Ngăn kéo Cài đặt 2 tầng (Trượt ngang trong Đảo Trái)
- **Tầng 1 — Menu `Cài đặt` chính (kiểu Telegram Web K, mở khi bấm tên tài khoản hoặc `Cài đặt` trong `☰`):**
  - **Hero đầu trang căn giữa:** Avatar `76px` + Tên hiển thị + `@username` + nút `✎` sửa nhanh hồ sơ.
  - **5 mục phân nhóm có icon màu bo tròn + mũi tên `›` (bấm vào trượt ngang mượt `280ms` sang trang con `pushSettingsSub` / `popSettingsSub` — dùng ngôn ngữ tiếng Việt tự nhiên phía người dùng, không lộ mã kỹ thuật):**
    1. **`Hồ sơ cá nhân`:** Đổi ảnh đại diện (qua AI kiểm duyệt phía server), chỉnh tên hiển thị + nút **`Lưu thay đổi`** full ngang, hiển thị dạng dòng thông tin tĩnh đối với `Tên người dùng`, `Email`, `Ngày sinh`, và thẻ **`Bảo mật → Đổi mật khẩu`** trượt sang form 3 ô riêng (`pushPasswordSub`).
    2. **`An toàn nội dung`:** Công tắc **Lọc nội dung nhạy cảm** (`Đang bật` / `Đang tắt`) + hàng bấm **`Trạng thái tài khoản`** (dòng phụ *Không có hạn chế nào*, badge **`Tốt`** đẩy sang phải) trượt sang trang Tầng 3 hiển thị khối tóm tắt lớn và **Lịch sử gần đây** tách riêng 3 dòng (tiêu đề + badge, nội dung, thời gian chân thẻ). Đối với tài khoản `MINOR`, mục này được **ẩn hoàn toàn khỏi giao diện Cài đặt** *(Backend vẫn khóa cứng `LOCKED_STRICT` & trả `403` nếu gọi API tắt)*.
    3. **`Quyền riêng tư`:** Công tắc **Chặn tin nhắn từ người lạ** (chỉ người đã kết bạn mới nhắn tin được; nếu tắt thì tin nhắn người lạ vào *Tin nhắn đang chờ*) + 2 mục con trượt ngang Tầng 3 (`pushPrivacySub`): **Tài khoản đã hạn chế** (`Bỏ hạn chế`) và **Tài khoản đã chặn** (`Bỏ chặn`).
    4. **`Thông báo & Âm thanh`:** Bật/tắt thông báo tin nhắn mới, âm thanh thông báo và hiển thị nội dung tin nhắn.
    5. **`Giao diện`:** Chuyển đổi **Chế độ tối** và **Chủ đề màu** (Light `Aegis Ice` / Dark `Aegis Midnight` + 5 màu nhấn).

---

## 5. Quy tắc Responsive Bắt buộc (Desktop / Tablet / Mobile)

1. **Màn hình Chat (`Floating Islands`):**
   - **Desktop (`≥ 1200px`):** Hiển thị 3 đảo song song (`Đảo Trái 332px + Khung chat giữa + Đảo Phải 320px`).
   - **Tablet / Cửa sổ chia đôi (`768px – 1199px`):** Đảo Trái co còn `292px`; **Đảo Phải (`Thông tin nhóm / Hồ sơ`) chuyển thành Overlay Drawer trượt từ mép phải kèm backdrop** (mặc định đóng) để không bóp khung chat giữa.
   - **Mobile (`< 768px`):** Điều hướng **1 màn hình tại 1 thời điểm** (mặc định mở Danh sách đoạn chat `100vw`; chọn phòng sẽ trượt toàn màn hình Khung chat có nút `← Quay lại danh sách`; Đảo Phải phủ `100vw` khi bấm mở). Card ảnh/video bị ẩn luôn giữ `max-w-full`.
2. **Cổng Quản trị Hệ thống (`Admin Workspace`):**
   - **Sidebar (`< 1024px`):** Thu gọn thành Topbar phía trên gồm nút `☰` (mở Sidebar dạng Drawer trượt nổi + backdrop) và nút `Quay lại chat`.
   - **Tab `Duyệt nội dung` (`< 1100px`):** Tách 2 bước trên màn hẹp (Hàng chờ `100%` → bấm chọn phiếu trượt sang Chi tiết phiếu `100%` có nút `← Hàng chờ`); dưới `768px` lưới đối sánh ảnh và lưới ngưỡng xếp `1 cột`; dưới `640px` thanh thông tin 3 cột chuyển `1 cột`.
   - **Tất cả bảng dữ liệu (`Người dùng`, `Lịch sử phiên bản`, `Nhật ký hoạt động`):** Bắt buộc bọc trong container cuộn ngang (`.table-scroll` / `overflow-x-auto`) để không bao giờ cắt cột.
   - **Tab `Mô hình AI`:** Lưới KPI dùng `4 cột` (Desktop) → `2 cột` (`< 1024px`) → `1 cột` (`< 640px`); `.split-2` chuyển `1 cột` dưới `1024px`; biểu đồ cột luôn chừa khoảng trống phía trên để nhãn `%` không đè vào tiêu đề card.
