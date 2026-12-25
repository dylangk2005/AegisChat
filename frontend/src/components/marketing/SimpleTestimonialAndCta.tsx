/**
 * Trích dẫn người dùng, khối CTA tối nền sọc và Footer biên tập chuyển từ Simple Light.
 */
import { Link } from "react-router-dom";
import type { UserProfile } from "@/types/chat";

interface SimpleTestimonialAndCtaProps {
  user: UserProfile | null;
}

export function SimpleTestimonialAndCta({ user }: SimpleTestimonialAndCtaProps) {
  return (
    <>
      {/* Trích dẫn lớn (large-testimonial.tsx) */}
      <section>
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <div className="py-14 md:py-24 sl-scroll-reveal">
            <div className="space-y-4 text-center">
              <div className="relative inline-flex">
                <svg
                  className="absolute -left-6 -top-2 -z-10"
                  width={40}
                  height={49}
                  viewBox="0 0 40 49"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M22.7976 -0.000136375L39.9352 23.4746L33.4178 31.7234L13.7686 11.4275L22.7976 -0.000136375ZM9.34947 17.0206L26.4871 40.4953L19.9697 48.7441L0.320491 28.4482L9.34947 17.0206Z"
                    fill="#D1D5DB"
                  />
                </svg>
                <img
                  src="/images/simple/large-testimonial.jpg"
                  width={48}
                  height={48}
                  alt="Minh Quân"
                  className="h-12 w-12 rounded-full object-cover"
                />
              </div>

              <p className="text-2xl font-bold tracking-tight text-gray-900 leading-snug">
                “Giao diện nhắn tin thoáng và dễ làm quen. Có thêm chế độ hạn chế{" "}
                <em className="italic text-gray-500 font-semibold">
                  nội dung không phù hợp cho tài khoản nhỏ tuổi
                </em>{" "}
                nên cả nhà dùng chung cũng tiện hơn nhiều.”
              </p>

              <div className="text-sm font-medium text-gray-500">
                <span className="text-gray-800">Minh Quân</span>{" "}
                <span className="text-gray-400">/</span>{" "}
                <span className="text-blue-600">Phụ huynh &amp; Trưởng nhóm dự án</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Khối CTA (cta.tsx) */}
      <section>
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-12">
          <div className="sl-scroll-reveal relative overflow-hidden rounded-2xl bg-gray-900 text-center shadow-xl">
            {/* Quầng sáng đáy */}
            <div
              className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2"
              aria-hidden="true"
            >
              <div className="h-56 w-[480px] rounded-full border-[20px] border-blue-500/70 blur-3xl" />
            </div>

            {/* Sọc nền tối */}
            <div
              className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 opacity-90"
              aria-hidden="true"
            >
              <img src="/images/simple/stripes-dark.svg" alt="" className="max-w-none w-[768px]" />
            </div>

            <div className="relative z-10 px-4 py-12 md:px-12 md:py-20">
              <h2 className="sl-hairline-y-dark mx-auto mb-8 max-w-2xl py-3 text-3xl font-bold tracking-tight text-gray-100 md:mb-10 md:text-4xl">
                Bắt đầu cuộc trò chuyện gọn nhẹ cùng AegisChat
              </h2>
              <div className="mx-auto max-w-xs sm:flex sm:max-w-none sm:justify-center">
                <Link
                  to={user ? "/chat" : "/register"}
                  className="group inline-flex w-full items-center justify-center rounded-lg bg-gradient-to-t from-blue-600 to-blue-500 px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 sm:w-auto"
                >
                  <span className="inline-flex items-center">
                    {user ? "Mở đoạn chat" : "Tạo tài khoản ngay"}
                    <span className="ml-1.5 tracking-normal text-blue-200 transition-transform group-hover:translate-x-0.5">
                      -&gt;
                    </span>
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer gọn gàng (footer.tsx) */}
      <footer>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="sl-hairline-t grid gap-8 py-8 sm:grid-cols-12 md:py-12">
            <div className="space-y-2.5 sm:col-span-12 lg:col-span-5">
              <div className="inline-flex items-center gap-2">
                <img src="/logo.svg" alt="AegisChat" className="h-6 w-6" />
                <span className="text-sm font-bold text-gray-900">AegisChat</span>
              </div>
              <p className="text-sm text-gray-600">
                © 2026 AegisChat · Ứng dụng nhắn tin thân thiện cho bạn bè và gia đình.
              </p>
            </div>

            <div className="space-y-2 sm:col-span-6 md:col-span-4 lg:col-span-2">
              <h3 className="text-sm font-semibold text-gray-900">Sản phẩm</h3>
              <ul className="space-y-2 text-sm text-gray-600">
                <li>
                  <a href="#tinh-nang" className="hover:text-gray-900 transition">
                    Tính năng
                  </a>
                </li>
                <li>
                  <Link to="/chat" className="hover:text-gray-900 transition">
                    Trò chuyện web
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2 sm:col-span-6 md:col-span-4 lg:col-span-2">
              <h3 className="text-sm font-semibold text-gray-900">Tài khoản</h3>
              <ul className="space-y-2 text-sm text-gray-600">
                <li>
                  <Link to="/login" className="hover:text-gray-900 transition">
                    Đăng nhập
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-gray-900 transition">
                    Đăng ký mới
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2 sm:col-span-12 md:col-span-4 lg:col-span-3">
              <h3 className="text-sm font-semibold text-gray-900">An toàn độ tuổi</h3>
              <p className="text-sm text-gray-600 leading-relaxed">
                Tự động áp dụng bảo vệ phù hợp ngay khi khởi tạo tài khoản theo ngày sinh.
              </p>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
