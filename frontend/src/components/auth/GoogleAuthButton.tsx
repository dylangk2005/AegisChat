/**
 * Nút đăng nhập / đăng ký bằng Google Identity Services (ID Token).
 * - Đọc sẵn VITE_GOOGLE_CLIENT_ID từ .env (không chờ API) + preload GSI script -> hiển thị tức thì, không giật layout.
 * - Giao diện pill bo tròn full-width đồng bộ 100% với form AegisChat; lớp nút Google chính chủ phủ trong suốt bên trên.
 * - Tài khoản mới lần đầu chuyển sang màn hình trắng toàn trang (createPortal) 3 nhịp mượt mà: Chào mừng -> Tên -> Ngày sinh.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ApiError, apiClient, apiStorage } from "@/services/apiClient";
import type { UserProfile } from "@/types/chat";
import { ONBOARDING_JUST_REGISTERED_KEY } from "@/components/chat/OnboardingCarouselModal";

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityApi {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
        auto_select?: boolean;
        cancel_on_tap_outside?: boolean;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          theme?: "outline" | "filled_blue" | "filled_black";
          size?: "large" | "medium" | "small";
          shape?: "rectangular" | "pill" | "circle" | "square";
          text?: "signin_with" | "signup_with" | "continue_with" | "signin";
          locale?: string;
          width?: number;
        }
      ) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityApi;
  }
}

let gsiScriptPromise: Promise<void> | null = null;
let googleConfigPromise: Promise<{ enabled: boolean; clientId: string }> | null = null;

function getCachedGoogleConfig(): Promise<{ enabled: boolean; clientId: string }> {
  if (!googleConfigPromise) {
    googleConfigPromise = apiClient.getGoogleAuthConfig().catch(() => ({ enabled: false, clientId: "" }));
  }
  return googleConfigPromise;
}

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiScriptPromise) return gsiScriptPromise;
  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-aegis-gsi="true"]');
    if (existing) {
      if (window.google?.accounts?.id) {
        resolve();
        return;
      }
      const onLoad = () => resolve();
      const onError = () => reject(new Error("Không tải được Google Identity Services."));
      existing.addEventListener("load", onLoad, { once: true });
      existing.addEventListener("error", onError, { once: true });
      const poll = window.setInterval(() => {
        if (window.google?.accounts?.id) {
          window.clearInterval(poll);
          resolve();
        }
      }, 60);
      window.setTimeout(() => window.clearInterval(poll), 6000);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.dataset.aegisGsi = "true";
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error("Không tải được dịch vụ đăng nhập Google."));
    };
    document.head.appendChild(script);
  });
  return gsiScriptPromise;
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

interface GoogleAuthButtonProps {
  mode: "login" | "register";
  rememberMe?: boolean;
  onAuthenticated: (profile: UserProfile, isNewUser: boolean) => void;
  onError: (msg: string | null) => void;
}

interface PendingOnboarding {
  idToken: string;
  email: string;
  displayName: string;
  username: string;
}

type OnboardStep = "welcome" | "profile" | "dob";

const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/;

export function GoogleAuthButton({
  mode,
  rememberMe = false,
  onAuthenticated,
  onError
}: GoogleAuthButtonProps) {
  const buttonContainerRef = useRef<HTMLDivElement | null>(null);
  const rememberMeRef = useRef(rememberMe);
  const onAuthenticatedRef = useRef(onAuthenticated);
  const onErrorRef = useRef(onError);
  rememberMeRef.current = rememberMe;
  onAuthenticatedRef.current = onAuthenticated;
  onErrorRef.current = onError;

  const [clientId, setClientId] = useState<string>(() => {
    const envId = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_GOOGLE_CLIENT_ID;
    return envId?.trim() || "";
  });
  const [disabledByConfig, setDisabledByConfig] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<PendingOnboarding | null>(null);
  const [onboardStep, setOnboardStep] = useState<OnboardStep>("welcome");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [stepError, setStepError] = useState<string | null>(null);
  const todayIso = new Date().toISOString().split("T")[0];

  useEffect(() => {
    if (clientId) return;
    let active = true;
    void getCachedGoogleConfig().then((cfg) => {
      if (!active) return;
      if (cfg.enabled && cfg.clientId) setClientId(cfg.clientId.trim());
      else setDisabledByConfig(true);
    });
    return () => {
      active = false;
    };
  }, [clientId]);

  useEffect(() => {
    if (!pending) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        setPending(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending, loading]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    const handleCredential = async (resp: GoogleCredentialResponse) => {
      const idToken = resp.credential?.trim();
      if (!idToken) {
        onErrorRef.current("Không nhận được mã xác thực từ Google.");
        return;
      }
      setLoading(true);
      onErrorRef.current(null);
      try {
        const res = await apiClient.googleAuth({
          idToken,
          rememberMe: rememberMeRef.current
        });
        if (res.status === "AUTHENTICATED" && res.accessToken && res.userProfile) {
          apiStorage.setSession({
            accessToken: res.accessToken,
            refreshToken: "",
            userProfile: res.userProfile
          });
          onAuthenticatedRef.current(res.userProfile, false);
          return;
        }
        if (res.status === "NEEDS_ONBOARDING" && res.onboarding) {
          setPending({
            idToken,
            email: res.onboarding.email,
            displayName: res.onboarding.displayName,
            username: res.onboarding.suggestedUsername
          });
          setOnboardStep("welcome");
          setDateOfBirth("");
          setStepError(null);
          return;
        }
        onErrorRef.current("Phản hồi đăng nhập Google không hợp lệ.");
      } catch (err) {
        onErrorRef.current(err instanceof Error ? err.message : "Đăng nhập bằng Google thất bại.");
      } finally {
        setLoading(false);
      }
    };

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id || !buttonContainerRef.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (r) => void handleCredential(r),
          auto_select: false,
          cancel_on_tap_outside: true
        });
        const container = buttonContainerRef.current;
        container.innerHTML = "";
        window.google.accounts.id.renderButton(container, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: mode === "register" ? "signup_with" : "signin_with",
          locale: "vi",
          width: 400
        });
      })
      .catch((err) => {
        if (!cancelled) onErrorRef.current(err instanceof Error ? err.message : "Không tải được nút Google.");
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, mode]);

  const handleProfileNext = (e: FormEvent) => {
    e.preventDefault();
    if (!pending) return;
    const cleanName = pending.displayName.trim();
    const cleanUsername = pending.username.trim();
    if (cleanName.length < 2 || cleanName.length > 50) {
      setStepError("Tên hiển thị cần từ 2 đến 50 ký tự.");
      return;
    }
    if (!USERNAME_RE.test(cleanUsername)) {
      setStepError("Tên đăng nhập gồm 3–30 ký tự chữ, số hoặc dấu gạch dưới (_).");
      return;
    }
    setStepError(null);
    setOnboardStep("dob");
  };

  const handleCompleteOnboarding = async (e: FormEvent) => {
    e.preventDefault();
    if (!pending) return;
    if (!dateOfBirth) {
      setStepError("Vui lòng chọn ngày sinh của bạn.");
      return;
    }
    setLoading(true);
    setStepError(null);
    try {
      const res = await apiClient.googleAuth({
        idToken: pending.idToken,
        rememberMe: rememberMeRef.current,
        dateOfBirth,
        username: pending.username.trim(),
        displayName: pending.displayName.trim()
      });
      if (res.status === "AUTHENTICATED" && res.accessToken && res.userProfile) {
        apiStorage.setSession({
          accessToken: res.accessToken,
          refreshToken: "",
          userProfile: res.userProfile
        });
        try {
          sessionStorage.setItem(ONBOARDING_JUST_REGISTERED_KEY, res.userProfile.id);
        } catch {
          // ignore storage errors
        }
        setPending(null);
        onAuthenticatedRef.current(res.userProfile, true);
        return;
      }
      setStepError("Không thể hoàn tất tạo tài khoản. Vui lòng thử lại.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Hoàn tất đăng ký thất bại.";
      setStepError(msg);
      if (err instanceof ApiError && err.code === "AUTH_USERNAME_EXISTS") {
        setOnboardStep("profile");
      }
    } finally {
      setLoading(false);
    }
  };

  if (disabledByConfig) return null;

  const label = loading
    ? "Đang xác thực với Google..."
    : mode === "register"
      ? "Đăng ký bằng Google"
      : "Đăng nhập bằng Google";

  return (
    <>
      <div className="my-3.5 flex items-center gap-3 text-xs text-gray-400">
        <span className="h-px flex-1 bg-gray-200" />
        <span>hoặc</span>
        <span className="h-px flex-1 bg-gray-200" />
      </div>

      <div
        className={`relative h-[44px] w-full overflow-hidden rounded-full border border-gray-200 bg-white shadow-sm transition hover:border-gray-300 hover:bg-gray-50 ${
          loading ? "pointer-events-none opacity-65" : ""
        }`}
      >
        <div className="pointer-events-none flex h-full w-full items-center justify-center gap-2.5 px-4 text-sm font-medium text-gray-700">
          <GoogleMark />
          <span>{label}</span>
        </div>

        <div
          ref={buttonContainerRef}
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center opacity-[0.01] cursor-pointer"
          style={{ transform: "scale(1.35)", transformOrigin: "center" }}
        />
      </div>

      {pending &&
        createPortal(
          <div className="g-onboard-screen" role="dialog" aria-modal="true" aria-label="Thiết lập tài khoản">
            {/* Thanh đầu trang tối giản */}
            <header className="flex items-center px-8 py-6">
              <div className="inline-flex items-center gap-2.5">
                <img src="/logo.svg" alt="AegisChat" className="h-8 w-8" />
                <span className="text-base font-bold tracking-tight text-slate-900">AegisChat</span>
              </div>
            </header>

            {/* Vùng nội dung trắng tinh căn giữa */}
            <main className="flex flex-1 items-center justify-center px-6 pb-20">
              <div className={`w-full ${onboardStep === "welcome" ? "max-w-[560px]" : "max-w-[420px]"}`}>
                {onboardStep === "welcome" && (
                  <div key="welcome" className="text-center">
                    <h1 className="g-onboard-stagger-1 text-3xl font-bold tracking-tight text-slate-900 sm:text-[38px]">
                      Chào <span className="text-blue-600">{pending.displayName}</span>,
                    </h1>
                    <p className="g-onboard-stagger-2 mt-4 text-[17px] leading-relaxed text-slate-700 sm:text-lg [text-wrap:balance]">
                      Cùng làm vài bước ngắn để hoàn tất thiết lập tài khoản nhé.
                    </p>
                    <div className="g-onboard-stagger-3 mt-8 flex flex-col items-center gap-3.5">
                      <button
                        type="button"
                        onClick={() => {
                          setStepError(null);
                          setOnboardStep("profile");
                        }}
                        className="inline-flex h-[46px] items-center justify-center gap-2 rounded-full bg-gradient-to-t from-blue-600 to-blue-500 px-8 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 cursor-pointer"
                      >
                        <span>Bắt đầu ngay</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPending(null)}
                        className="text-xs font-medium text-slate-500 transition hover:text-slate-700 cursor-pointer"
                      >
                        Dùng tài khoản khác
                      </button>
                    </div>
                  </div>
                )}

                {onboardStep === "profile" && (
                  <form key="profile" onSubmit={handleProfileNext} className="g-onboard-step">
                    <div className="mb-6">
                      <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-400">
                        <span>Bước 1 / 2</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <span className="h-1 rounded-full bg-blue-600" />
                        <span className="h-1 rounded-full bg-slate-200" />
                      </div>
                    </div>

                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                      Bạn muốn mọi người gọi mình là gì?
                    </h1>

                    <div className="mt-6 space-y-4">
                      <div>
                        <label
                          htmlFor="g-onboard-name"
                          className="mb-1.5 block text-sm font-medium text-slate-700"
                        >
                          Tên hiển thị
                        </label>
                        <input
                          id="g-onboard-name"
                          autoFocus
                          className="h-[44px] w-full rounded-full border border-slate-200 bg-white px-4 text-sm text-slate-900 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                          value={pending.displayName}
                          onChange={(e) => setPending({ ...pending, displayName: e.target.value })}
                          minLength={2}
                          maxLength={50}
                          required
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="g-onboard-username"
                          className="mb-1.5 block text-sm font-medium text-slate-700"
                        >
                          Tên đăng nhập
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                            @
                          </span>
                          <input
                            id="g-onboard-username"
                            className="h-[44px] w-full rounded-full border border-slate-200 bg-white pl-8 pr-4 text-sm text-slate-900 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                            value={pending.username}
                            onChange={(e) => setPending({ ...pending, username: e.target.value })}
                            pattern="[a-zA-Z0-9_]{3,30}"
                            title="Gồm 3–30 ký tự chữ, số hoặc dấu gạch dưới (_)"
                            required
                          />
                        </div>
                      </div>
                    </div>

                    {stepError && (
                      <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                        {stepError}
                      </div>
                    )}

                    <div className="mt-7 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setStepError(null);
                          setOnboardStep("welcome");
                        }}
                        className="inline-flex h-[44px] items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 cursor-pointer"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Quay lại</span>
                      </button>
                      <button
                        type="submit"
                        className="inline-flex h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-t from-blue-600 to-blue-500 px-6 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 cursor-pointer"
                      >
                        <span>Tiếp tục</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                )}

                {onboardStep === "dob" && (
                  <form key="dob" onSubmit={(e) => void handleCompleteOnboarding(e)} className="g-onboard-step">
                    <div className="mb-6">
                      <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-400">
                        <span>Bước 2 / 2</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <span className="h-1 rounded-full bg-blue-600" />
                        <span className="h-1 rounded-full bg-blue-600" />
                      </div>
                    </div>

                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                      Ngày sinh của bạn là khi nào?
                    </h1>

                    <div className="mt-6">
                      <label htmlFor="g-onboard-dob" className="mb-1.5 block text-sm font-medium text-slate-700">
                        Ngày sinh
                      </label>
                      <input
                        id="g-onboard-dob"
                        autoFocus
                        type="date"
                        min="1900-01-01"
                        max={todayIso}
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        required
                        className="h-[46px] w-full rounded-full border border-slate-200 bg-white px-4 text-sm text-slate-900 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                      />
                    </div>

                    {stepError && (
                      <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                        {stepError}
                      </div>
                    )}

                    <div className="mt-7 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => {
                          setStepError(null);
                          setOnboardStep("profile");
                        }}
                        className="inline-flex h-[44px] items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Quay lại</span>
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="inline-flex h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-t from-blue-600 to-blue-500 px-6 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 disabled:opacity-60 cursor-pointer"
                      >
                        <span>{loading ? "Đang tạo..." : "Hoàn tất & Vào chat"}</span>
                        {!loading && <ArrowRight className="h-4 w-4" />}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </main>
          </div>,
          document.body
        )}
    </>
  );
}
