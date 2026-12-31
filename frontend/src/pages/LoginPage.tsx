/**
 * Trang đăng nhập AegisChat theo phong cách Cruip Simple Light kết nối API thật.
 * Hỗ trợ Ghi nhớ đăng nhập (HttpOnly Cookie 30 ngày vs Session Cookie) và để trống mặc định form.
 */
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { ApiError, apiClient, apiStorage } from "@/services/apiClient";
import type { UserProfile } from "@/types/chat";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

interface LoginPageProps {
  onLoggedIn: (user: UserProfile) => void;
}

const SAMPLE_ACCOUNTS = [
  { username: "hai", label: "hai" },
  { username: "tam", label: "tam" },
  { username: "nam", label: "nam" },
  { username: "kid_demo", label: "kid_demo (<18)" },
  { username: "linh_ngo", label: "linh_ngo" },
  { username: "spam_demo", label: "spam_demo (42đ)" },
  { username: "admin", label: "admin" },
  { username: "superadmin", label: "superadmin" },
];

export function LoginPage({ onLoggedIn }: LoginPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialEmail = searchParams.get("email")?.trim() || "";

  const [usernameOrEmail, setUsernameOrEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showSamples, setShowSamples] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setUnverifiedEmail(null);
    try {
      const auth = await apiClient.login(usernameOrEmail.trim(), password, rememberMe);
      apiStorage.setSession(auth);
      onLoggedIn(auth.userProfile);
      navigate("/chat");
    } catch (err) {
      if (err instanceof ApiError && err.code === "AUTH_EMAIL_NOT_VERIFIED") {
        const detailEmail = typeof err.details?.email === "string" ? err.details.email : "";
        setUnverifiedEmail(detailEmail || (usernameOrEmail.includes("@") ? usernameOrEmail.trim() : ""));
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Đăng nhập thất bại.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      mode="login"
      title="Đăng nhập"
      subtitle="Tiếp tục cuộc trò chuyện trên AegisChat."
    >
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="space-y-4">
          <div>
            <label
              className="mb-1.5 block text-sm font-medium text-gray-700"
              htmlFor="login-username"
            >
              Tên đăng nhập hoặc Email
            </label>
            <input
              id="login-username"
              className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              value={usernameOrEmail}
              onChange={(e) => setUsernameOrEmail(e.target.value)}
              placeholder="Nhập tên đăng nhập hoặc email"
              autoComplete="username"
              required
            />
          </div>

          <div>
            <label
              className="mb-1.5 block text-sm font-medium text-gray-700"
              htmlFor="login-password"
            >
              Mật khẩu
            </label>
            <div className="relative">
              <input
                id="login-password"
                className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-gray-900 placeholder:text-gray-400 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                autoComplete="current-password"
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
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label
              htmlFor="login-remember"
              className="inline-flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-gray-600"
            >
              <input
                id="login-remember"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Ghi nhớ đăng nhập</span>
            </label>

            <Link
              to="/forgot-password"
              className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
            >
              Quên mật khẩu?
            </Link>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            <p>{error}</p>
            {unverifiedEmail !== null && (
              <Link
                to={`/register?verify=${encodeURIComponent(unverifiedEmail)}`}
                className="mt-1.5 inline-block font-semibold text-blue-700 underline hover:no-underline"
              >
                Nhập mã OTP xác thực email ngay
              </Link>
            )}
          </div>
        )}

        <div className="mt-5">
          <button
            type="submit"
            disabled={loading}
            className="h-[44px] w-full rounded-full bg-gradient-to-t from-blue-600 to-blue-500 px-4 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Đang xác thực..." : "Đăng nhập"}
          </button>
        </div>

        <GoogleAuthButton
          mode="login"
          rememberMe={rememberMe}
          onAuthenticated={(profile) => {
            onLoggedIn(profile);
            navigate("/chat");
          }}
          onError={(msg) => {
            setUnverifiedEmail(null);
            setError(msg);
          }}
        />

        {/* Tài khoản dùng thử thu gọn */}
        <div className="mt-4 rounded-lg border border-gray-200/80 bg-white px-3.5 py-2.5 shadow-sm">
          <button
            type="button"
            onClick={() => setShowSamples((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-medium text-gray-600 cursor-pointer"
          >
            <span>Tài khoản demo nhanh</span>
            <ChevronDown
              className={`h-4 w-4 text-gray-400 transition-transform ${
                showSamples ? "rotate-180" : ""
              }`}
            />
          </button>

          {showSamples && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SAMPLE_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  onClick={() => {
                    setUsernameOrEmail(acc.username);
                    setPassword("Aegis@2026");
                    setError(null);
                  }}
                  className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 text-center text-sm text-gray-600">
          Chưa có tài khoản?{" "}
          <Link to="/register" className="font-medium text-gray-900 underline hover:no-underline">
            Đăng ký ngay
          </Link>
        </div>
      </form>
    </AuthSplitLayout>
  );
}
