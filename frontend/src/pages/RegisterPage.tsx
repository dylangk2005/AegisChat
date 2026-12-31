/**
 * Trang đăng ký tài khoản mới và xác thực email bằng mã OTP 6 chữ số qua Gmail SMTP.
 */
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Check, Eye, EyeOff, MailCheck } from "lucide-react";
import { apiClient, apiStorage } from "@/services/apiClient";
import type { UserProfile } from "@/types/chat";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { PasswordRequirements } from "@/components/auth/PasswordRequirements";
import { ONBOARDING_JUST_REGISTERED_KEY } from "@/components/chat/OnboardingCarouselModal";
import { evaluatePasswordPolicy, PASSWORD_POLICY_ERROR } from "@/utils/passwordPolicy";

interface RegisterPageProps {
  onLoggedIn: (user: UserProfile) => void;
}

export function RegisterPage({ onLoggedIn }: RegisterPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const verifyEmailParam = searchParams.get("verify")?.trim() || "";

  const [step, setStep] = useState<"form" | "otp">(verifyEmailParam ? "otp" : "form");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState(verifyEmailParam);
  const [dateOfBirth, setDateOfBirth] = useState("");
  const todayIso = new Date().toISOString().split("T")[0];
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [otpCode, setOtpCode] = useState("");
  const [resent, setResent] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    setResent(false);

    if (!evaluatePasswordPolicy(password).isValid) {
      setError(PASSWORD_POLICY_ERROR);
      return;
    }
    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận chưa khớp.");
      return;
    }

    setLoading(true);
    try {
      const res = await apiClient.register({
        username: username.trim(),
        email: email.trim(),
        password,
        dateOfBirth,
        displayName: displayName.trim() || undefined,
      });
      setEmail(res.email);
      setOtpCode("");
      setCooldownSec(res.resendCooldownSeconds);
      setResent(false);
      setStep("otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng ký thất bại.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = otpCode.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      setError("Vui lòng nhập đủ 6 chữ số OTP.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const auth = await apiClient.verifyEmail(email.trim(), cleaned);
      apiStorage.setSession(auth);
      try {
        sessionStorage.setItem(ONBOARDING_JUST_REGISTERED_KEY, auth.userProfile.id);
      } catch {
        /* ignore storage errors */
      }
      onLoggedIn(auth.userProfile);
      navigate("/chat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xác thực OTP thất bại.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldownSec > 0 || resending || !email.trim()) return;
    setResending(true);
    setError(null);
    setResent(false);
    try {
      const res = await apiClient.resendVerification(email.trim());
      setCooldownSec(res.resendCooldownSeconds);
      setResent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi lại mã xác thực.");
    } finally {
      setResending(false);
    }
  };

  if (step === "otp") {
    return (
      <AuthSplitLayout mode="register" title="Xác thực email">
        <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-3 text-xs text-blue-900">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div>
              <p className="font-medium">Kiểm tra hộp thư của bạn</p>
              <p className="mt-0.5 leading-relaxed text-blue-800/85">
                {resent ? "Đã gửi lại mã xác thực OTP mới tới " : "Mã xác thực OTP 6 chữ số đã được gửi tới "}
                <strong className="font-semibold text-blue-950">{email}</strong>. Mã có hiệu lực trong 10 phút.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="otp-code">
              Mã OTP (6 chữ số)
            </label>
            <input
              id="otp-code"
              className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-3 text-center font-mono text-xl font-semibold tracking-[0.45em] text-gray-900 placeholder:text-gray-300 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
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
            disabled={loading || otpCode.length !== 6}
            className="w-full rounded-lg bg-gradient-to-t from-blue-600 to-blue-500 py-2.5 px-4 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Đang xác thực..." : "Xác nhận & Đăng nhập"}
          </button>

          <div className="flex items-center justify-between text-xs text-gray-600">
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={cooldownSec > 0 || resending}
              className="font-medium text-blue-600 hover:underline disabled:text-gray-400 disabled:no-underline cursor-pointer"
            >
              {resending
                ? "Đang gửi lại..."
                : cooldownSec > 0
                  ? `Gửi lại mã sau ${cooldownSec}s`
                  : "Gửi lại mã OTP"}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("form");
                setError(null);
              }}
              className="text-gray-500 hover:text-gray-900 underline hover:no-underline cursor-pointer"
            >
              Quay lại đăng ký
            </button>
          </div>
        </form>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout mode="register" title="Tạo tài khoản mới">
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-gray-700"
                htmlFor="reg-username"
              >
                Tên đăng nhập
              </label>
              <input
                id="reg-username"
                className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập tên đăng nhập"
                required
              />
            </div>

            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-gray-700"
                htmlFor="reg-displayname"
              >
                Tên hiển thị
              </label>
              <input
                id="reg-displayname"
                className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Nhập tên hiển thị"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="reg-email">
                Email
              </label>
              <input
                id="reg-email"
                className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Nhập địa chỉ email"
                required
              />
            </div>

            <div className="sm:col-span-5">
              <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="reg-dob">
                Ngày sinh
              </label>
              <input
                id="reg-dob"
                className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                type="date"
                min="1900-01-01"
                max={todayIso}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label
              className="mb-1.5 block text-sm font-medium text-gray-700"
              htmlFor="reg-password"
            >
              Mật khẩu
            </label>
            <div className="relative">
              <input
                id="reg-password"
                className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <PasswordRequirements password={password} showErrors={submitted} />
          </div>

          <div>
            <label
              className="mb-1.5 block text-sm font-medium text-gray-700"
              htmlFor="reg-confirm-password"
            >
              Xác nhận mật khẩu
            </label>
            <div className="relative">
              <input
                id="reg-confirm-password"
                className={`w-full rounded-lg border bg-white px-3.5 py-2.5 pr-10 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:outline-none focus:ring-2 ${
                  confirmPassword.length === 0
                    ? "border-gray-200 focus:border-blue-400 focus:ring-blue-500/15"
                    : confirmPassword === password
                      ? "border-emerald-300 focus:border-emerald-400 focus:ring-emerald-500/15"
                      : "border-red-300 focus:border-red-400 focus:ring-red-500/15"
                }`}
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                aria-label={showConfirmPassword ? "Ẩn xác nhận mật khẩu" : "Hiện xác nhận mật khẩu"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {confirmPassword.length > 0 && confirmPassword !== password && (
              <p className="mt-1.5 text-xs text-red-600">Mật khẩu xác nhận chưa khớp.</p>
            )}
            {confirmPassword.length > 0 && confirmPassword === password && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-emerald-600">
                <Check className="h-3.5 w-3.5" />
                <span>Mật khẩu đã khớp.</span>
              </p>
            )}
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="mt-5">
          <button
            type="submit"
            disabled={loading}
            className="h-[44px] w-full rounded-full bg-gradient-to-t from-blue-600 to-blue-500 px-4 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Đang tạo tài khoản..." : "Tạo tài khoản"}
          </button>
        </div>

        <GoogleAuthButton
          mode="register"
          onAuthenticated={(profile) => {
            onLoggedIn(profile);
            navigate("/chat");
          }}
          onError={setError}
        />

        <div className="mt-4 text-center text-sm text-gray-600">
          Đã có tài khoản?{" "}
          <Link to="/login" className="font-medium text-gray-900 underline hover:no-underline">
            Đăng nhập
          </Link>
        </div>
      </form>
    </AuthSplitLayout>
  );
}
