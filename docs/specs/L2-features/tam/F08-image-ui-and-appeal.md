---
id: F08
level: L2
owner: tam
status: approved
approved_by: hai
updated: 2026-12-15
superseded_by: null
---
# F08: Giao diện Ảnh Chat (`MINOR` vs `ADULT` 3 mức) & Modal Khiếu nại

- **Phụ trách:** Tâm
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `03-api-rabbitmq-stomp-contract.md`
- **Tham chiếu UI:** `docs/design-system/DESIGN_SYSTEM.md` & skill `frontend-design`

---

## 1. Mục tiêu
Xây dựng các component hiển thị và tải lên Ảnh trong phòng chat bằng `shadcn/ui` + `Lucide React` theo phong cách **Messenger Light**, đảm bảo tuyệt đối quy tắc hiển thị theo độ tuổi (`MINOR` ẩn chặt không nút mở, `ADULT` 3 mức `SAFE` / `BLURRED` / `BLOCKED`) và luồng bấm *"Báo cáo AI nhận diện nhầm"*.

## 2. Luồng xử lý
1. **`ImageUploader.tsx`:**
   - Chọn ảnh (`JPEG/PNG/WEBP <= 10MB`), hiển thị preview nhẹ và thanh tiến trình gửi `POST /api/v1/messages/media`.
   - Nếu user hiện tại có `trustScore < 20` hoặc đang bị khóa media: vô hiệu hóa nút gửi ảnh kèm banner giải thích (dùng icon `ShieldAlert` của `Lucide React`, không dùng emoji).
2. **`ImageMessageBubble.tsx` (Hiển thị theo `accountType` & `personalShield`):**
   - `PENDING` / `PREMOD_HOLD`: hiển thị skeleton Messenger kèm nhãn trạng thái đang kiểm tra an toàn.
   - **`MINOR` (`LOCKED_STRICT`) & trạng thái `!= SAFE` (`BLURRED`, `BLOCKED`, `PENDING`, `PREMOD_HOLD`):** Render hộp thông báo khóa bảo vệ sạch sẽ (`EyeOff` icon); **TUYỆT ĐỐI KHÔNG** có nút mở khóa và **KHÔNG** render thẻ `<img>` (`mediaUrl === null`).
   - **`ADULT` + `SAFE`:** Render ảnh sắc nét chuẩn Messenger; góc menu có tùy chọn *"Báo cáo AI nhận diện nhầm"* (`FALSE_NEGATIVE_REPORT`).
   - **`ADULT` + `BLURRED`:**
     - Nếu `personalShield === 'ON'`: làm mờ ảnh và phủ lớp che kiểu X (`bg-slate-900/75 backdrop-blur-md`), hiển thị badge **`Ảnh bị ẩn`** cùng **lý do bằng tiếng Việt thân thiện** (*máu me hoặc thương tích / vũ khí hoặc đe dọa / xô xát hoặc bạo lực* — **không** hiện `%` xác suất hay tên enum tiếng Anh trên UI chat), kèm link **"Báo cáo nhầm"** và nút pill **"Xem ảnh"** (sau khi mở xem có nút **"Ẩn lại"**).
     - Nếu `personalShield === 'OFF'` và điểm dưới ngưỡng mở rộng client: hiển thị bình thường kèm tùy chọn báo cáo nhầm.
   - **`BLOCKED` (Mọi tài khoản):** Không render `<img>` (`mediaUrl === null`), hiển thị hộp chặn lý do rõ ràng + nút **"Khiếu nại AI chặn nhầm"** (`FALSE_POSITIVE_APPEAL`) cho người gửi.
3. **`AppealModal.tsx`:**
   - Dùng `Dialog`, `Button`, `Textarea`, `RadioGroup` của `shadcn/ui`.
   - Gửi `POST /api/v1/messages/{msgId}/appeal`, hiển thị toast xác nhận đã chuyển cho `ADMIN`.

## 3. Đầu vào / Đầu ra
- **Input:** `ChatMessage` DTO (từ `frontend/src/types/`), `currentUser` (`accountType`, `personalShield`, `trustScore`).
- **Output:** Render UI đúng quy tắc an toàn, callback gửi ảnh và gửi khiếu nại.

## 4. Edge Cases
- `mediaUrl === null` ngay cả khi client lỡ nhận nhầm trạng thái → fallback tuyệt đối sang khung ẩn an toàn, không bao giờ render `<img src="">`.
- Upload ảnh quá `10MB` hoặc sai định dạng → báo lỗi ngay trên client trước khi gọi API.

## 5. File được phép đụng
- `frontend/src/components/chat/image/ImageUploader.tsx`
- `frontend/src/components/chat/image/ImageMessageBubble.tsx`
- `frontend/src/components/chat/image/AppealModal.tsx`
- *(Dùng component gốc từ `frontend/src/components/ui/` và types từ `frontend/src/types/` do Hải cung cấp).*

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- `npx tsc --noEmit` và `npm run build` tại `frontend/` không có lỗi TypeScript hay warning type `any`.
- Kiểm tra giao diện bằng mắt trên `http://localhost:5174`: tuân thủ `DESIGN_SYSTEM.md` (**Aegis Sapphire `#2563EB` + Floating Islands Light `#DCE8F8` / Dark `#0B1120`**), dùng icon `Lucide`, không emoji, không gradient AI-slop.
- Thử đăng nhập bằng `kid_demo` (`MINOR`) và `tam` (`ADULT`) trên cùng phòng chat: ảnh `BLURRED` ở `kid_demo` không có thẻ `<img>` và không có nút mở; ở `tam` có nút mở khóa và `AppealModal`.
