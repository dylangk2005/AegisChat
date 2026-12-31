/**
 * Bố cục Đăng nhập / Đăng ký được chuyển từ `app/(auth)/layout.tsx` của Cruip Simple Light.
 */
import { useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { CheckCheck, Image as ImageIcon, Send, ShieldCheck } from "lucide-react";

gsap.registerPlugin(useGSAP);

interface AuthSplitLayoutProps {
  mode: "login" | "register";
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AuthSplitLayout({ mode, title, subtitle, children }: AuthSplitLayoutProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      gsap.from(".sl-auth-enter", {
        y: 16,
        opacity: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: "power3.out",
      });
    },
    { scope: rootRef, dependencies: [mode] }
  );

  return (
    <div
      ref={rootRef}
      className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-gray-50 text-gray-900 antialiased"
    >
      <div className="relative flex min-h-screen flex-col">
        {/* Header tối giản giống Simple Light */}
        <header className="absolute top-0 left-0 right-0 z-30">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex h-16 items-center justify-between md:h-20">
              <Link to="/" className="inline-flex items-center gap-2.5" aria-label="AegisChat">
                <img src="/logo.svg" alt="AegisChat" className="h-7 w-7" />
                <span className="text-[15px] font-bold tracking-tight text-gray-900">AegisChat</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="relative flex grow">
          {/* Quầng xanh góc dưới trái */}
          <div
            className="pointer-events-none absolute bottom-0 left-0 -translate-x-1/3"
            aria-hidden="true"
          >
            <div className="h-80 w-80 rounded-full bg-gradient-to-tr from-blue-500 opacity-55 blur-[160px]" />
          </div>

          {/* Cột trái: Form tối giản */}
          <div className="w-full flex flex-col justify-center px-4 sm:px-6">
            <div
              className={`mx-auto w-full ${
                mode === "register"
                  ? "max-w-[460px] py-12 md:py-16"
                  : "max-w-sm py-20 md:py-24"
              }`}
            >
              <div className={`sl-auth-enter ${mode === "register" ? "mb-6" : "mb-8"}`}>
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-gray-900">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-2 text-sm text-gray-600 leading-relaxed">{subtitle}</p>
                )}
              </div>

              <div className="sl-auth-enter">{children}</div>
            </div>
          </div>

          {/* Cột phải: Minh họa chuẩn Simple Light `auth-bg.svg` */}
          <div className="relative my-6 mr-6 hidden w-[540px] xl:w-[572px] shrink-0 overflow-hidden rounded-2xl bg-blue-50 lg:block">
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -ml-24"
              aria-hidden="true"
            >
              <img
                src="/images/simple/auth-bg.svg"
                alt=""
                className="max-w-none w-[1120px] opacity-95"
              />
            </div>

            {/* Thẻ App Glass nổi (phong cách Apple Messages / Telegram) đồng bộ với trang chủ */}
            <div className="sl-auth-enter absolute left-16 xl:left-24 top-1/2 w-[456px] max-w-[calc(100%-64px)] -translate-y-1/2">
              <div className="overflow-hidden rounded-[24px] border border-white/85 bg-white/92 backdrop-blur-xl shadow-[0_28px_70px_-20px_rgba(37,99,235,0.22)] ring-1 ring-slate-900/[0.04]">
                <div className="space-y-3.5 p-5 text-gray-900">
                  {/* App Chat Header trực tiếp, không thanh trình duyệt giả */}
                  <div className="flex items-center justify-between border-b border-slate-100/90 pb-3.5">
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <img
                          src="/images/simple/avatar-04.jpg"
                          alt="Gia đình nhà mình"
                          className="h-10 w-10 rounded-full object-cover ring-2 ring-white shadow-sm"
                        />
                        <span
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                          aria-hidden="true"
                        />
                      </div>
                      <div>
                        <p className="text-[13.5px] font-semibold tracking-tight text-slate-900">
                          Gia đình nhà mình
                        </p>
                        <p className="text-[11.5px] text-slate-500">4 thành viên · Đang hoạt động</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/70 bg-blue-50/90 px-3 py-1 text-[11.5px] font-semibold text-blue-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Trò chuyện an toàn
                    </span>
                  </div>

                  {/* Vùng hội thoại mềm mại */}
                  <div className="space-y-2.5 rounded-2xl bg-[#F5F8FD] p-3.5 text-[12.5px]">
                    <div className="flex items-end gap-2">
                      <img
                        src="/images/simple/avatar-02.jpg"
                        alt="Mẹ"
                        className="h-6 w-6 rounded-full object-cover shadow-sm"
                      />
                      <div className="rounded-2xl rounded-bl-sm border border-slate-200/70 bg-white px-3.5 py-2.5 text-slate-800 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.06)]">
                        Chiều nay mấy giờ con về ăn cơm?
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <div className="rounded-2xl rounded-br-sm bg-gradient-to-br from-blue-500 to-blue-600 px-3.5 py-2.5 text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.42)]">
                        <p>6 giờ con về tới nhà mẹ nhé!</p>
                        <span className="mt-1 flex items-center justify-end gap-1 text-[10px] text-blue-100">
                          17:15 <CheckCheck className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Thanh soạn tin nhắn mô phỏng */}
                  <div className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-3.5 py-2 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)]">
                    <ImageIcon className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="flex-1 truncate text-xs text-slate-400">
                      Nhắn tin cho Gia đình nhà mình...
                    </span>
                    <span
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm"
                      aria-hidden="true"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </div>

              {/* Thẻ nổi nhẹ tạo chiều sâu thị giác */}
              <div className="mt-3.5 flex justify-end">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/90 px-3.5 py-1.5 text-[11.5px] font-medium text-slate-700 shadow-[0_10px_28px_-8px_rgba(15,23,42,0.14)] backdrop-blur-md">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Tự động làm mờ hình ảnh bạo lực</span>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
