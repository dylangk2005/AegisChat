export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_POLICY_ERROR =
  "Mật khẩu phải có ít nhất 8 ký tự, gồm tối thiểu 1 chữ hoa, 1 chữ số và 1 ký tự đặc biệt.";

export interface PasswordPolicyResult {
  minLength: boolean;
  maxLength: boolean;
  hasUppercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  isValid: boolean;
}

export function evaluatePasswordPolicy(password: string): PasswordPolicyResult {
  const minLength = password.length >= PASSWORD_MIN_LENGTH;
  const maxLength = password.length <= PASSWORD_MAX_LENGTH;
  const hasUppercase = /\p{Lu}/u.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^\p{L}\p{N}\s]/u.test(password);

  return {
    minLength,
    maxLength,
    hasUppercase,
    hasNumber,
    hasSpecial,
    isValid: minLength && maxLength && hasUppercase && hasNumber && hasSpecial,
  };
}
