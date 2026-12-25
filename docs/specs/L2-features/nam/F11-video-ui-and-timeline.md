---
id: F11
level: L2
owner: nam
status: approved
approved_by: hai
updated: 2026-12-17
superseded_by: null
---
# F11: Giao diện Video Chat (`MINOR` vs `ADULT`) & Timeline Chấm đỏ Mốc giây Vi phạm

- **Phụ trách:** Nam
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `03-api-rabbitmq-stomp-contract.md`
- **Tham chiếu UI:** `docs/design-system/DESIGN_SYSTEM.md` & skill `frontend-design`

---

## 1. Mục tiêu
Xây dựng UI gửi Video, phát Video trong chat theo chế độ bảo vệ tài khoản (`MINOR` ẩn chặt / `ADULT` che mờ 2 bước sạch sẽ) và thanh **Timeline chấm đỏ mốc giây vi phạm** (`VideoTimelinePanel.tsx`) phục vụ màn hình hậu kiểm của `ADMIN`.

## 2. Luồng xử lý
1. **`VideoUploader.tsx`:**
   - Chọn video `MP4`/`WEBM` `<= 50MB`, kiểm tra nhanh thời lượng `<= 60s` qua thẻ `<video>` metadata trước khi upload `POST /api/v1/messages/media`.
   - Hiển thị tiến trình upload và khóa nút upload khi `trustScore < 20`.
2. **`VideoMessageBubble.tsx`:**
   - `PENDING` / `PREMOD_HOLD`: hiển thị trạng thái đang quét khung hình video.
   - **`MINOR` (`LOCKED_STRICT`) & trạng thái `!= SAFE`:** Ẩn hoàn toàn bằng khung thông báo sạch sẽ; **TUYỆT ĐỐI KHÔNG** render thẻ `<video>` hay nút mở khóa (`mediaUrl === null`).
   - **`ADULT` + `BLURRED` (`personalShield = ON`):** Mặc định **che kín hoàn toàn** giống Ảnh bằng lớp phủ `bg-slate-900/75 backdrop-blur-md` — chỉ hiện badge **`Video bị ẩn`**, thời lượng, **lý do tiếng Việt thân thiện** (**không** hiện `%` hay tên enum tiếng Anh), link **"Báo cáo nhầm"** và nút pill **"Xem video"**. Sau khi người dùng bấm **"Xem video"**, chỉ hiện trình phát video sạch sẽ + nút **"Ẩn lại"** (**không** gắn thanh đoạn nghi ngờ trong khung chat người dùng).
   - **`BLOCKED`:** Không render `<video>`, hiển thị lý do bị chặn + nút khiếu nại cho người gửi.
3. **`VideoTimelinePanel.tsx` (Hiển thị trên màn hình `ADMIN`):**
   - Thanh timeline ngang (`#E2E8F0`) đánh dấu các đoạn `violated_segments` `[start_sec, end_sec]` bằng vạch/chấm đỏ `#DC2626`.
   - Click vào chấm đỏ tua trình phát `<video>` tới `start_sec` **và chuyển khung Vùng AI chú ý (Grad-CAM)** sang đúng ảnh `gradcam_url` (ký ngắn hạn từ `gradcam_key`) kèm khoảng giây và nhãn của segment đó; giữ hiển thị `%` xác suất, tỉ lệ tiết kiệm `dedup_saved_ratio`, `zoomed_regions_count` và `early_stopped`.

## 3. Đầu vào / Đầu ra
- **Input:** `ChatMessage` (`mediaUrl`, `moderationStatus`, `videoAnalysis`), `currentUser` (`accountType`, `personalShield`, `trustScore`), callback `onSeek(sec)`.
- **Output:** Trình phát video an toàn + Timeline chấm đỏ tương tác mượt.

## 4. Edge Cases
- Video có `durationSec == null` hoặc `0`: không chia cho 0 khi tính `%` vị trí chấm đỏ trên timeline.
- Khi `mediaUrl === null` (tài khoản `MINOR` hoặc `BLOCKED`): tuyệt đối không mount `<video src=...>`.

## 5. File được phép đụng
- `frontend/src/components/chat/video/VideoUploader.tsx`
- `frontend/src/components/chat/video/VideoMessageBubble.tsx`
- `frontend/src/components/chat/video/VideoTimelinePanel.tsx`
- *(Dùng `shadcn/ui` từ `components/ui/`, types từ `types/`, tuân thủ `DESIGN_SYSTEM.md`).*

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- `npx tsc --noEmit` và `npm run build` tại `frontend/` không lỗi.
- Test thực tế trên `http://localhost:5174`: `kid_demo` (`MINOR`) không thấy `<video>` với video `BLURRED`/`BLOCKED`; `nam` (`ADULT`) mở xem được video `BLURRED`, click chấm đỏ trên `VideoTimelinePanel` tua đúng tới `start_sec` của `violated_segments`.
