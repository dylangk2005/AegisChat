/**
 * Bố cục Đăng nhập / Đăng ký được chuyển từ `app/(auth)/layout.tsx` của Cruip Simple Light.
 */
import { useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { CheckCheck, Lock, ShieldCheck } from "lucide-react";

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
            <div className="mx-auto w-full max-w-sm py-20 md:py-24">
              <div className="sl-auth-enter mb-8">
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

            {/* Cửa sổ preview sáng (macOS Light) đồng bộ với trang chủ */}
            <div className="sl-auth-enter absolute left-20 xl:left-24 top-1/2 w-[470px] -translate-y-1/2">
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.14)] ring-1 ring-slate-900/[0.04]">
                <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/90 px-3.5 py-2">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200/80 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500">
                    <Lock className="h-3 w-3 text-slate-400" />
                    <span>aegischat.app</span>
                  </div>
                </div>

                <div className="space-y-3 bg-white p-4 text-gray-900">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2.5">
                      <img
                        src="/images/simple/avatar-04.jpg"
                        alt="Gia đình nhà mình"
                        className="h-8 w-8 rounded-full object-cover"
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-900">Gia đình nhà mình</p>
                        <p className="text-[11px] text-slate-500">4 thành viên · Trò chuyện riêng</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200/70 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Khiên bảo vệ
                    </span>
                  </div>

                  <div className="space-y-2 rounded-xl bg-[#F4F7FB] p-3 text-xs">
                    <div className="flex items-end gap-2">
                      <img
                        src="/images/simple/avatar-02.jpg"
                        alt="Mẹ"
                        className="h-6 w-6 rounded-full object-cover"
                      />
                      <div className="rounded-2xl rounded-bl-sm border border-slate-200/70 bg-white px-3 py-2 text-slate-800 shadow-sm">
                        Chiều nay mấy giờ con về ăn cơm?
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <div className="rounded-2xl rounded-br-sm bg-blue-600 px-3 py-2 text-white shadow-sm">
                        <p>6 giờ con về tới nhà mẹ nhé!</p>
                        <span className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-blue-100">
                          17:15 <CheckCheck className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
