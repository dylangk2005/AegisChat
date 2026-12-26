/**
 * Phần Hero của Landing Page được chuyển từ Cruip Simple Light (`hero-home.tsx`).
 * Dùng ảnh chân dung thật, đường kẻ mờ biên tập và cửa sổ chat sáng (macOS Light) tương tác.
 */
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  CheckCheck,
  Eye,
  EyeOff,
  Lock,
  Search,
  Send,
  ShieldCheck,
} from "lucide-react";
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

type RoomId = "friends" | "family" | "project" | "minhanh";

interface DemoRoom {
  id: RoomId;
  name: string;
  subtitle: string;
  avatar: string;
  online: boolean;
  time: string;
  preview: string;
  initialUnread?: number;
}

interface ChatMsg {
  id: string;
  sender: "them" | "me";
  name?: string;
  avatar?: string;
  text?: string;
  time: string;
  kind?: "text" | "verified-image" | "shielded-image";
  imageSrc?: string;
  imageAlt?: string;
  caption?: string;
}

const DEMO_ROOMS: DemoRoom[] = [
  {
    id: "friends",
    name: "Hội bạn cuối tuần",
    subtitle: "5 thành viên",
    avatar: "/images/simple/avatar-01.jpg",
    online: true,
    time: "19:42",
    preview: "Hoàng Nam vừa gửi ảnh",
  },
  {
    id: "family",
    name: "Gia đình nhà mình",
    subtitle: "4 thành viên",
    avatar: "/images/simple/avatar-04.jpg",
    online: true,
    time: "18:15",
    preview: "Mẹ: Cuối tuần về ăn cơm nhé",
    initialUnread: 2,
  },
  {
    id: "project",
    name: "Nhóm Đồ án HTTM",
    subtitle: "3 thành viên",
    avatar: "/images/simple/avatar-05.jpg",
    online: false,
    time: "16:04",
    preview: "Tâm: Mình vừa cập nhật slide",
  },
  {
    id: "minhanh",
    name: "Minh Anh",
    subtitle: "Đang hoạt động",
    avatar: "/images/simple/avatar-02.jpg",
    online: true,
    time: "14:30",
    preview: "Chiều nay đi cà phê không?",
  },
];

const INITIAL_MESSAGES: Record<RoomId, ChatMsg[]> = {
  friends: [
    {
      id: "f1",
      sender: "them",
      name: "Minh Anh",
      avatar: "/images/simple/avatar-02.jpg",
      text: "Tối nay 7h mọi người rảnh không, ra quán ban công góc phố ngồi nhé?",
      time: "19:40",
    },
    {
      id: "f2",
      sender: "me",
      text: "Ok luôn, mình làm xong qua thẳng đó!",
      time: "19:41",
    },
    {
      id: "f3",
      sender: "them",
      name: "Minh Anh",
      avatar: "/images/simple/avatar-02.jpg",
      kind: "verified-image",
      imageSrc: "/images/simple/demo-cafe.jpg",
      imageAlt: "Góc ban công quán cà phê buổi tối",
      caption: "Góc quán mới sửa đẹp lắm nè",
      time: "19:41",
    },
    {
      id: "f4",
      sender: "them",
      name: "Hoàng Nam",
      avatar: "/images/simple/avatar-03.jpg",
      kind: "shielded-image",
      imageSrc: "/images/simple/demo-street.jpg",
      imageAlt: "Đường phố trời mưa buổi tối",
      time: "19:42",
    },
  ],
  family: [
    {
      id: "fa1",
      sender: "them",
      name: "Mẹ",
      avatar: "/images/simple/avatar-04.jpg",
      text: "Cuối tuần này hai đứa về ăn cơm với bố mẹ nhé!",
      time: "18:10",
    },
    {
      id: "fa2",
      sender: "them",
      name: "Gia Bảo",
      avatar: "/images/simple/avatar-06.jpg",
      text: "Con về sớm phụ mẹ nấu ăn luôn nha.",
      time: "18:12",
    },
    {
      id: "fa3",
      sender: "me",
      text: "Dạ tối thứ 6 con chạy về tới nhà ạ!",
      time: "18:15",
    },
  ],
  project: [
    {
      id: "p1",
      sender: "them",
      name: "Minh Tâm",
      avatar: "/images/simple/avatar-05.jpg",
      text: "Mình vừa cập nhật slide phần kiến trúc, mọi người xem giúp nhé.",
      time: "15:58",
    },
    {
      id: "p2",
      sender: "them",
      name: "Hoàng Nam",
      avatar: "/images/simple/avatar-03.jpg",
      text: "Ok để tối mình test thêm demo rồi phản hồi luôn.",
      time: "16:01",
    },
    {
      id: "p3",
      sender: "me",
      text: "Tốt quá, 8h tối nay nhóm họp nhanh 20 phút chốt nhé!",
      time: "16:04",
    },
  ],
  minhanh: [
    {
      id: "ma1",
      sender: "them",
      name: "Minh Anh",
      avatar: "/images/simple/avatar-02.jpg",
      text: "Chiều nay rảnh không, ra quán quen ngồi làm việc chút nha?",
      time: "14:25",
    },
    {
      id: "ma2",
      sender: "me",
      text: "Được luôn, tầm 3h mình qua tới nhé!",
      time: "14:30",
    },
  ],
};

interface SimpleHeroProps {
  user: UserProfile | null;
}

export function SimpleHero({ user }: SimpleHeroProps) {
  const heroRef = useRef<HTMLElement>(null);
  const [viewerMode, setViewerMode] = useState<"adult" | "child">("adult");
  const [activeRoomId, setActiveRoomId] = useState<RoomId>("friends");
  const [unreadMap, setUnreadMap] = useState<Partial<Record<RoomId, number>>>({
    family: 2,
  });
  const [revealed, setRevealed] = useState(false);
  const [messagesByRoom, setMessagesByRoom] =
    useState<Record<RoomId, ChatMsg[]>>(INITIAL_MESSAGES);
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

  const activeRoom =
    DEMO_ROOMS.find((room) => room.id === activeRoomId) ?? DEMO_ROOMS[0];
  const activeMessages = messagesByRoom[activeRoomId];

  const handleSelectRoom = (roomId: RoomId) => {
    setActiveRoomId(roomId);
    setUnreadMap((prev) => {
      if (!prev[roomId]) return prev;
      const next = { ...prev };
      delete next[roomId];
      return next;
    });
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    setMessagesByRoom((prev) => ({
      ...prev,
      [activeRoomId]: [
        ...prev[activeRoomId].slice(-4),
        { id: `u-${Date.now()}`, sender: "me", text: clean, time: "Vừa xong" },
      ],
    }));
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
              Nhắn tin thoải mái,{" "}
              <br className="max-lg:hidden" />
              an tâm hơn mỗi ngày
            </h1>

            <div className="mx-auto max-w-3xl">
              <p className="sl-hero-item mb-8 text-lg text-gray-700 leading-relaxed">
                Trò chuyện, lập nhóm và chia sẻ ảnh, video nhanh chóng cùng bạn bè và gia đình.
                Tích hợp lớp bảo vệ thông minh phía sau giúp giữ cuộc trò chuyện luôn an toàn cho
                mọi lứa tuổi.
              </p>

              <div className="sl-hero-item sl-hairline-y py-1">
                <div className="mx-auto max-w-xs sm:flex sm:max-w-none sm:justify-center">
                  <Link
                    to={user ? "/chat" : "/register"}
                    className="group mb-3 inline-flex w-full items-center justify-center rounded-lg bg-gradient-to-t from-blue-600 to-blue-500 px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 sm:mb-0 sm:w-auto"
                  >
                    <span className="inline-flex items-center">
                      {user ? "Vào đoạn chat ngay" : "Bắt đầu nhắn tin"}
                      <span className="ml-1.5 tracking-normal text-blue-200 transition-transform group-hover:translate-x-0.5">
                        →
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

          {/* Cửa sổ sản phẩm sáng (macOS Light) tương tác */}
          <div className="sl-hero-window mx-auto max-w-4xl">
            <div className="rounded-2xl bg-white/95 border border-slate-200/90 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.12)] ring-1 ring-slate-900/[0.04] overflow-hidden">
              {/* Thanh tiêu đề cửa sổ sáng */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-0.5 border border-slate-200/80 text-[11.5px] font-medium text-slate-500">
                    <Lock className="h-3 w-3 text-slate-400" />
                    <span>aegischat.app</span>
                  </div>
                </div>

                {/* Bộ chuyển nhanh chế độ người xem */}
                <div className="inline-flex items-center rounded-lg bg-slate-200/75 p-0.5 text-[11.5px] font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setViewerMode("adult");
                      setRevealed(false);
                    }}
                    className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                      viewerMode === "adult"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Người lớn
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewerMode("child");
                      setRevealed(false);
                    }}
                    className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                      viewerMode === "child"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Dưới 18 tuổi
                  </button>
                </div>
              </div>

              {/* Nội dung 2 cột */}
              <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] bg-slate-50/60 text-left text-gray-900">
                {/* Cột trái: Danh sách đoạn chat */}
                <div className="hidden md:flex flex-col gap-2.5 border-r border-slate-200/80 bg-white p-3">
                  <div className="flex items-center justify-between px-1">
                    <p className="text-[13px] font-bold text-slate-900">Đoạn chat</p>
                    <span className="text-[11px] font-medium text-slate-400">
                      {DEMO_ROOMS.length} cuộc trò chuyện
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      readOnly
                      value=""
                      placeholder="Tìm cuộc trò chuyện..."
                      className="h-8 w-full rounded-lg border border-slate-200/70 bg-slate-50 pl-8 pr-2.5 text-[11.5px] text-slate-700 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    {DEMO_ROOMS.map((room) => {
                      const isActive = room.id === activeRoomId;
                      const unread = unreadMap[room.id] ?? 0;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => handleSelectRoom(room.id)}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition cursor-pointer ${
                            isActive
                              ? "bg-blue-50/90 ring-1 ring-blue-100"
                              : "hover:bg-slate-50"
                          }`}
                        >
                          <div className="relative shrink-0">
                            <img
                              src={room.avatar}
                              alt={room.name}
                              className="h-9 w-9 rounded-full object-cover"
                            />
                            {room.online && (
                              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <p
                                className={`truncate text-xs font-semibold ${
                                  isActive ? "text-blue-950" : "text-slate-900"
                                }`}
                              >
                                {room.name}
                              </p>
                              <span className="shrink-0 text-[10px] text-slate-400">
                                {room.time}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-1">
                              <p
                                className={`truncate text-[11px] ${
                                  unread > 0
                                    ? "font-medium text-slate-700"
                                    : "text-slate-500"
                                }`}
                              >
                                {room.preview}
                              </p>
                              {unread > 0 && (
                                <span className="inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold text-white">
                                  {unread}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cột phải: Hội thoại đang mở */}
                <div className="flex flex-col bg-white overflow-hidden">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="relative">
                        <img
                          src={activeRoom.avatar}
                          alt={activeRoom.name}
                          className="h-8 w-8 rounded-full object-cover"
                        />
                        {activeRoom.online && (
                          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                        )}
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-slate-900 leading-tight">
                          {activeRoom.name}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                          {activeRoom.subtitle}
                        </p>
                      </div>
                    </div>

                    {viewerMode === "child" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                        <Lock className="h-3 w-3" />
                        Bảo vệ &lt;18 tuổi
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-blue-200/80 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700">
                        <ShieldCheck className="h-3 w-3" />
                        Khiên bảo vệ
                      </span>
                    )}
                  </div>

                  {/* Khung tin nhắn */}
                  <div className="space-y-2.5 bg-[#F4F7FB] p-3.5 min-h-[300px]">
                    {activeMessages.map((m) => {
                      if (m.kind === "verified-image" && m.imageSrc) {
                        return (
                          <div key={m.id} className="flex items-end gap-2">
                            {m.avatar && (
                              <img
                                src={m.avatar}
                                alt={m.name ?? ""}
                                className="h-6 w-6 rounded-full object-cover shrink-0"
                              />
                            )}
                            <div className="max-w-[82%] rounded-2xl rounded-bl-sm border border-slate-200/80 bg-white p-1.5 shadow-sm">
                              <div className="relative h-28 w-56 max-w-full overflow-hidden rounded-xl">
                                <img
                                  src={m.imageSrc}
                                  alt={m.imageAlt ?? ""}
                                  className="h-full w-full object-cover"
                                />
                                <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10px] font-medium text-white shadow-sm backdrop-blur-sm">
                                  <ShieldCheck className="h-2.5 w-2.5" />
                                  Đã kiểm tra
                                </span>
                              </div>
                              {m.caption && (
                                <p className="px-1.5 pt-1.5 pb-0.5 text-[11.5px] text-slate-700">
                                  {m.caption}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      }

                      if (m.kind === "shielded-image" && m.imageSrc) {
                        return (
                          <div key={m.id} className="flex items-end gap-2">
                            {m.avatar && (
                              <img
                                src={m.avatar}
                                alt={m.name ?? ""}
                                className="h-6 w-6 rounded-full object-cover shrink-0"
                              />
                            )}
                            <div className="max-w-[82%] rounded-2xl rounded-bl-sm border border-slate-200/80 bg-white p-1.5 shadow-sm">
                              {viewerMode === "child" ? (
                                <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5 text-xs text-slate-600">
                                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                                  <span>
                                    Nội dung cần kiểm tra đã được ẩn với tài khoản dưới 18 tuổi.
                                  </span>
                                </div>
                              ) : (
                                <div className="relative h-24 w-56 max-w-full overflow-hidden rounded-xl bg-slate-200">
                                  <img
                                    src={m.imageSrc}
                                    alt={m.imageAlt ?? ""}
                                    className={`h-full w-full object-cover transition-all duration-300 ${
                                      revealed ? "blur-0 scale-100" : "blur-xl scale-110"
                                    }`}
                                  />
                                  {!revealed ? (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/45 px-3 text-center">
                                      <p className="text-[11px] font-medium text-white mb-1.5">
                                        Nội dung cần xác nhận
                                      </p>
                                      <button
                                        type="button"
                                        onClick={() => setRevealed(true)}
                                        className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 shadow-sm hover:bg-slate-50 cursor-pointer"
                                      >
                                        <Eye className="h-3 w-3" />
                                        Xem ảnh
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="absolute inset-0 flex items-end justify-end p-2 bg-gradient-to-t from-slate-900/40 via-transparent to-transparent">
                                      <button
                                        type="button"
                                        onClick={() => setRevealed(false)}
                                        className="inline-flex items-center gap-1 rounded-md bg-black/55 px-2 py-1 text-[10.5px] font-medium text-white hover:bg-black/70 cursor-pointer"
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
                        );
                      }

                      return (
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
                            className={`max-w-[80%] rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-sm ${
                              m.sender === "me"
                                ? "bg-blue-600 text-white rounded-br-sm"
                                : "bg-white text-slate-800 border border-slate-200/70 rounded-bl-sm"
                            }`}
                          >
                            <p>{m.text}</p>
                            <span
                              className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] ${
                                m.sender === "me" ? "text-blue-100" : "text-slate-400"
                              }`}
                            >
                              {m.time}
                              {m.sender === "me" && <CheckCheck className="h-3 w-3" />}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Nhắn thử trực tiếp */}
                  <form
                    onSubmit={handleSend}
                    className="flex items-center gap-2 border-t border-slate-100 bg-white px-3.5 py-2.5"
                  >
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Gõ thử một tin nhắn..."
                      className="h-9 flex-1 rounded-xl bg-slate-100 px-3.5 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    />
                    <button
                      type="submit"
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white transition hover:bg-blue-700 cursor-pointer"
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
