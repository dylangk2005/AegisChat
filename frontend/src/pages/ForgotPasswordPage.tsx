/**
 * Trang Quên mật khẩu 3 bước (báo trung tính chống dò email) dùng chung AuthSplitLayout.
 * Bước 1: Nhập email nhận OTP -> Bước 2: Xác nhận OTP 6 số -> Bước 3: Đặt mật khẩu mới -> Hoàn tất.
 */
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, CheckCircle2, Eye, EyeOff, KeyRound, MailCheck } from "lucide-react";
import { apiClient } from "@/services/apiClient";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { PasswordRequirements } from "@/components/auth/PasswordRequirements";
import { evaluatePasswordPolicy, PASSWORD_POLICY_ERROR } from "@/utils/passwordPolicy";

type ResetStep = "email" | "otp" | "password" | "done";

export function ForgotPasswordPage() {
  const [step, setStep] = useState<ResetStep>("email");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [passwordSubmitted, setPasswordSubmitted] = useState(false);

  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await apiClient.forgotPassword(cleanedEmail);
      setEmail(res.email);
      setOtpCode("");
      setCooldownSec(res.resendCooldownSeconds);
      setInfo(res.message);
      setStep("otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi yêu cầu lúc này.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldownSec > 0 || resending || !email.trim()) return;
    setResending(true);
    setError(null);
    try {
      const res = await apiClient.forgotPassword(email.trim().toLowerCase());
      setCooldownSec(res.resendCooldownSeconds);
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi lại mã OTP.");
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedCode = otpCode.replace(/\D/g, "");
    if (cleanedCode.length !== 6) {
      setError("Vui lòng nhập đủ 6 chữ số OTP.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.verifyResetOtp(email.trim().toLowerCase(), cleanedCode);
      setResetToken(res.resetToken);
      setPasswordSubmitted(false);
      setInfo(res.message);
      setStep("password");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mã xác nhận không hợp lệ.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordSubmitted(true);
    setError(null);
    if (!evaluatePasswordPolicy(newPassword).isValid) {
      setError(PASSWORD_POLICY_ERROR);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận chưa khớp.");
      return;
    }
    setLoading(true);
    try {
      await apiClient.resetPassword(email.trim().toLowerCase(), resetToken, newPassword);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể đặt lại mật khẩu.");
    } finally {
      setLoading(false);
    }
  };

  if (step === "done") {
    return (
      <AuthSplitLayout mode="login" title="Đặt lại mật khẩu thành công">
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-3.5 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">Mật khẩu của bạn đã được cập nhật</p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                Vì lý do an toàn, toàn bộ các phiên đăng nhập cũ trên các thiết bị khác đã được đăng xuất tự động.
              </p>
            </div>
          </div>

          <Link
            to={`/login?email=${encodeURIComponent(email.trim())}`}
            className="block w-full rounded-lg bg-gradient-to-t from-blue-600 to-blue-500 py-2.5 px-4 text-center text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600"
          >
            Đăng nhập ngay
          </Link>
        </div>
      </AuthSplitLayout>
    );
  }

  if (step === "password") {
    return (
      <AuthSplitLayout
        mode="login"
        title="Mật khẩu mới"
        subtitle="Thiết lập mật khẩu mới an toàn cho tài khoản của bạn."
      >
        <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-4">
          {info && (
            <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>{info}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="reset-new-pwd">
              Mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="reset-new-pwd"
                className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                type={showNewPwd ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập mật khẩu mới"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowNewPwd((v) => !v)}
                aria-label={showNewPwd ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <PasswordRequirements password={newPassword} showErrors={passwordSubmitted} />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="reset-confirm-pwd">
              Xác nhận mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="reset-confirm-pwd"
                className={`w-full rounded-lg border bg-white px-3.5 py-2.5 pr-10 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:outline-none focus:ring-2 ${
                  confirmPassword.length === 0
                    ? "border-gray-200 focus:border-blue-400 focus:ring-blue-500/15"
                    : confirmPassword === newPassword
                      ? "border-emerald-300 focus:border-emerald-400 focus:ring-emerald-500/15"
                      : "border-red-300 focus:border-red-400 focus:ring-red-500/15"
                }`}
                type={showConfirmPwd ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPwd((v) => !v)}
                aria-label={showConfirmPwd ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                {showConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {confirmPassword.length > 0 && confirmPassword !== newPassword && (
              <p className="mt-1.5 text-xs text-red-600">Mật khẩu xác nhận chưa khớp.</p>
            )}
            {confirmPassword.length > 0 && confirmPassword === newPassword && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-emerald-600">
                <Check className="h-3.5 w-3.5" />
                <span>Mật khẩu đã khớp.</span>
              </p>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-gradient-to-t from-blue-600 to-blue-500 py-2.5 px-4 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Đang cập nhật..." : "Đặt lại mật khẩu"}
          </button>
        </form>
      </AuthSplitLayout>
    );
  }

  if (step === "otp") {
    return (
      <AuthSplitLayout mode="login" title="Nhập mã xác nhận">
        <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-3 text-xs text-blue-900">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div>
              <p className="font-medium">Kiểm tra hộp thư của bạn</p>
              <p className="mt-0.5 leading-relaxed text-blue-800/85">
                {info || "Nếu email này đã đăng ký AegisChat, chúng tôi đã gửi mã OTP 6 chữ số tới hộp thư của bạn."}
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="reset-otp-code">
              Mã OTP (6 chữ số)
            </label>
            <input
              id="reset-otp-code"
              className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-3 text-center font-mono text-xl font-semibold tracking-[0.45em] text-gray-900 placeholder:text-gray-300 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              required
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-gradient-to-t from-blue-600 to-blue-500 py-2.5 px-4 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Đang kiểm tra..." : "Xác nhận mã OTP"}
          </button>

          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setError(null);
              }}
              className="inline-flex items-center gap-1 font-medium text-gray-600 hover:text-gray-900 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Đổi email khác</span>
            </button>

            <button
              type="button"
              disabled={cooldownSec > 0 || resending}
              onClick={() => void handleResendOtp()}
              className="font-medium text-blue-600 hover:underline disabled:cursor-not-allowed disabled:text-gray-400 cursor-pointer"
            >
              {cooldownSec > 0 ? `Gửi lại sau ${cooldownSec}s` : resending ? "Đang gửi..." : "Gửi lại mã"}
            </button>
          </div>
        </form>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout
      mode="login"
      title="Quên mật khẩu"
      subtitle="Nhập địa chỉ email đăng ký tài khoản để nhận mã xác nhận đặt lại mật khẩu."
    >
      <form onSubmit={(e) => void handleRequestOtp(e)} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="forgot-email">
            Địa chỉ Email
          </label>
          <input
            id="forgot-email"
            type="email"
            className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            required
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-gradient-to-t from-blue-600 to-blue-500 py-2.5 px-4 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 disabled:opacity-60 cursor-pointer"
        >
          {loading ? "Đang gửi yêu cầu..." : "Gửi mã OTP"}
        </button>

        <div className="pt-2 text-center text-sm text-gray-600">
          <Link to="/login" className="inline-flex items-center gap-1.5 font-medium text-gray-900 underline hover:no-underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Quay lại đăng nhập</span>
          </Link>
        </div>
      </form>
    </AuthSplitLayout>
  );
}
