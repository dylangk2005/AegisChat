/**
 * Phần Hero của Landing Page được chuyển từ Cruip Simple Light (`hero-home.tsx`).
 * Dùng ảnh chân dung thật, đường kẻ mờ biên tập và khung cửa sổ chat tương tác.
 */
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { CheckCheck, Eye, EyeOff, Send, ShieldCheck } from "lucide-react";
import type { UserProfile } from "@/types/chat";

gsap.registerPlugin(useGSAP);

const HERO_AVATARS = [
  "/images/simple/avatar-01.jpg",
  "/images/simple/avatar-02.jpg",
  "/images/simple/avatar-03.jpg",
  "/images/simple/avatar-04.jpg",
  "/images/simple/avatar-05.jpg",
  "/images/simple/avatar-06.jpg",
];

interface ChatMsg {
  id: string;
  sender: "them" | "me";
  name?: string;
  avatar?: string;
  text: string;
  time: string;
}

const DEFAULT_MSGS: ChatMsg[] = [
  {
    id: "m1",
    sender: "them",
    name: "Minh Anh",
    avatar: "/images/simple/avatar-02.jpg",
    text: "Tối nay 7h mọi người rảnh không, ra quán góc phố ngồi nhé?",
    time: "19:40",
  },
  {
    id: "m2",
    sender: "me",
    text: "Ok luôn, mình làm xong qua thẳng đó!",
    time: "19:41",
  },
];

interface SimpleHeroProps {
  user: UserProfile | null;
}

export function SimpleHero({ user }: SimpleHeroProps) {
  const heroRef = useRef<HTMLElement>(null);
  const [viewerMode, setViewerMode] = useState<"adult" | "child">("adult");
  const [revealed, setRevealed] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>(DEFAULT_MSGS);
  const [draft, setDraft] = useState("");

  useGSAP(
    () => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.from(".sl-hero-item", {
        y: 18,
        opacity: 0,
        duration: 0.65,
        stagger: 0.1,
      }).from(
        ".sl-hero-window",
        {
          y: 26,
          opacity: 0,
          duration: 0.75,
        },
        "-=0.35"
      );
    },
    { scope: heroRef }
  );

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    setMessages((prev) => [
      ...prev.slice(-2),
      { id: `u-${Date.now()}`, sender: "me", text: clean, time: "Vừa xong" },
    ]);
    setDraft("");
  };

  return (
    <section ref={heroRef} className="relative">
      {/* Ảnh sọc nền & vệt sáng đặc trưng của Simple Light */}
      <div
        className="pointer-events-none absolute left-1/2 top-0 -z-10 -translate-x-1/2"
        aria-hidden="true"
      >
        <img
          src="/images/simple/stripes.svg"
          alt=""
          className="max-w-none w-[768px]"
        />
      </div>
      <div
        className="pointer-events-none absolute -top-32 left-1/2 ml-[580px] -translate-x-1/2 -z-10"
        aria-hidden="true"
      >
        <div className="h-80 w-80 rounded-full bg-gradient-to-tr from-blue-500 opacity-45 blur-[160px]" />
      </div>
      <div
        className="pointer-events-none absolute left-1/2 top-[420px] ml-[380px] -translate-x-1/2 -z-10"
        aria-hidden="true"
      >
        <div className="h-80 w-80 rounded-full bg-gradient-to-tr from-blue-500 to-gray-900 opacity-35 blur-[160px]" />
      </div>
      <div
        className="pointer-events-none absolute left-1/2 top-[640px] -ml-[300px] -translate-x-1/2 -z-10"
        aria-hidden="true"
      >
        <div className="h-80 w-80 rounded-full bg-gradient-to-tr from-blue-500 to-gray-900 opacity-35 blur-[160px]" />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="pb-12 pt-32 md:pb-20 md:pt-40">
          {/* Tiêu đề chính với đường kẻ mờ ngang kiểu biên tập */}
          <div className="pb-12 text-center md:pb-16">
            <div className="sl-hero-item sl-hairline-y mb-6 py-1.5">
              <div className="-mx-0.5 flex justify-center -space-x-3">
                {HERO_AVATARS.map((src, i) => (
                  <img
                    key={src}
                    src={src}
                    width={32}
                    height={32}
                    alt={`Thành viên ${i + 1}`}
                    className="box-content h-8 w-8 rounded-full border-2 border-gray-50 object-cover"
                  />
                ))}
              </div>
            </div>

            <h1 className="sl-hero-item sl-hairline-y mb-6 py-3 text-4xl font-bold tracking-tight text-gray-900 md:text-6xl leading-[1.08] [text-wrap:balance]">
              Nhắn tin gọn nhẹ cho{" "}
              <br className="max-lg:hidden" />
              bạn bè và gia đình
            </h1>

            <div className="mx-auto max-w-3xl">
              <p className="sl-hero-item mb-8 text-lg text-gray-700 leading-relaxed">
                Trò chuyện nhóm, chia sẻ ảnh và video mượt mà theo thời gian thực. Có thêm tùy chọn
                làm mờ nội dung cần cảnh báo và chế độ phù hợp cho tài khoản nhỏ tuổi.
              </p>

              <div className="sl-hero-item sl-hairline-y py-1">
                <div className="mx-auto max-w-xs sm:flex sm:max-w-none sm:justify-center">
                  <Link
                    to={user ? "/chat" : "/register"}
                    className="group mb-3 inline-flex w-full items-center justify-center rounded-lg bg-gradient-to-t from-blue-600 to-blue-500 px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 sm:mb-0 sm:w-auto"
                  >
                    <span className="inline-flex items-center">
                      {user ? "Vào đoạn chat ngay" : "Tạo tài khoản miễn phí"}
                      <span className="ml-1.5 tracking-normal text-blue-200 transition-transform group-hover:translate-x-0.5">
                        -&gt;
                      </span>
                    </span>
                  </Link>

                  <a
                    href="#tinh-nang"
                    className="inline-flex w-full items-center justify-center rounded-lg bg-white px-5 py-3 text-sm font-medium text-gray-800 shadow-sm border border-gray-200/80 transition hover:bg-gray-50 sm:ml-4 sm:w-auto"
                  >
                    Xem cách hoạt động
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Cửa sổ sản phẩm đóng khung đường ngắm crosshair của Simple Light */}
          <div className="sl-hero-window mx-auto max-w-3xl">
            <div className="sl-crosshair rounded-2xl bg-gray-900 p-3 sm:p-4 shadow-xl">
              {/* Thanh tiêu đề cửa sổ tối giống hero của Simple Light */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-gray-600" />
                  <span className="h-2.5 w-2.5 rounded-full bg-gray-600" />
                  <span className="h-2.5 w-2.5 rounded-full bg-gray-600" />
                  <span className="ml-2 text-xs font-medium text-gray-400">aegischat.app</span>
                </div>

                {/* Bộ chuyển nhanh chế độ người nhận ngay trên thanh công cụ */}
                <div className="inline-flex items-center rounded-lg bg-gray-800 p-0.5 text-[11.5px] font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setViewerMode("adult");
                      setRevealed(false);
                    }}
                    className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                      viewerMode === "adult"
                        ? "bg-blue-600 text-white"
                        : "text-gray-300 hover:text-white"
                    }`}
                  >
                    Người lớn (18+)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewerMode("child");
                      setRevealed(false);
                    }}
                    className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                      viewerMode === "child"
                        ? "bg-blue-600 text-white"
                        : "text-gray-300 hover:text-white"
                    }`}
                  >
                    Trẻ em (&lt;18)
                  </button>
                </div>
              </div>

              {/* Giao diện Floating Islands thật bên trong khung */}
              <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2.5 rounded-xl bg-[#DCE8F8] p-2.5 text-left text-gray-900">
                {/* Cột danh sách chat */}
                <div className="hidden md:flex flex-col rounded-xl bg-white p-2.5 border border-slate-200/80">
                  <p className="px-2 pb-2 text-xs font-bold text-gray-900">Đoạn chat</p>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 rounded-lg bg-blue-50 px-2 py-2">
                      <img
                        src="/images/simple/avatar-01.jpg"
                        alt="Hội bạn cuối tuần"
                        className="h-8 w-8 rounded-full object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-gray-900">
                          Hội bạn cuối tuần
                        </p>
                        <p className="truncate text-[11px] text-gray-500">Minh Anh vừa gửi ảnh</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-gray-50">
                      <img
                        src="/images/simple/avatar-04.jpg"
                        alt="Gia đình nhà mình"
                        className="h-8 w-8 rounded-full object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-gray-900">
                          Gia đình nhà mình
                        </p>
                        <p className="truncate text-[11px] text-gray-500">Bố: Cuối tuần về ăn cơm</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cột hội thoại */}
                <div className="flex flex-col rounded-xl bg-white border border-slate-200/80 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-gray-100 px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <img
                        src="/images/simple/avatar-01.jpg"
                        alt="Hội bạn cuối tuần"
                        className="h-7 w-7 rounded-full object-cover"
                      />
                      <div>
                        <p className="text-xs font-semibold text-gray-900">Hội bạn cuối tuần</p>
                        <p className="text-[11px] text-gray-500">5 thành viên</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-blue-600">
                      {viewerMode === "child" ? "Chế độ Trẻ em" : "Chế độ 18+"}
                    </span>
                  </div>

                  <div className="space-y-2.5 bg-slate-50/70 p-3.5 min-h-[220px]">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex items-end gap-2 ${
                          m.sender === "me" ? "justify-end" : "justify-start"
                        }`}
                      >
                        {m.avatar && (
                          <img
                            src={m.avatar}
                            alt={m.name ?? ""}
                            className="h-6 w-6 rounded-full object-cover shrink-0"
                          />
                        )}
                        <div
                          className={`max-w-[80%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                            m.sender === "me"
                              ? "bg-blue-600 text-white rounded-br-sm"
                              : "bg-white text-gray-800 border border-gray-200/70 rounded-bl-sm"
                          }`}
                        >
                          <p>{m.text}</p>
                          <span
                            className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] ${
                              m.sender === "me" ? "text-blue-100" : "text-gray-400"
                            }`}
                          >
                            {m.time}
                            {m.sender === "me" && <CheckCheck className="h-3 w-3" />}
                          </span>
                        </div>
                      </div>
                    ))}

                    {/* Thẻ ảnh chia sẻ từ nhóm */}
                    <div className="flex items-end gap-2">
                      <img
                        src="/images/simple/avatar-03.jpg"
                        alt="Hoàng Nam"
                        className="h-6 w-6 rounded-full object-cover shrink-0"
                      />
                      <div className="max-w-[82%] rounded-2xl rounded-bl-sm bg-white border border-gray-200/80 p-2">
                        {viewerMode === "child" ? (
                          <div className="flex items-center gap-2.5 rounded-lg bg-slate-100 px-3 py-2.5 text-xs text-gray-600">
                            <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0" />
                            <span>Nội dung này đã được ẩn với tài khoản dưới 18 tuổi.</span>
                          </div>
                        ) : (
                          <div className="relative h-24 w-64 max-w-full overflow-hidden rounded-lg bg-slate-200">
                            <div
                              className={`h-full w-full transition-all duration-300 ${
                                revealed ? "blur-0 scale-100" : "blur-xl scale-110"
                              }`}
                              style={{
                                background:
                                  "linear-gradient(135deg, #CBD5E1 0%, #94A3B8 48%, #64748B 100%)",
                              }}
                            />
                            {!revealed ? (
                              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/35 px-3 text-center">
                                <p className="text-[11px] font-medium text-white mb-1.5">
                                  Ảnh đã được làm mờ sẵn
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setRevealed(true)}
                                  className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-900 shadow-sm cursor-pointer"
                                >
                                  <Eye className="h-3 w-3" />
                                  Xem ảnh
                                </button>
                              </div>
                            ) : (
                              <div className="absolute inset-0 flex items-end justify-between p-2.5 bg-gradient-to-t from-slate-900/50 via-transparent to-transparent">
                                <span className="text-[11px] font-medium text-white">
                                  Ảnh xem trước trong nhóm
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setRevealed(false)}
                                  className="inline-flex items-center gap-1 rounded-md bg-black/55 px-2 py-1 text-[10.5px] font-medium text-white cursor-pointer"
                                >
                                  <EyeOff className="h-3 w-3" />
                                  Ẩn lại
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Nhắn thử trực tiếp */}
                  <form
                    onSubmit={handleSend}
                    className="flex items-center gap-2 border-t border-gray-100 bg-white px-3 py-2"
                  >
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Gõ thử một tin nhắn..."
                      className="h-8 flex-1 rounded-lg bg-slate-100 px-3 text-xs text-gray-900 placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    />
                    <button
                      type="submit"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                      aria-label="Gửi tin nhắn"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
