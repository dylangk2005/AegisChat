package com.aegischat.auth;

import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;

/**
 * Quy tắc độ mạnh mật khẩu dùng chung cho đăng ký, đặt lại mật khẩu và đổi mật khẩu.
 *
 * <p>Yêu cầu: từ 8 đến 128 ký tự, gồm tối thiểu 1 chữ in hoa, 1 chữ số và 1 ký tự đặc biệt
 * (không tính khoảng trắng là ký tự đặc biệt).
 */
public final class PasswordPolicy {

    public static final int MIN_LENGTH = 8;
    public static final int MAX_LENGTH = 128;
    public static final String POLICY_MESSAGE =
            "Mật khẩu phải có ít nhất 8 ký tự, gồm tối thiểu 1 chữ hoa, 1 chữ số và 1 ký tự đặc biệt.";

    private PasswordPolicy() {}

    public static boolean isValid(String password) {
        if (password == null || password.length() < MIN_LENGTH || password.length() > MAX_LENGTH) {
            return false;
        }
        boolean hasUpper = false;
        boolean hasDigit = false;
        boolean hasSpecial = false;

        for (int i = 0; i < password.length(); ) {
            int cp = password.codePointAt(i);
            i += Character.charCount(cp);

            if (Character.isUpperCase(cp)) {
                hasUpper = true;
            } else if (cp >= '0' && cp <= '9') {
                hasDigit = true;
            } else if (!Character.isLetterOrDigit(cp) && !Character.isWhitespace(cp)) {
                hasSpecial = true;
            }
        }
        return hasUpper && hasDigit && hasSpecial;
    }

    public static void validateOrThrow(String password) {
        if (!isValid(password)) {
            throw new ApiException(ErrorCode.REQ_VALIDATION_FAILED, POLICY_MESSAGE);
        }
    }
}
