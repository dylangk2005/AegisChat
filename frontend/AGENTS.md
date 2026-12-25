# AegisChat — Frontend Agent Rules (`frontend/`)

> Kế thừa toàn bộ quy tắc tại `../AGENTS.md`. File này khóa chi tiết kỹ thuật cho **React + Vite + TypeScript + TailwindCSS + `shadcn/ui`**.

## 1. Stack & Thẩm mỹ Bắt buộc ("Anti AI-Slop")
- **Runtime:** Node.js 22 LTS, Vite dev server cổng `5174`.
- **Thư viện bắt buộc:** `shadcn/ui`, `TailwindCSS`, `Lucide React` (icon nét mảnh đồng nhất), `Recharts` (biểu đồ F1 & xác suất 4 lớp), `@stomp/stompjs`, `sockjs-client`.
- **Bắt buộc trước khi viết UI:** Đọc `../docs/design-system/DESIGN_SYSTEM.md`, xem [`../docs/design-system/design-preview.html`](../docs/design-system/design-preview.html) và 4 ảnh mẫu thật trong `../docs/design-system/references/`. Dùng bộ logo chính thức `../docs/design-system/logo.svg` & `logo-wordmark.svg`.
- **Quy tắc chống giao diện "mùi AI" (Aegis Sapphire + Floating Islands):**
  - Toàn bộ `/chats` dùng kiến trúc **Floating Islands trên nền Aegis Shield Wallpaper toàn màn hình `100vw × 100vh`** (hỗ trợ cả Light `Aegis Ice #DCE8F8` và Dark `Aegis Midnight #0B1120`, chuyển động trượt `cubic-bezier(0.22, 1, 0.36, 1)`): Đảo Trái (`332px`, `rounded-[18px]`) có ngăn kéo trượt tại chỗ cho *Bạn bè*, *Cài đặt & Hồ sơ*, *Thư mục con* + menu `☰` + FAB `✎`; Khung chat giữa có **Header & Composer viên thuốc (`rounded-[26px]`)** nổi trên wallpaper; Đảo Phải (`320px`) trượt mượt tự phân biệt `Group Info` vs `User Info`. Khu vực Quản trị AI (`ADMIN`/`SUPER_ADMIN`) mở cổng overlay riêng có nút `← Quay lại Đoạn chat`.
  - Màu thương hiệu **Aegis Sapphire:** `#2563EB` (hover `#1D4ED8`, active tint `#EFF6FF` / chữ `#1E40AF`); màu trạng thái: `Safe` `#15803D`, `Blurred/Warning` `#B45309`, `Badge chưa đọc / Blocked / Timeline` `#DC2626`.
  - Lớp phủ `BLURRED` cho `ADULT` làm theo phong cách X/Twitter (`bg-slate-900/75 backdrop-blur-md`, icon `EyeOff`, nút pill `Xem ảnh` + `Báo cáo nhầm`).
  - **CẤM:** Nền tối gradient tím/xanh neon, nền gradient pastel ở đầu thẻ bạn bè, hộp lồng khung nhiều lớp, glassmorphism lòe loẹt, emoji thay icon UI, nhồi card đổ bóng sặc sỡ.
  - Font: `Be Vietnam Pro` / `Inter` (hỗ trợ đầy đủ dấu tiếng Việt) + `JetBrains Mono` cho số liệu/mã hash.

## 2. Quy tắc Hiển thị An toàn (`MINOR` vs `ADULT`)
- **Tài khoản `MINOR`:** Khi tin nhắn là `BLURRED`, `BLOCKED`, `PENDING`, `PREMOD_HOLD`, chỉ render khung thông báo đã ẩn nội dung; **TUYỆT ĐỐI KHÔNG** có nút "Xem ảnh" / "Mở khóa" và không render thẻ `<img>`/`<video>` khi `mediaUrl === null`.
- **Tài khoản `ADULT`:**
  - `SAFE`: hiển thị bình thường.
  - `BLURRED` (khi `personal_shield = ON`): làm mờ lớp phủ kèm nhãn `Ảnh bị ẩn` / `Video bị ẩn` + lý do tiếng Việt tự nhiên (không `%`, không enum tiếng Anh) + nút `Xem ảnh` / `Xem video` + nút `Báo cáo nhầm`.
  - `BLOCKED`: khóa cứng không thể mở, hiển thị lý do bị chặn.

## 3. Phân vùng Sở hữu trong `frontend/`
- **Hải:** `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `src/components/ui/`, `src/types/`, `src/services/`, `src/pages/`, `src/components/friends/`, `src/components/admin/`.
- **Tâm:** `src/components/chat/image/` (`ImageUploader.tsx`, `ImageMessageBubble.tsx`, `AppealModal.tsx`).
- **Nam:** `src/components/chat/video/` (`VideoUploader.tsx`, `VideoMessageBubble.tsx`, `VideoTimelinePanel.tsx`).

## 4. Chất lượng Code & Kiểm chứng
- TypeScript `strict: true`, **cấm dùng `any`**.
- Viết **TSDoc/JSDoc** cho component props, custom hooks và các hàm chuyển đổi trạng thái hiển thị `MINOR`/`ADULT`.
- Trước khi commit, bắt buộc chạy `npx tsc --noEmit` và `npm run build` tại `frontend/` không có lỗi.

## 5. Quy tắc Responsive Bắt buộc (Desktop / Tablet / Mobile)
- **Màn hình `/chats`:**
  - `xl:flex` (`≥ 1280px` / `≥ 1200px`): 3 đảo song song (`w-[332px]` trái, `flex-1 min-w-0` giữa, `w-[320px]` phải).
  - `< 1200px` (Tablet / chia đôi màn hình): Đảo Phải (`ChatInfoPanel`) **bắt buộc chuyển sang Overlay Drawer (`fixed right-2.5 top-2.5 bottom-2.5 z-40`)** mặc định đóng để bảo toàn chiều rộng khung chat giữa.
  - `< 768px` (`md:`): Dùng điều hướng 1 màn hình tại 1 thời điểm (Danh sách phòng `w-full` ↔ Khung chat `fixed inset-0` kèm nút `←` quay lại). Thẻ media `BLURRED`/`BLOCKED`/`MINOR` bắt buộc dùng `max-w-full`.
- **Cổng Quản trị (`/admin/*`):**
  - `< 1024px` (`lg:`): Sidebar thu vào Drawer trượt trái + thanh Mobile Header có nút `☰` và `Quay lại chat`.
  - `< 1100px`: Màn `Duyệt nội dung` tách 2 bước Master–Detail (chọn phiếu mới trượt sang Detail có nút `← Hàng chờ`); đối sánh ảnh/video & metadata phiếu dùng `grid-cols-1 md:grid-cols-2` / `sm:grid-cols-3`.
  - Mọi `<table>` bắt buộc bọc trong `<div className="w-full overflow-x-auto">` với `min-w-[620px]` (hoặc `min-w-[460px]` cho bảng phụ).
  - KPI Cards dùng `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`; khối `.split-2` dùng `grid-cols-1 lg:grid-cols-2`; biểu đồ Recharts giữ `min-h-[184px]` và `top margin` đủ rộng chống đè tiêu đề.
