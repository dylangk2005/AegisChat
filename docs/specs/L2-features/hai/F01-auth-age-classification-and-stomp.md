---
id: F01
level: L2
owner: hai
status: approved
approved_by: hai
updated: 2027-01-01
superseded_by: null
---
# F01: Đăng ký/Đăng nhập JWT, Phân loại Tuổi (`MINOR`/`ADULT`), Kết bạn, Phòng chat & STOMP

- **Phụ trách:** Hải (Trưởng nhóm)
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `02-database-polyglot.md`, `03-api-rabbitmq-stomp-contract.md`

---

## 1. Mục tiêu
Xây dựng xương sống xác thực JWT + RBAC 3 Role (`USER`, `ADMIN`, `SUPER_ADMIN`), tự động phân loại độ tuổi `MINOR` (< 18) / `ADULT` (≥ 18) theo `date_of_birth` ngay khi đăng ký, tự nâng cấp khi đủ 18 tuổi, **hệ thống tìm kiếm & kết bạn (`FRIENDSHIPS`)**, phòng chat 1-1/Group (`ROOM_OWNER`) và tin nhắn văn bản realtime qua WebSocket STOMP.

## 2. Luồng xử lý
1. **Đăng ký (`POST /api/v1/auth/register`):**
   - Validate `username`, `email`, `password`, `dateOfBirth` (không nhận ngày sinh tương lai).
   - Tính tuổi theo `Period.between(dateOfBirth, LocalDate.now()).getYears()`:
     - `< 18`: `accountType = MINOR`, `personalShield = LOCKED_STRICT`.
     - `>= 18`: `accountType = ADULT`, `personalShield = ON`.
   - Khởi tạo `role = USER`, `trustScore = 100`, lưu bảng `users` (BCrypt password) và trả JWT access + refresh token.
2. **Đăng nhập/Đăng ký bằng Google (`GET /api/v1/auth/google/config` + `POST /api/v1/auth/google`):**
   - Frontend tải trước script Google Identity Services trong `index.html`, đọc `VITE_GOOGLE_CLIENT_ID` qua `envDir: ".."` và hiển thị nút pill `rounded-full` cân đối.
   - Backend xác thực `idToken` qua Google `tokeninfo` (`aud`, `iss`, `email_verified`, `exp`, `sub`, `email`, `picture`).
   - Tài khoản Google mới trả `NEEDS_ONBOARDING` và mở luồng onboarding **3 bước toàn màn hình trắng** (`createPortal(..., document.body)`): Chào hỏi (`Chào <Tên>,` + `Bắt đầu ngay`) → Bước 1/2 (`Tên hiển thị`, `@username`) → Bước 2/2 (`Ngày sinh` — **Neutral Age Gate**, không gợi ý quy tắc `<18` / `>=18` để chống lách tuổi).
   - Tự động nhập ảnh đại diện Google qua `AvatarService.tryImportGoogleAvatar` (SSRF allowlist `*.googleusercontent.com`, HTTPS, ≤ 5 MB, magic bytes JPG/PNG/WebP, quét AI đồng bộ phải `SAFE`, lưu vào MinIO `raw-media/avatars/...`).
3. **Đăng nhập & Tự động nâng cấp tuổi (`POST /api/v1/auth/login` + `@Scheduled` 00:00):**
   - Kiểm tra nếu `accountType == MINOR` và tuổi hiện tại `>= 18`: nâng cấp lên `ADULT`, chuyển `personalShield = ON` (*Safe by Default*), **giữ nguyên `trustScore`**.
   - Job `@Scheduled(cron = "0 0 0 * * *")` quét định kỳ các tài khoản `MINOR` vừa tròn 18 tuổi trong ngày để nâng cấp tự động.
3. **Tìm kiếm & Kết bạn (`FRIENDSHIPS`):**
   - `GET /api/v1/users/search?q={keyword}`: tìm theo `username`, trả `id`, `username`, `accountType`, `friendshipStatus` (ẩn email/`dateOfBirth`).
   - `POST /api/v1/friends/requests` `{ addresseeId }`: tạo lời mời `PENDING`, đồng thời bắn STOMP `FRIEND_REQUEST_RECEIVED` tới `/user/queue/friend-events`.
   - `POST /api/v1/friends/requests/{friendshipId}/accept`: chỉ `addressee_id` được phép bấm → cập nhật `ACCEPTED`, **tự động tạo sẵn phòng `DIRECT` 1-1** nếu chưa tồn tại, và bắn `FRIEND_REQUEST_ACCEPTED`.
   - `POST .../reject` (từ chối/hủy lời mời `PENDING`) và `DELETE /api/v1/friends/{friendUserId}` (hủy kết bạn `ACCEPTED`, vẫn giữ nguyên lịch sử phòng chat cũ).
4. **Phòng chat & STOMP Text Realtime:**
   - Tạo phòng `DIRECT` hỗ trợ nhắn tin cả với người chưa kết bạn (nếu không bị `BLOCKED`): nếu đã là bạn `ACCEPTED`, cả 2 bên có `folder_status = INBOX`; nếu chưa kết bạn, bên gửi là `INBOX` còn bên nhận tự động gán `room_members.folder_status = REQUEST` (*Tin nhắn đang chờ*), đồng thời **ép ẩn/làm mờ mọi Ảnh/Video đến** (kể cả khi `ADULT` tắt `Personal Shield`) cho đến khi người nhận bấm Chấp nhận (`PATCH /api/v1/rooms/{roomId}/member-state` chuyển về `INBOX`).
   - Quản lý thư mục độc lập theo từng thành viên phòng qua `GET /api/v1/rooms?folder=INBOX|REQUEST|ARCHIVED|RESTRICTED` và `PATCH /api/v1/rooms/{roomId}/member-state`: `ARCHIVED` (lưu trữ cá nhân không ảnh hưởng đối phương) và `RESTRICTED` (hạn chế mềm + `is_muted = true`, ẩn khỏi hộp thư chính và không thông báo cho đối phương, phân biệt với chặn cứng `BLOCKED` trong `friendships`).
   - Tạo phòng `GROUP` (`POST /api/v1/rooms`) gán người tạo `member_role = OWNER`. `OWNER` (hoặc `SUPER_ADMIN`) có quyền tùy chỉnh đoạn chat (đổi tên nhóm, thay ảnh nhóm — kiểm duyệt qua AI trước khi lưu, đổi màu chủ đề `theme_color`), thêm thành viên (từ danh sách bạn `ACCEPTED` của `OWNER`) hoặc xóa thành viên; thành viên trong phòng có thể chỉnh sửa biệt danh (`nickname`).
   - Kênh STOMP `/app/chat.sendText` xác thực JWT ở `ChannelInterceptor`, kiểm tra user là thành viên phòng, lưu message `TEXT` (`moderation_status = SAFE`) vào MongoDB và phát tới `/topic/room.{roomId}` (kèm `previewText` ≤ 100 ký tự trên room-events). Client quản lý thông báo tin nhắn thật qua `localStorage` (`enabled`, `sound`, `preview`), tôn trọng `isMuted`/`RESTRICTED`, phát âm báo 2-tone bằng Web Audio API và hiển thị `.chat-notif-toast` bấm được để nhảy tới phòng chat.
   - Hỗ trợ tìm kiếm & mở lại các cuộc trò chuyện đã xóa/ẩn lịch sử phía người dùng (`GET /api/v1/rooms/search`, `POST /api/v1/rooms/{roomId}/reopen`).

## 3. Đầu vào / Đầu ra
- **Input:** `RegisterRequest { username, email, password, dateOfBirth }`, `LoginRequest`, `FriendRequestCreate { addresseeId }`, `CreateRoomRequest`, `SendTextPayload { roomId, textContent }`.
- **Output:** `AuthResponse { accessToken, refreshToken, userProfile }`, `UserSearchDto`, `FriendshipDto`, `RoomDto`, `ChatMessageDto` (STOMP `NEW_MESSAGE_TEXT`, `FRIEND_REQUEST_*`).

## 4. Edge Cases
- `USER` không có endpoint tự sửa `date_of_birth` (chống gian lận tuổi); chỉ `ADMIN`/`SUPER_ADMIN` xử lý khi có yêu cầu sửa ngày sinh.
- Đúng ngày sinh nhật 18 tuổi (`age == 18` vào đúng ngày hiện tại) → tính là `ADULT`.
- User không thuộc `room_members` của `roomId` → từ chối `403` khi gọi REST hoặc gửi STOMP vào phòng đó.
- Refresh token hết hạn hoặc user bị `is_active = false` → trả `401`/`403`.
- Kết bạn & Phòng `DIRECT`/`GROUP`: tự kết bạn với chính mình → `400 Bad Request`; gửi trùng khi đang `PENDING` hoặc đã `ACCEPTED` (kể cả chiều ngược lại B→A) → `409 Conflict`; người không phải `addressee_id` bấm `accept` → `403 Forbidden`; thêm thành viên `GROUP` khi chưa phải bạn `ACCEPTED` → `403 Forbidden`; tạo phòng `DIRECT` với người đang bị `BLOCKED` → `403 Forbidden`; tạo `DIRECT` với người lạ (chưa kết bạn, không bị chặn) được phép nhưng bên nhận tự động vào `folder_status = REQUEST` và bị ẩn cứng media cho tới khi chấp nhận.

## 5. File được phép đụng
- `backend/src/main/java/com/aegischat/config/` (`SecurityConfig.java`, `JwtAuthFilter.java`, `WebSocketStompConfig.java`, `StompAuthChannelInterceptor.java`)
- `backend/src/main/java/com/aegischat/common/` (`enums/`, `entity/`, `document/`, `dto/`, `exception/`)
- `backend/src/main/java/com/aegischat/auth/` (`AuthController.java`, `AuthService.java`, `AgeUpgradeScheduler.java`)
- `backend/src/main/java/com/aegischat/friend/` (`FriendshipController.java`, `FriendshipService.java`, `FriendshipRepository.java`)
- `backend/src/main/java/com/aegischat/room/` (`RoomController.java`, `RoomService.java`, `ChatStompController.java`)
- `backend/src/test/java/com/aegischat/auth/AuthServiceAgeTest.java`, `backend/src/test/java/com/aegischat/friend/FriendshipServiceTest.java`
- `frontend/src/types/`, `frontend/src/services/` (`apiClient.ts`, `stompClient.ts`), `frontend/src/pages/` (`LoginPage.tsx`, `RegisterPage.tsx`, `ChatPage.tsx`), `frontend/src/components/friends/` (`FriendSearchDialog.tsx`, `FriendRequestList.tsx`, `FriendListPanel.tsx`)

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- JUnit 5 (`AuthServiceAgeTest`, `FriendshipServiceTest`): test `age = 17` → `MINOR`/`LOCKED_STRICT`; `age = 18` → `ADULT`/`ON`; auto-upgrade giữ nguyên `trustScore`; test chống tự kết bạn `400`, chống trùng 2 chiều `409`, chỉ `addressee` được accept `403`, và accept tự mở phòng `DIRECT`.
- Test `.http` (`01-auth-shield-and-rooms.http`): đăng nhập được 6 tài khoản seed (`hai`, `tam`, `nam`, `kid_demo`, `admin`, `superadmin`).
- Gửi text realtime giữa 2 tab React trên cổng `5174` qua STOMP không delay.
