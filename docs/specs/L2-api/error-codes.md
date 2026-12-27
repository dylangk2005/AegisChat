# Đặc tả Mã lỗi API AegisChat (`ApiErrorResponse` & `ErrorCode`)

Tất cả lỗi từ **4 tầng** của Backend đều trả về chung một cấu trúc JSON thống nhất để Frontend xử lý logic bằng mã lỗi (`code` / `numericCode`) thay vì so chuỗi `message`.

## 1. Kiến trúc xử lý lỗi 4 tầng

| Tầng | Lớp phụ trách | Phạm vi xử lý |
|---|---|---|
| **1. Security Filter** | `SecurityExceptionHandlers` + `JwtAuthFilter` | Thiếu/hết hạn JWT (`401 AUTH_UNAUTHORIZED`), phiên bị thu hồi (`401 AUTH_SESSION_REVOKED`), không đủ quyền vai trò (`403 AUTH_FORBIDDEN`) |
| **2. HTTP / Method / Binding** | `GlobalExceptionHandler` | Validation `@Valid`, validation tham số method, sai kiểu UUID/Enum, JSON lỗi, thiếu param/header/part, sai HTTP Method (`405`), sai `Content-Type` (`415`), quá dung lượng (`413`), không thấy route (`404`) |
| **3. Domain / DB / External** | `GlobalExceptionHandler` + `ApiException` | `ApiException(ErrorCode, message, details)`, `@PreAuthorize`, xung đột DB (`DataIntegrityViolationException` -> `409 DATA_CONFLICT`), fallback `500 SYSTEM_INTERNAL_ERROR` (ẩn chi tiết nội bộ, đính `traceId`) |
| **4. WebSocket STOMP** | `StompExceptionHandler` | Bắt lỗi từ `@MessageMapping`, đẩy `ApiErrorResponse` về `/user/queue/errors` |

## 2. Cấu trúc JSON chuẩn (`ApiErrorResponse`)

```json
{
  "timestamp": "2026-12-27T16:50:00Z",
  "status": 403,
  "error": "Forbidden",
  "code": "AUTH_EMAIL_NOT_VERIFIED",
  "numericCode": 2006,
  "message": "Email chưa được xác thực. Vui lòng nhập mã OTP đã gửi về user@example.com",
  "path": "/api/v1/auth/login",
  "traceId": "err-a8f31c2b",
  "details": {
    "email": "user@example.com"
  }
}
```

- `details` được lược bỏ (`@JsonInclude(NON_NULL)`) khi không có dữ liệu bổ sung.
- `traceId` có dạng `err-xxxxxxxx`, luôn được ghi cùng log Backend để tra cứu nhanh khi có lỗi `500` hoặc `409` DB.

## 3. Danh mục 7 dải mã lỗi (`1000`–`9099`)

### Dải `1000–1099`: Request / Method / Binding & Common
| `numericCode` | `code` | HTTP | Mô tả |
|---:|---|---:|---|
| 1001 | `REQ_VALIDATION_FAILED` | 400 | Dữ liệu `@RequestBody` không hợp lệ (`details.fields`) |
| 1002 | `REQ_METHOD_VALIDATION_FAILED` | 400 | Tham số phương thức không hợp lệ (`details.fields`) |
| 1003 | `REQ_INVALID_PARAM_TYPE` | 400 | Sai kiểu dữ liệu tham số, vd UUID/Enum (`details.parameter`, `details.expectedType`) |
| 1004 | `REQ_MALFORMED_BODY` | 400 | JSON sai cú pháp hoặc không đọc được |
| 1005 | `REQ_MISSING_PARAM` | 400 | Thiếu query param / multipart part / header bắt buộc |
| 1006 | `REQ_METHOD_NOT_ALLOWED` | 405 | Sai HTTP Method (`details.supportedMethods`) |
| 1007 | `REQ_MEDIA_TYPE_NOT_SUPPORTED` | 415 | Sai `Content-Type` |
| 1008 | `REQ_PAYLOAD_TOO_LARGE` | 413 | Tệp tải lên vượt dung lượng tối đa |
| 1009 | `REQ_ENDPOINT_NOT_FOUND` | 404 | Đường dẫn API không tồn tại |
| 1090 | `COMMON_BAD_REQUEST` | 400 | Fallback tương thích ngược cho `400` cũ |
| 1091 | `COMMON_NOT_FOUND` | 404 | Fallback tương thích ngược cho `404` cũ |
| 1092 | `COMMON_CONFLICT` | 409 | Fallback tương thích ngược cho `409` cũ |
| 1093 | `COMMON_TOO_MANY_REQUESTS` | 429 | Fallback tương thích ngược cho `429` cũ |

### Dải `2000–2099`: Auth & Security
| `numericCode` | `code` | HTTP | Mô tả |
|---:|---|---:|---|
| 2001 | `AUTH_UNAUTHORIZED` | 401 | Chưa đăng nhập hoặc Access Token không hợp lệ/hết hạn |
| 2002 | `AUTH_FORBIDDEN` | 403 | Không đủ quyền truy cập tài nguyên |
| 2003 | `AUTH_INVALID_CREDENTIALS` | 401 | Sai tên đăng nhập hoặc mật khẩu |
| 2004 | `AUTH_REFRESH_INVALID` | 401 | Refresh Token thiếu, hết hạn hoặc sai chữ ký |
| 2005 | `AUTH_SESSION_REVOKED` | 401 | Phiên bị thu hồi do đổi hoặc đặt lại mật khẩu |
| 2006 | `AUTH_EMAIL_NOT_VERIFIED` | 403 | Email chưa xác thực OTP (`details.email`) |
| 2007 | `AUTH_ACCOUNT_BANNED` | 403 | Tài khoản bị khóa vĩnh viễn |
| 2008 | `AUTH_ACCOUNT_TEMP_BANNED` | 403 | Tài khoản bị tạm khóa (`details.bannedUntil`) |
| 2009 | `AUTH_USERNAME_EXISTS` | 409 | Trùng tên đăng nhập |
| 2010 | `AUTH_EMAIL_EXISTS` | 409 | Trùng email |
| 2011 | `AUTH_EMAIL_ALREADY_VERIFIED` | 409 | Email đã được xác thực trước đó |
| 2012 | `AUTH_OTP_INVALID` | 400 | Mã OTP sai hoặc hết hạn |
| 2013 | `AUTH_OTP_COOLDOWN` | 429 | Gửi lại OTP quá nhanh |
| 2014 | `AUTH_OTP_MAX_ATTEMPTS` | 429 | Nhập sai OTP quá 5 lần |
| 2015 | `AUTH_RESET_TOKEN_INVALID` | 400 | `resetToken` hết hạn hoặc không hợp lệ |
| 2016 | `AUTH_PASSWORD_INCORRECT` | 400 | Mật khẩu hiện tại không chính xác |
| 2017 | `AUTH_PASSWORD_UNCHANGED` | 400 | Mật khẩu mới trùng mật khẩu cũ |
| 2018 | `AUTH_INVALID_DOB` | 400 | Ngày sinh không hợp lệ |

### Dải `3000–3099`: User & Friend
| `numericCode` | `code` | HTTP | Mô tả |
|---:|---|---:|---|
| 3001 | `USER_NOT_FOUND` | 404 | Không tìm thấy người dùng |
| 3002 | `USER_MINOR_SHIELD_LOCKED` | 403 | Tài khoản dưới 18 tuổi bị khóa khiên bảo vệ nghiêm ngặt |
| 3003 | `USER_INVALID_SHIELD` | 400 | Giá trị khiên bảo vệ không hợp lệ |
| 3004 | `USER_INVALID_DISPLAY_NAME` | 400 | Tên hiển thị không hợp lệ |
| 3005 | `USER_STRANGER_BLOCKED` | 403 | Đối phương tắt nhận tin nhắn từ người lạ |
| 3006 | `FRIEND_BLOCKED` | 403 | Hai tài khoản đang chặn nhau |
| 3007 | `FRIEND_NOT_FOUND` | 404 | Không tìm thấy lời mời kết bạn |
| 3008 | `FRIEND_ALREADY_EXISTS` | 409 | Đã là bạn bè hoặc có lời mời đang chờ |
| 3009 | `FRIEND_SELF_ACTION` | 400 | Không thể tự gửi lời mời kết bạn cho chính mình |
| 3010 | `FRIEND_INVALID_STATE` | 409 | Lời mời kết bạn không còn ở trạng thái chờ |

### Dải `4000–4099`: Room & STOMP
| `numericCode` | `code` | HTTP | Mô tả |
|---:|---|---:|---|
| 4001 | `ROOM_NOT_FOUND` | 404 | Không tìm thấy phòng chat |
| 4002 | `ROOM_NOT_MEMBER` | 403 | Không phải thành viên của phòng |
| 4003 | `ROOM_OWNER_REQUIRED` | 403 | Chỉ Trưởng phòng mới có quyền thao tác |
| 4004 | `ROOM_GROUP_ONLY` | 400 | Chỉ áp dụng cho phòng nhóm |
| 4005 | `ROOM_NON_FRIEND_MEMBER` | 403 | Chỉ được thêm bạn bè đã kết bạn vào nhóm |
| 4006 | `ROOM_PIN_LIMIT_EXCEEDED` | 400 | Vượt quá giới hạn ghim 5 đoạn chat |
| 4007 | `ROOM_MESSAGE_NOT_FOUND` | 404 | Không tìm thấy tin nhắn |
| 4008 | `ROOM_INVALID_METADATA` | 400 | Tên nhóm, màu chủ đề hoặc biệt danh không hợp lệ |
| 4009 | `ROOM_INVALID_MEMBERS` | 400 | Danh sách thành viên không hợp lệ |

### Dải `5000–5099`: Media & Moderation
| `numericCode` | `code` | HTTP | Mô tả |
|---:|---|---:|---|
| 5001 | `MEDIA_UNAVAILABLE` | 403 | Phương tiện không khả dụng để xem/tải |
| 5002 | `MEDIA_POLICY_REJECTED` | 422 | Ảnh đại diện / ảnh nhóm vi phạm kiểm duyệt AI |
| 5003 | `MEDIA_USER_RESTRICTED` | 403 | Tài khoản đang bị hạn chế gửi phương tiện |
| 5004 | `MEDIA_INVALID_TYPE` | 400 | Sai định dạng hoặc kích thước tệp |
| 5005 | `MEDIA_NOT_FOUND` | 404 | Không tìm thấy tệp phương tiện |

### Dải `6000–6099`: Admin & Moderation Queue
| `numericCode` | `code` | HTTP | Mô tả |
|---:|---|---:|---|
| 6001 | `ADMIN_TICKET_NOT_FOUND` | 404 | Không tìm thấy phiếu xử lý |
| 6002 | `ADMIN_TICKET_ALREADY_CLAIMED` | 409 | Phiếu đã có người tiếp nhận |
| 6003 | `ADMIN_TICKET_ALREADY_RESOLVED` | 409 | Phiếu đã xử lý xong |
| 6004 | `ADMIN_MODEL_NOT_FOUND` | 404 | Không tìm thấy phiên bản mô hình |
| 6005 | `ADMIN_CONFIG_NOT_FOUND` | 404 | Không tìm thấy cấu hình AI toàn cục |
| 6006 | `ADMIN_TICKET_DUPLICATE` | 409 | Tin nhắn này đã có phiếu khiếu nại hoặc báo cáo cùng loại |

### Dải `9000–9099`: System, DB & External
| `numericCode` | `code` | HTTP | Mô tả |
|---:|---|---:|---|
| 9001 | `DATA_CONFLICT` | 409 | Xung đột ràng buộc cơ sở dữ liệu (ẩn tên constraint SQL) |
| 9002 | `EXT_MAIL_UNAVAILABLE` | 503 | Dịch vụ SMTP gửi email tạm thời không khả dụng |
| 9003 | `EXT_AI_SERVICE_UNAVAILABLE` | 503 | Dịch vụ AI kiểm duyệt tạm thời không phản hồi |
| 9004 | `EXT_STORAGE_UNAVAILABLE` | 503 | Kho lưu trữ MinIO tạm thời lỗi |
| 9099 | `SYSTEM_INTERNAL_ERROR` | 500 | Lỗi hệ thống không xác định (kèm `traceId`) |
