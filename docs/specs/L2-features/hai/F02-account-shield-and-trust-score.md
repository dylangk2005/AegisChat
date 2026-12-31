---
id: F02
level: L2
owner: hai
status: approved
approved_by: hai
updated: 2026-12-15
superseded_by: null
---
# F02: Bảo vệ Tài khoản (`Personal Shield`), Điểm Uy Tín (`trust_score`) & Lọc URL

- **Phụ trách:** Hải (Trưởng nhóm)
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `02-database-polyglot.md`, `03-api-rabbitmq-stomp-contract.md`

---

## 1. Mục tiêu
Triển khai cơ chế bảo vệ kép chuẩn Messenger:
1. **Phía Người nhận:** `MINOR` ẩn tuyệt đối nội dung chưa an toàn (`mediaUrl = null`), `ADULT` tùy chỉnh `Personal Shield` (`ON`/`OFF`).
2. **Phía Người gửi:** Engine `trust_score` (`0–100`) tự động trừ điểm khi vi phạm, hoàn 100% khi khiếu nại đúng, tự hồi `+5/tuần`, bật Pre-moderation cứng khi `< 50` và khóa gửi media khi `< 20`.

## 2. Luồng xử lý
1. **Personal Shield (`PATCH /api/v1/users/me/shield`):**
   - Nếu `accountType == MINOR` → trả `403 Forbidden` (vì `LOCKED_STRICT`).
   - Nếu `accountType == ADULT` → cập nhật `ON` hoặc `OFF`.
2. **Server-side Media URL Redaction (khi đọc lịch sử phòng & đẩy STOMP):**
   - `BLOCKED` hoặc `OVERRIDDEN_BLOCKED` → ép `mediaUrl = null`, `gradcamUrl = null` cho mọi `USER`.
   - Người nhận là `MINOR`: mọi trạng thái khác `SAFE` / `OVERRIDDEN_SAFE` (`PENDING`, `BLURRED`, `PREMOD_HOLD`) → ép `mediaUrl = null` (nếu `BLURRED`, tạo thêm ticket `MINOR_BLURRED` cho `ADMIN` kiểm tra).
   - Người nhận là `ADULT`: cấp `presignedUrl` MinIO ngắn hạn cho `SAFE` và `BLURRED` (kèm cờ `shieldMode: ON | OFF` để FE quyết định làm mờ hoặc hiển thị thẳng nếu `S_viol < min(0.60, theta_blur + 0.12)`).
3. **Engine Điểm Uy Tín (`TrustScoreService`):**
   - Trừ điểm leo thang theo số lần vi phạm `APPLIED` trong 24h gần nhất khi `BLOCKED`: Lần 1 `-15`, Lần 2 `-25`, Lần 3 `-30`, Lần 4 `-30` (tổng `-100` → rớt `0` tự động tạm khóa `TEMP_BANNED` 24h; ghi `TRUST_SCORE_LOGS` với `log_status = APPLIED`).
   - Nếu `CONFIRM_VIOLATION` từ report lọt lưới hoặc Admin xác nhận vi phạm nặng: `-25`; nếu user cố tình khiếu nại sai bị bác bỏ (`APPEAL_REJECTED`): `-10`.
   - Nếu `APPROVE_SAFE`: tìm log `APPLIED` tương ứng, đánh dấu `REFUNDED` và cộng trả 100% `delta_score` đã trừ (không vượt quá `100`).
   - Nếu `score_after < 20`: set `media_restricted_until = now + 24h` (tái phạm 72h).
   - Job tuần `@Scheduled`: user không có vi phạm mới trong 7 ngày liên tiếp và `trustScore < 100` → `+5` (trần `100`, `reason_type = WEEKLY_RECOVERY`).

## 3. Đầu vào / Đầu ra
- **Input:** `UpdateShieldRequest { personalShield }`, `ModerationResult` từ `moderation.result.queue`, lệnh hoàn/trừ từ Admin resolve.
- **Output:** `TrustHistoryResponse`, `ChatMessageViewDto` đã lọc `mediaUrl`, STOMP event `TRUST_SCORE_UPDATED`.

## 4. Edge Cases
- `trust_score` luôn bị chặn trong `[0, 100]` (`Math.max(0, Math.min(100, score))`).
- **`trust_score` là chỉ số nội bộ:** con số cụ thể (`0–100`) chỉ hiển thị trên Admin Portal (`ADMIN` / `SUPER_ADMIN`); phía người dùng (`USER`) chỉ hiển thị **Trạng thái tài khoản** thân thiện (`Tốt` / `Lưu ý`) để tránh người xấu dò ngưỡng vi phạm.
- Nếu user có `trust_score < 50`: khi upload ảnh/video, Backend **không** phát `NEW_MESSAGE_PENDING` sang phòng (chỉ trả `202` cho sender) và ép kết quả nghi ngờ thành `PREMOD_HOLD` tạo ticket cho `ADMIN`.
- Hết hạn `media_restricted_until` và user được Admin cộng điểm lên `>= 20` → tự mở lại quyền gửi media.

## 5. File được phép đụng
- `backend/src/main/java/com/aegischat/trust/` (`TrustScoreService.java`, `TrustRecoveryScheduler.java`, `TrustScoreController.java`)
- `backend/src/main/java/com/aegischat/auth/` (`UserShieldController.java`)
- `backend/src/main/java/com/aegischat/sync/` (`ModerationResultConsumer.java`, `MediaAccessFilterService.java`)
- `backend/src/test/java/com/aegischat/trust/` (`TrustScoreServiceTest.java`, `MediaAccessFilterServiceTest.java`)
- `frontend/src/pages/SettingsPage.tsx`

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- JUnit 5 (`TrustScoreServiceTest`): test trừ leo thang 24h `-15/-25/-30/-30` (`-> 0 TEMP_BANNED`), chặn biên `0..100`, hoàn 100% không vượt `100`, khóa gửi media khi `< 20`, bật `PREMOD_HOLD` khi `< 50`.
- JUnit 5 (`MediaAccessFilterServiceTest`): test `MINOR` luôn nhận `mediaUrl = null` với `BLURRED`/`BLOCKED`/`PENDING`.
- `PATCH /api/v1/users/me/shield` với tài khoản `kid_demo` trả `403`.
