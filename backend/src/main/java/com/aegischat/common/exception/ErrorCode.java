package com.aegischat.common.exception;

import org.springframework.http.HttpStatus;

/**
 * Danh mục mã lỗi chuẩn hóa 7 dải (1000–9099) dùng chung cho REST, Security Filter và STOMP WebSocket.
 */
public enum ErrorCode {

    // 1000–1099: Request / Method / Binding & Common
    REQ_VALIDATION_FAILED(1001, HttpStatus.BAD_REQUEST, "Dữ liệu đầu vào không hợp lệ."),
    REQ_METHOD_VALIDATION_FAILED(1002, HttpStatus.BAD_REQUEST, "Tham số phương thức không hợp lệ."),
    REQ_INVALID_PARAM_TYPE(1003, HttpStatus.BAD_REQUEST, "Kiểu dữ liệu tham số không hợp lệ."),
    REQ_MALFORMED_BODY(1004, HttpStatus.BAD_REQUEST, "Định dạng dữ liệu JSON không hợp lệ."),
    REQ_MISSING_PARAM(1005, HttpStatus.BAD_REQUEST, "Thiếu tham số bắt buộc trong yêu cầu."),
    REQ_METHOD_NOT_ALLOWED(1006, HttpStatus.METHOD_NOT_ALLOWED, "Phương thức HTTP không được hỗ trợ cho đường dẫn này."),
    REQ_MEDIA_TYPE_NOT_SUPPORTED(1007, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Định dạng Content-Type không được hỗ trợ."),
    REQ_PAYLOAD_TOO_LARGE(1008, HttpStatus.PAYLOAD_TOO_LARGE, "Tệp tải lên vượt quá dung lượng cho phép."),
    REQ_ENDPOINT_NOT_FOUND(1009, HttpStatus.NOT_FOUND, "Không tìm thấy đường dẫn API yêu cầu."),
    COMMON_BAD_REQUEST(1090, HttpStatus.BAD_REQUEST, "Yêu cầu không hợp lệ."),
    COMMON_NOT_FOUND(1091, HttpStatus.NOT_FOUND, "Không tìm thấy tài nguyên yêu cầu."),
    COMMON_CONFLICT(1092, HttpStatus.CONFLICT, "Dữ liệu xung đột với trạng thái hiện tại."),
    COMMON_TOO_MANY_REQUESTS(1093, HttpStatus.TOO_MANY_REQUESTS, "Bạn thao tác quá nhanh, vui lòng thử lại sau."),

    // 2000–2099: Auth & Security
    AUTH_UNAUTHORIZED(2001, HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập để tiếp tục."),
    AUTH_FORBIDDEN(2002, HttpStatus.FORBIDDEN, "Bạn không có quyền thực hiện thao tác này."),
    AUTH_INVALID_CREDENTIALS(2003, HttpStatus.UNAUTHORIZED, "Tên đăng nhập hoặc mật khẩu không chính xác."),
    AUTH_REFRESH_INVALID(2004, HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã hết hạn hoặc không hợp lệ."),
    AUTH_SESSION_REVOKED(2005, HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã hết hạn do thay đổi mật khẩu."),
    AUTH_EMAIL_NOT_VERIFIED(2006, HttpStatus.FORBIDDEN, "Email chưa được xác thực."),
    AUTH_ACCOUNT_BANNED(2007, HttpStatus.FORBIDDEN, "Tài khoản đã bị khóa vĩnh viễn."),
    AUTH_ACCOUNT_TEMP_BANNED(2008, HttpStatus.FORBIDDEN, "Tài khoản đang bị tạm khóa."),
    AUTH_USERNAME_EXISTS(2009, HttpStatus.CONFLICT, "Tên đăng nhập đã được sử dụng."),
    AUTH_EMAIL_EXISTS(2010, HttpStatus.CONFLICT, "Email đã được sử dụng."),
    AUTH_EMAIL_ALREADY_VERIFIED(2011, HttpStatus.CONFLICT, "Email đã được xác thực trước đó."),
    AUTH_OTP_INVALID(2012, HttpStatus.BAD_REQUEST, "Mã xác thực không chính xác hoặc đã hết hạn."),
    AUTH_OTP_COOLDOWN(2013, HttpStatus.TOO_MANY_REQUESTS, "Vui lòng đợi trước khi yêu cầu mã mới."),
    AUTH_OTP_MAX_ATTEMPTS(2014, HttpStatus.TOO_MANY_REQUESTS, "Bạn đã nhập sai mã quá số lần quy định."),
    AUTH_RESET_TOKEN_INVALID(2015, HttpStatus.BAD_REQUEST, "Phiên đặt lại mật khẩu đã hết hạn hoặc không hợp lệ."),
    AUTH_PASSWORD_INCORRECT(2016, HttpStatus.BAD_REQUEST, "Mật khẩu hiện tại không chính xác."),
    AUTH_PASSWORD_UNCHANGED(2017, HttpStatus.BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu hiện tại."),
    AUTH_INVALID_DOB(2018, HttpStatus.BAD_REQUEST, "Ngày sinh không hợp lệ."),

    // 3000–3099: User & Friend
    USER_NOT_FOUND(3001, HttpStatus.NOT_FOUND, "Không tìm thấy người dùng."),
    USER_MINOR_SHIELD_LOCKED(3002, HttpStatus.FORBIDDEN, "Tài khoản dưới 18 tuổi được khóa chế độ bảo vệ nghiêm ngặt."),
    USER_INVALID_SHIELD(3003, HttpStatus.BAD_REQUEST, "Chế độ khiên bảo vệ không hợp lệ."),
    USER_INVALID_DISPLAY_NAME(3004, HttpStatus.BAD_REQUEST, "Tên hiển thị không hợp lệ."),
    USER_STRANGER_BLOCKED(3005, HttpStatus.FORBIDDEN, "Người dùng này không nhận tin nhắn từ người lạ."),
    FRIEND_BLOCKED(3006, HttpStatus.FORBIDDEN, "Tương tác giữa hai tài khoản đang bị chặn."),
    FRIEND_NOT_FOUND(3007, HttpStatus.NOT_FOUND, "Không tìm thấy lời mời kết bạn."),
    FRIEND_ALREADY_EXISTS(3008, HttpStatus.CONFLICT, "Hai tài khoản đã có quan hệ bạn bè hoặc lời mời đang chờ."),
    FRIEND_SELF_ACTION(3009, HttpStatus.BAD_REQUEST, "Không thể tự gửi lời mời kết bạn cho chính mình."),
    FRIEND_INVALID_STATE(3010, HttpStatus.CONFLICT, "Lời mời kết bạn không còn ở trạng thái chờ."),

    // 4000–4099: Room & STOMP
    ROOM_NOT_FOUND(4001, HttpStatus.NOT_FOUND, "Không tìm thấy phòng chat."),
    ROOM_NOT_MEMBER(4002, HttpStatus.FORBIDDEN, "Bạn không phải thành viên của phòng chat này."),
    ROOM_OWNER_REQUIRED(4003, HttpStatus.FORBIDDEN, "Chỉ Trưởng phòng mới có quyền thực hiện thao tác này."),
    ROOM_GROUP_ONLY(4004, HttpStatus.BAD_REQUEST, "Thao tác này chỉ áp dụng cho phòng nhóm."),
    ROOM_NON_FRIEND_MEMBER(4005, HttpStatus.FORBIDDEN, "Chỉ có thể thêm bạn bè vào nhóm."),
    ROOM_PIN_LIMIT_EXCEEDED(4006, HttpStatus.BAD_REQUEST, "Bạn chỉ có thể ghim tối đa 5 đoạn chat."),
    ROOM_MESSAGE_NOT_FOUND(4007, HttpStatus.NOT_FOUND, "Không tìm thấy tin nhắn."),
    ROOM_INVALID_METADATA(4008, HttpStatus.BAD_REQUEST, "Thông tin cập nhật phòng không hợp lệ."),
    ROOM_INVALID_MEMBERS(4009, HttpStatus.BAD_REQUEST, "Danh sách thành viên không hợp lệ."),

    // 5000–5099: Media & Moderation
    MEDIA_UNAVAILABLE(5001, HttpStatus.FORBIDDEN, "Phương tiện này không khả dụng."),
    MEDIA_POLICY_REJECTED(5002, HttpStatus.UNPROCESSABLE_ENTITY, "Ảnh chưa đạt chuẩn an toàn của hệ thống, vui lòng chọn ảnh khác."),
    MEDIA_USER_RESTRICTED(5003, HttpStatus.FORBIDDEN, "Tài khoản đang bị hạn chế gửi phương tiện."),
    MEDIA_INVALID_TYPE(5004, HttpStatus.BAD_REQUEST, "Định dạng hoặc kích thước tệp không hợp lệ."),
    MEDIA_NOT_FOUND(5005, HttpStatus.NOT_FOUND, "Không tìm thấy tệp phương tiện."),

    // 6000–6099: Admin & Moderation Queue
    ADMIN_TICKET_NOT_FOUND(6001, HttpStatus.NOT_FOUND, "Không tìm thấy phiếu xử lý."),
    ADMIN_TICKET_ALREADY_CLAIMED(6002, HttpStatus.CONFLICT, "Phiếu xử lý đã có kiểm duyệt viên khác tiếp nhận."),
    ADMIN_TICKET_ALREADY_RESOLVED(6003, HttpStatus.CONFLICT, "Phiếu xử lý đã được hoàn tất trước đó."),
    ADMIN_MODEL_NOT_FOUND(6004, HttpStatus.NOT_FOUND, "Không tìm thấy phiên bản mô hình."),
    ADMIN_CONFIG_NOT_FOUND(6005, HttpStatus.NOT_FOUND, "Không tìm thấy cấu hình AI toàn cục."),
    ADMIN_TICKET_DUPLICATE(6006, HttpStatus.CONFLICT, "Tin nhắn này đã có phiếu khiếu nại hoặc báo cáo cùng loại."),

    // 9000–9099: System, DB & External
    DATA_CONFLICT(9001, HttpStatus.CONFLICT, "Dữ liệu xung đột với bản ghi hiện có."),
    EXT_MAIL_UNAVAILABLE(9002, HttpStatus.SERVICE_UNAVAILABLE, "Dịch vụ gửi email tạm thời không khả dụng."),
    EXT_AI_SERVICE_UNAVAILABLE(9003, HttpStatus.SERVICE_UNAVAILABLE, "Hệ thống kiểm duyệt AI đang bận, vui lòng thử lại sau."),
    EXT_STORAGE_UNAVAILABLE(9004, HttpStatus.SERVICE_UNAVAILABLE, "Kho lưu trữ tệp tạm thời không khả dụng."),
    SYSTEM_INTERNAL_ERROR(9099, HttpStatus.INTERNAL_SERVER_ERROR, "Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.");

    private final int numericCode;
    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(int numericCode, HttpStatus status, String defaultMessage) {
        this.numericCode = numericCode;
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    public int getNumericCode() {
        return numericCode;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getDefaultMessage() {
        return defaultMessage;
    }

    /**
     * Ánh xạ tương thích ngược cho các {@code new ApiException(HttpStatus, String)} cũ.
     */
    public static ErrorCode fromHttpStatus(HttpStatus status) {
        if (status == null) {
            return SYSTEM_INTERNAL_ERROR;
        }
        return switch (status) {
            case BAD_REQUEST -> COMMON_BAD_REQUEST;
            case UNAUTHORIZED -> AUTH_UNAUTHORIZED;
            case FORBIDDEN -> AUTH_FORBIDDEN;
            case NOT_FOUND -> COMMON_NOT_FOUND;
            case CONFLICT -> COMMON_CONFLICT;
            case METHOD_NOT_ALLOWED -> REQ_METHOD_NOT_ALLOWED;
            case UNSUPPORTED_MEDIA_TYPE -> REQ_MEDIA_TYPE_NOT_SUPPORTED;
            case PAYLOAD_TOO_LARGE -> REQ_PAYLOAD_TOO_LARGE;
            case UNPROCESSABLE_ENTITY -> MEDIA_POLICY_REJECTED;
            case TOO_MANY_REQUESTS -> COMMON_TOO_MANY_REQUESTS;
            case SERVICE_UNAVAILABLE -> EXT_AI_SERVICE_UNAVAILABLE;
            default -> SYSTEM_INTERNAL_ERROR;
        };
    }
}
