/**
 * Thanh điều hướng nổi gọn gàng theo chuẩn Cruip Simple Light.
 */
import { Link } from "react-router-dom";
import type { UserProfile } from "@/types/chat";

interface SimpleHeaderProps {
  user: UserProfile | null;
}

export function SimpleHeader({ user }: SimpleHeaderProps) {
  return (
    <header className="fixed top-2 left-0 right-0 z-30 md:top-6">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="sl-header-bar flex h-14 items-center justify-between gap-3 rounded-2xl bg-white/90 px-3 shadow-lg shadow-black/[0.03] backdrop-blur-sm">
          <div className="flex flex-1 items-center">
            <Link to="/" className="inline-flex items-center gap-2.5 pl-1" aria-label="AegisChat">
              <img src="/logo.svg" alt="AegisChat" className="h-7 w-7" />
              <span className="text-[15px] font-bold tracking-tight text-gray-900">AegisChat</span>
            </Link>
          </div>

          <ul className="flex flex-1 items-center justify-end gap-2.5">
            {user ? (
              <li>
                <Link
                  to="/chat"
                  className="inline-flex items-center justify-center rounded-lg bg-gray-900 px-3.5 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-gray-800 whitespace-nowrap"
                >
                  Vào đoạn chat
                </Link>
              </li>
            ) : (
              <>
                <li>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center rounded-lg bg-white px-3.5 py-1.5 text-sm font-medium text-gray-800 shadow-sm border border-gray-200/80 transition hover:bg-gray-50 whitespace-nowrap"
                  >
                    Đăng nhập
                  </Link>
                </li>
                <li>
                  <Link
                    to="/register"
                    className="inline-flex items-center justify-center rounded-lg bg-gray-900 px-3.5 py-1.5 text-sm font-medium text-gray-100 shadow-sm transition hover:bg-gray-800 whitespace-nowrap"
                  >
                    Đăng ký
                  </Link>
                </li>
              </>
            )}
          </ul>
        </div>
      </div>
    </header>
  );
}
