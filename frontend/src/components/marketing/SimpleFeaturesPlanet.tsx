/**
 * Khối tương phản nền tối (`bg-gray-900`) với lưới đường kẻ 1px chuyển từ `features-planet.tsx` của Simple Light.
 */
import { Baby, EyeOff, HeartHandshake, MessageSquare, ShieldCheck, Video } from "lucide-react";

const FEATURE_CELLS = [
  {
    icon: MessageSquare,
    title: "Nhắn tin tức thì",
    desc: "Trò chuyện 1-1 và tạo nhóm dễ dàng, giao diện chia cột rõ ràng để theo dõi nhiều hội thoại.",
  },
  {
    icon: Video,
    title: "Chia sẻ ảnh và video gọn nhẹ",
    desc: "Gửi ảnh kỷ niệm và video hằng ngày nhanh chóng, xem trực tiếp ngay trong khung chat.",
  },
  {
    icon: HeartHandshake,
    title: "Kết bạn & quản lý nhóm",
    desc: "Tìm kiếm người dùng, gửi lời mời kết bạn và sắp xếp nhóm trò chuyện chỉ trong vài thao tác.",
  },
  {
    icon: EyeOff,
    title: "Làm mờ nội dung cần cảnh báo",
    desc: "Với tài khoản người lớn, ảnh có dấu hiệu nhạy cảm được làm mờ nhẹ để bạn tự chọn xem hay bỏ qua.",
  },
  {
    icon: Baby,
    title: "Chế độ riêng cho dưới 18 tuổi",
    desc: "Tài khoản đăng ký dưới 18 tuổi tự động ẩn các nội dung không phù hợp với lứa tuổi.",
  },
  {
    icon: ShieldCheck,
    title: "Tùy chỉnh trong Cài đặt",
    desc: "Tài khoản trưởng thành có thể chủ động bật tắt lớp cảnh báo hoặc đổi giao diện sáng tối.",
  },
];

export function SimpleFeaturesPlanet() {
  return (
    <section id="tinh-nang" className="relative bg-gray-900">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="py-14 md:py-24">
          {/* Tiêu đề */}
          <div className="mx-auto max-w-3xl pb-14 text-center md:pb-20">
            <h2 className="text-3xl font-bold tracking-tight text-gray-100 md:text-4xl [text-wrap:balance]">
              Đầy đủ tính năng cho những cuộc trò chuyện hằng ngày
            </h2>
          </div>

          {/* Quả cầu Planet + các thẻ nổi nhẹ kiểu Simple Light */}
          <div className="pb-16 md:pb-20 sl-scroll-reveal">
            <div className="text-center">
              <div className="sl-planet-aura relative inline-flex rounded-full">
                <img
                  src="/images/simple/planet.png"
                  width={380}
                  height={380}
                  alt="Không gian kết nối AegisChat"
                  className="h-[260px] w-[260px] sm:h-[360px] sm:w-[360px] rounded-full bg-gray-900 object-cover"
                />
                <div className="pointer-events-none hidden sm:block" aria-hidden="true">
                  <img
                    src="/images/simple/planet-overlay.svg"
                    alt=""
                    className="absolute -right-52 -top-16 z-10 max-w-none w-[680px] opacity-80"
                  />

                  <div className="animate-sl-float-0 absolute -left-24 top-14 z-10 rounded-xl bg-gray-800/90 border border-gray-700/80 px-3.5 py-2 text-xs font-medium text-gray-100 shadow-lg backdrop-blur-sm">
                    Nhắn tin 1-1 &amp; nhóm bạn
                  </div>
                  <div className="animate-sl-float-1 absolute left-56 top-6 z-10 rounded-xl bg-gray-800/80 border border-gray-700/70 px-3.5 py-2 text-xs font-medium text-gray-300 shadow-lg backdrop-blur-sm">
                    Gửi ảnh và video nhanh
                  </div>
                  <div className="animate-sl-float-2 absolute -left-20 bottom-20 z-10 rounded-xl bg-gray-800/80 border border-gray-700/70 px-3.5 py-2 text-xs font-medium text-gray-300 shadow-lg backdrop-blur-sm">
                    Làm mờ nội dung cần cảnh báo
                  </div>
                  <div className="animate-sl-float-3 absolute bottom-28 left-60 z-10 rounded-xl bg-gray-800/95 border border-blue-500/40 px-3.5 py-2 text-xs font-medium text-blue-200 shadow-lg backdrop-blur-sm">
                    Chế độ riêng cho dưới 18 tuổi
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Lưới 6 ô ngăn cách bằng đường kẻ 1px sắc nét */}
          <div className="sl-grid-cells grid overflow-hidden sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CELLS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="p-6 md:p-10 sl-scroll-reveal">
                  <h3 className="mb-2 flex items-center gap-2.5 text-[16px] font-semibold text-gray-100">
                    <Icon className="h-4 w-4 text-blue-400 shrink-0" />
                    <span>{item.title}</span>
                  </h3>
                  <p className="text-[15px] leading-relaxed text-gray-400">{item.desc}</p>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
