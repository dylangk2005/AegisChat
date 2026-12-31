/**
 * Khối tương phản nền tối (`bg-gray-900`) với lưới đường kẻ 1px chuyển từ `features-planet.tsx` của Simple Light.
 */
import {
  HeartHandshake,
  Lock,
  MessageSquare,
  ShieldCheck,
  SlidersHorizontal,
  Video,
} from "lucide-react";

const FEATURE_CELLS = [
  {
    icon: MessageSquare,
    title: "Nhắn tin tức thì",
    desc: "Trò chuyện riêng tư hay lập nhóm bạn bè, gia đình nhanh chóng, giao diện gọn gàng dễ theo dõi.",
  },
  {
    icon: Video,
    title: "Chia sẻ ảnh và video mượt mà",
    desc: "Gửi ảnh kỷ niệm và video hằng ngày nhanh gọn, xem trực tiếp ngay trong khung chat.",
  },
  {
    icon: HeartHandshake,
    title: "Kết bạn & quản lý nhóm",
    desc: "Tìm kiếm bạn bè, gửi lời mời kết bạn và sắp xếp các cuộc trò chuyện chỉ trong vài thao tác.",
  },
  {
    icon: ShieldCheck,
    title: "Lọc nội dung bạo lực tự động",
    desc: "AI hoạt động âm thầm phía sau, tự động phát hiện và làm mờ hình ảnh, video có yếu tố bạo lực trước khi hiển thị.",
  },
  {
    icon: Lock,
    title: "An toàn cho người dùng dưới 18 tuổi",
    desc: "Tài khoản nhỏ tuổi được áp dụng chế độ bảo vệ riêng, giữ không gian trò chuyện luôn lành mạnh.",
  },
  {
    icon: SlidersHorizontal,
    title: "Tùy chỉnh theo thói quen",
    desc: "Dễ dàng đổi giao diện sáng tối và điều chỉnh mức độ bảo vệ phù hợp ngay trong mục Cài đặt.",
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
              Mọi thứ bạn cần cho những cuộc trò chuyện mỗi ngày
            </h2>
          </div>

          {/* Quả cầu Planet + 4 thẻ nổi đối xứng 1 dòng */}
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

                  <div className="animate-sl-float-0 absolute -left-32 top-12 z-10 inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gray-800/90 border border-gray-700/80 px-3.5 py-2 text-xs font-medium text-gray-100 shadow-lg backdrop-blur-sm">
                    <MessageSquare className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                    <span>Nhắn tin &amp; trò chuyện nhóm</span>
                  </div>
                  <div className="animate-sl-float-1 absolute -right-32 top-8 z-10 inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gray-800/85 border border-gray-700/70 px-3.5 py-2 text-xs font-medium text-gray-200 shadow-lg backdrop-blur-sm">
                    <Video className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                    <span>Gửi ảnh &amp; video rõ nét</span>
                  </div>
                  <div className="animate-sl-float-2 absolute -left-32 bottom-16 z-10 inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gray-800/85 border border-gray-700/70 px-3.5 py-2 text-xs font-medium text-gray-200 shadow-lg backdrop-blur-sm">
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                    <span>Tự động lọc nội dung bạo lực</span>
                  </div>
                  <div className="animate-sl-float-3 absolute -right-40 bottom-20 z-10 inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gray-800/95 border border-blue-500/40 px-3.5 py-2 text-xs font-medium text-blue-200 shadow-lg backdrop-blur-sm">
                    <Lock className="h-3.5 w-3.5 text-blue-300 shrink-0" />
                    <span>Bảo vệ riêng cho người dưới 18 tuổi</span>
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
