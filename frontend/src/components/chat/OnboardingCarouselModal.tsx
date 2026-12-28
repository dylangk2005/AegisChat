/**
 * Hướng dẫn thực hành từng bước (Interactive Spotlight Walkthrough) cho người dùng mới.
 * Chuyển động đồng bộ 460ms, chống giật khi mở Menu/Cài đặt, fade mượt giữa các pha Chào mừng - Tour - Kết thúc.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Lock,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import type { UserProfile } from "@/types/chat";

export const ONBOARDING_JUST_REGISTERED_KEY = "aegis_onboarding_just_registered";

export function getOnboardingStorageKey(userId: string): string {
  return `aegis_onboarding_done_${userId}`;
}

export function hasCompletedOnboarding(userId: string): boolean {
  try {
    return localStorage.getItem(getOnboardingStorageKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(userId: string): void {
  try {
    localStorage.setItem(getOnboardingStorageKey(userId), "1");
  } catch {
    /* ignore storage errors */
  }
}

type TourPane = "chats" | "friends" | "folder" | "settings";

interface TourUiState {
  menuOpen: boolean;
  leftPane: TourPane;
}

interface OnboardingCarouselModalProps {
  open: boolean;
  user: UserProfile;
  darkMode: boolean;
  menuOpen: boolean;
  leftPane: TourPane;
  onSyncTourState: (state: TourUiState) => void;
  onComplete: (action?: "chat" | "friends") => void;
}

interface TourStepDef {
  id: string;
  selector: string;
  title: string;
  description: string;
  requiredUi: TourUiState;
  interactive?: boolean;
  interactiveHint?: string;
  pad: number;
  radius: number;
  placement: "right" | "center";
  width: number;
  hasMediaPreview?: boolean;
}

const GLIDE_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function OnboardingCarouselModal({
  open,
  user,
  darkMode,
  menuOpen,
  leftPane,
  onSyncTourState,
  onComplete,
}: OnboardingCarouselModalProps) {
  const [phase, setPhase] = useState<"welcome" | "tour" | "done">("welcome");
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<"forward" | "backward">("forward");
  const [exiting, setExiting] = useState(false);
  const [settling, setSettling] = useState(false);
  const [previewRevealed, setPreviewRevealed] = useState(false);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== "undefined" ? window.innerWidth : 1280,
    h: typeof window !== "undefined" ? window.innerHeight : 720,
  });
  const [cardHeight, setCardHeight] = useState(190);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const needsSettleRef = useRef(false);

  const isMinor = user.accountType === "MINOR";
  const displayName = user.displayName?.trim() || user.username;

  const steps = useMemo<TourStepDef[]>(() => {
    const list: TourStepDef[] = [
      {
        id: "open-menu",
        selector: '[data-tour="menu-btn"]',
        title: "Mở menu chính",
        description: "Hãy bấm vào nút ☰ ở góc trên trái để mở menu chính của AegisChat.",
        requiredUi: { menuOpen: false, leftPane: "chats" },
        interactive: true,
        interactiveHint: "Bấm trực tiếp vào nút đang sáng để tiếp tục",
        pad: 6,
        radius: 9999,
        placement: "right",
        width: 340,
      },
      {
        id: "menu-friends",
        selector: '[data-tour="menu-friends"]',
        title: "Bạn bè và lời mời",
        description:
          "Xem danh sách bạn bè, tìm người quen theo tên hoặc @username và chấp nhận lời mời kết bạn tại đây.",
        requiredUi: { menuOpen: true, leftPane: "chats" },
        pad: 4,
        radius: 12,
        placement: "right",
        width: 340,
      },
      {
        id: "menu-requests",
        selector: '[data-tour="menu-requests"]',
        title: "Tin nhắn đang chờ",
        description:
          "Tin nhắn từ người chưa kết bạn sẽ nằm riêng ở đây để bạn xem trước rồi quyết định chấp nhận hay từ chối.",
        requiredUi: { menuOpen: true, leftPane: "chats" },
        pad: 4,
        radius: 12,
        placement: "right",
        width: 340,
      },
      {
        id: "open-settings",
        selector: '[data-tour="menu-settings"]',
        title: "Mở Cài đặt cá nhân",
        description:
          "Bấm vào mục Cài đặt để xem hồ sơ và các tùy chỉnh bảo vệ cho tài khoản của bạn.",
        requiredUi: { menuOpen: true, leftPane: "chats" },
        interactive: true,
        interactiveHint: "Bấm trực tiếp vào mục Cài đặt để tiếp tục",
        pad: 4,
        radius: 12,
        placement: "right",
        width: 340,
      },
    ];

    if (!isMinor) {
      list.push({
        id: "settings-safety",
        selector: '[data-tour="settings-safety"]',
        title: "An toàn nội dung",
        description:
          "Bật hoặc tắt chế độ lọc ảnh, video bạo lực và xem Trạng thái tài khoản của bạn tại đây.",
        requiredUi: { menuOpen: false, leftPane: "settings" },
        pad: 4,
        radius: 12,
        placement: "right",
        width: 348,
      });
    }

    list.push(
      {
        id: "settings-privacy",
        selector: '[data-tour="settings-privacy"]',
        title: "Quyền riêng tư",
        description:
          "Kiểm soát tin nhắn từ người lạ và quản lý danh sách tài khoản đã hạn chế hoặc đã chặn.",
        requiredUi: { menuOpen: false, leftPane: "settings" },
        pad: 4,
        radius: 12,
        placement: "right",
        width: 340,
      },
      {
        id: "settings-appearance",
        selector: '[data-tour="settings-appearance"]',
        title: "Giao diện Sáng và Tối",
        description: "Chuyển nhanh giữa chế độ Sáng và Tối sao cho dịu mắt nhất với bạn.",
        requiredUi: { menuOpen: false, leftPane: "settings" },
        pad: 4,
        radius: 12,
        placement: "right",
        width: 340,
      },
      {
        id: "chat-search",
        selector: '[data-tour="chat-search"]',
        title: "Tìm nhanh đoạn chat",
        description:
          "Gõ tên bạn bè hoặc tên nhóm vào đây để mở nhanh cuộc trò chuyện, hỗ trợ cả tiếng Việt không dấu.",
        requiredUi: { menuOpen: false, leftPane: "chats" },
        pad: 5,
        radius: 9999,
        placement: "right",
        width: 340,
      },
      {
        id: "chat-tabs",
        selector: '[data-tour="chat-tabs"]',
        title: "Lọc hộp thư và chuột phải",
        description:
          "Lọc nhanh tin nhắn chưa đọc hoặc các nhóm. Nhấp chuột phải vào đoạn chat bất kỳ bên dưới để ghim lên đầu hay tắt thông báo.",
        requiredUi: { menuOpen: false, leftPane: "chats" },
        pad: 5,
        radius: 14,
        placement: "right",
        width: 352,
      },
      {
        id: "new-chat-fab",
        selector: '[data-tour="new-chat-fab"]',
        title: "Bắt đầu trò chuyện hoặc tạo nhóm",
        description:
          "Bấm vào nút này để tìm bạn theo tên hoặc @username, nhắn tin trực tiếp với một người hoặc chọn nhiều bạn bè để tạo nhóm ngay.",
        requiredUi: { menuOpen: false, leftPane: "chats" },
        pad: 8,
        radius: 9999,
        placement: "right",
        width: 352,
      },
      {
        id: "center-stage",
        selector: '[data-tour="center-stage"]',
        title: "Lọc ảnh và video bạo lực tự động",
        description: isMinor
          ? "Mọi ảnh và video có dấu hiệu bạo lực đều được ẩn tự động hoàn toàn trong khung trò chuyện để bảo vệ bạn."
          : "Ảnh hoặc video có dấu hiệu bạo lực sẽ được làm mờ trước tại đây. Hãy bấm thử Xem ảnh hoặc dùng Báo cáo nhầm nếu hệ thống nhận diện sai.",
        requiredUi: { menuOpen: false, leftPane: "chats" },
        pad: -10,
        radius: 20,
        placement: "center",
        width: 400,
        hasMediaPreview: true,
      }
    );

    return list;
  }, [isMinor]);

  const safeIndex = Math.min(stepIndex, steps.length - 1);
  const currentStep = steps[safeIndex];

  const clearPendingTransition = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
  }, []);

  const transitionWithFade = useCallback(
    (nextAction: () => void) => {
      if (exiting) return;
      clearPendingTransition();
      setExiting(true);
      transitionTimerRef.current = window.setTimeout(() => {
        transitionTimerRef.current = null;
        nextAction();
        setExiting(false);
      }, 180);
    },
    [exiting, clearPendingTransition]
  );

  const finishWithFade = useCallback(
    (action: "chat" | "friends" = "chat") => {
      transitionWithFade(() => onComplete(action));
    },
    [transitionWithFade, onComplete]
  );

  const goToStep = useCallback(
    (nextIdx: number) => {
      const clamped = clamp(nextIdx, 0, steps.length - 1);
      const targetStep = steps[clamped];
      setDirection(clamped >= safeIndex ? "forward" : "backward");

      const uiChanging =
        targetStep.requiredUi.menuOpen !== menuOpen ||
        targetStep.requiredUi.leftPane !== leftPane;
      if (uiChanging) {
        needsSettleRef.current = true;
        setSettling(true);
      }

      setStepIndex(clamped);
      onSyncTourState(targetStep.requiredUi);
    },
    [steps, safeIndex, menuOpen, leftPane, onSyncTourState]
  );

  const measureTarget = useCallback(() => {
    if (!open || phase !== "tour") return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(currentStep.selector);
    if (el instanceof HTMLElement) {
      setTargetRect(el.getBoundingClientRect());
    } else {
      setTargetRect(null);
    }
  }, [open, phase, currentStep.selector]);

  useEffect(() => {
    clearPendingTransition();
    if (open) {
      setPhase("welcome");
      setStepIndex(0);
      setDirection("forward");
      setExiting(false);
      setSettling(false);
      needsSettleRef.current = false;
      setPreviewRevealed(false);
    }
    return clearPendingTransition;
  }, [open, clearPendingTransition]);

  // Auto-advance when the user clicks the real highlighted control on interactive steps
  useEffect(() => {
    if (!open || phase !== "tour") return;
    if (currentStep.id === "open-menu" && menuOpen) {
      setDirection("forward");
      needsSettleRef.current = true;
      setSettling(true);
      setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
    } else if (currentStep.id === "open-settings" && leftPane === "settings") {
      setDirection("forward");
      needsSettleRef.current = true;
      setSettling(true);
      setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
    }
  }, [open, phase, currentStep.id, menuOpen, leftPane, steps.length]);

  useLayoutEffect(() => {
    if (!open || phase !== "tour") return;

    let rafId: number | null = null;
    let settleTimer: number | null = null;

    if (needsSettleRef.current) {
      // Wait for menu (220ms) or left-pane (260ms) slide transition before gliding once
      settleTimer = window.setTimeout(() => {
        needsSettleRef.current = false;
        measureTarget();
        setSettling(false);
      }, 240);
    } else {
      measureTarget();
      rafId = window.requestAnimationFrame(measureTarget);
    }

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [open, phase, safeIndex, menuOpen, leftPane, measureTarget]);

  useLayoutEffect(() => {
    if (!open || phase !== "tour" || !tooltipRef.current) return;
    const node = tooltipRef.current;
    const updateHeight = () => {
      const h = node.getBoundingClientRect().height;
      if (h > 0) setCardHeight(h);
    };
    updateHeight();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateHeight);
    ro.observe(node);
    return () => ro.disconnect();
  }, [open, phase, safeIndex, previewRevealed]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finishWithFade("chat");
      } else if (e.key === "ArrowRight") {
        if (phase === "welcome") {
          transitionWithFade(() => {
            setDirection("forward");
            setStepIndex(0);
            onSyncTourState(steps[0].requiredUi);
            setPhase("tour");
          });
        } else if (phase === "tour") {
          if (safeIndex < steps.length - 1) {
            goToStep(safeIndex + 1);
          } else {
            transitionWithFade(() => {
              onSyncTourState({ menuOpen: false, leftPane: "chats" });
              setPhase("done");
            });
          }
        }
      } else if (e.key === "ArrowLeft") {
        if (phase === "done") {
          transitionWithFade(() => {
            setDirection("backward");
            setStepIndex(steps.length - 1);
            onSyncTourState(steps[steps.length - 1].requiredUi);
            setPhase("tour");
          });
        } else if (phase === "tour") {
          if (safeIndex > 0) goToStep(safeIndex - 1);
          else transitionWithFade(() => setPhase("welcome"));
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    open,
    phase,
    safeIndex,
    steps,
    goToStep,
    onSyncTourState,
    transitionWithFade,
    finishWithFade,
  ]);

  if (!open) return null;

  const modalOverlayFadeClass = `aegis-tour-backdrop-in transition-opacity duration-200 ${
    exiting ? "opacity-0 pointer-events-none" : "opacity-100"
  }`;
  const modalCardMotionClass = `aegis-tour-card-in transition-all duration-200 ease-out ${
    exiting ? "opacity-0 scale-[0.97] translate-y-2" : "opacity-100 scale-100 translate-y-0"
  }`;

  // Phase 1: Compact Welcome Card
  if (phase === "welcome") {
    return (
      <div
        className={`fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-md ${modalOverlayFadeClass}`}
        role="dialog"
        aria-modal="true"
        aria-label="Chào mừng đến với AegisChat"
        onClick={(e) => {
          e.stopPropagation();
          finishWithFade("chat");
        }}
      >
        <div
          className={`relative w-full max-w-[460px] overflow-hidden rounded-[24px] border shadow-2xl ${modalCardMotionClass} ${
            darkMode
              ? "border-slate-700/80 bg-slate-900 text-slate-100"
              : "border-slate-200/90 bg-white text-slate-900"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => finishWithFade("chat")}
            aria-label="Đóng hướng dẫn"
            className="absolute right-3.5 top-3.5 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-300/70 bg-white/90 text-slate-700 shadow-sm backdrop-blur-sm transition hover:bg-white hover:text-slate-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="relative h-[210px] w-full overflow-hidden border-b border-slate-200/60">
            <img
              src="/images/onboarding/slide-welcome.jpg"
              alt="Minh họa chào mừng đến với AegisChat"
              className="h-full w-full object-cover object-center"
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16"
              style={{
                background: darkMode
                  ? "linear-gradient(to top, rgba(15,23,42,0.72), transparent)"
                  : "linear-gradient(to top, rgba(239,246,255,0.88), transparent)",
              }}
            />
            <div className="absolute inset-x-0 bottom-3 flex items-center justify-center px-4">
              <div
                className={`inline-flex flex-wrap items-center justify-center gap-2 rounded-full border px-3.5 py-1 text-xs shadow-md backdrop-blur-md ${
                  darkMode
                    ? "border-slate-700/80 bg-slate-900/80 text-slate-100"
                    : "border-white/90 bg-white/90 text-slate-800"
                }`}
              >
                <span className="font-semibold">@{user.username}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isMinor
                      ? darkMode
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-emerald-50 text-emerald-700"
                      : darkMode
                        ? "bg-blue-500/20 text-blue-300"
                        : "bg-blue-50 text-blue-700"
                  }`}
                >
                  {isMinor ? <Lock className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
                  <span>{isMinor ? "Bảo vệ nghiêm ngặt (<18)" : "Trò chuyện an toàn"}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="px-7 pt-6 pb-5 text-center">
            <h2 className="text-[21px] font-bold leading-snug tracking-tight">
              Chào mừng {displayName} đến với AegisChat!
            </h2>
            <p
              className={`mx-auto mt-2.5 max-w-[370px] text-[13.5px] leading-[1.65] ${
                darkMode ? "text-slate-300" : "text-slate-600"
              }`}
            >
              Tài khoản của bạn đã sẵn sàng. Hãy cùng thực hành nhanh từng thao tác cơ bản để làm quen với giao diện nhé.
            </p>
          </div>

          <div className="flex items-center justify-center gap-2.5 px-7 pb-6">
            <button
              type="button"
              onClick={() => finishWithFade("chat")}
              className={`rounded-xl border px-4 py-2 text-sm font-medium transition cursor-pointer ${
                darkMode
                  ? "border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              Bỏ qua
            </button>
            <button
              type="button"
              onClick={() =>
                transitionWithFade(() => {
                  setDirection("forward");
                  setStepIndex(0);
                  onSyncTourState(steps[0].requiredUi);
                  setPhase("tour");
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 cursor-pointer"
            >
              <Compass className="h-4 w-4" />
              <span>Bắt đầu hướng dẫn</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Phase 3: Completion Card
  if (phase === "done") {
    return (
      <div
        className={`fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-md ${modalOverlayFadeClass}`}
        role="dialog"
        aria-modal="true"
        aria-label="Hoàn tất hướng dẫn AegisChat"
        onClick={(e) => {
          e.stopPropagation();
          finishWithFade("chat");
        }}
      >
        <div
          className={`relative w-full max-w-[460px] overflow-hidden rounded-[24px] border shadow-2xl ${modalCardMotionClass} ${
            darkMode
              ? "border-slate-700/80 bg-slate-900 text-slate-100"
              : "border-slate-200/90 bg-white text-slate-900"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => finishWithFade("chat")}
            aria-label="Đóng hướng dẫn"
            className="absolute right-3.5 top-3.5 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-300/70 bg-white/90 text-slate-700 shadow-sm backdrop-blur-sm transition hover:bg-white hover:text-slate-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div
            className={`flex h-[168px] flex-col items-center justify-center gap-3 border-b px-6 ${
              darkMode
                ? "border-slate-800 bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.28),_rgba(37,99,235,0.22)_55%,_rgba(15,23,42,0.96)_90%)]"
                : "border-slate-200/70 bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.18),_rgba(59,130,246,0.14)_55%,_rgba(248,250,252,0.95)_90%)]"
            }`}
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-blue-600 text-white shadow-lg shadow-blue-500/25">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold backdrop-blur-sm ${
                darkMode
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-emerald-200 bg-white/90 text-emerald-700"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Hoàn thành hướng dẫn</span>
            </span>
          </div>

          <div className="px-7 pt-6 pb-5 text-center">
            <h2 className="text-[21px] font-bold leading-snug tracking-tight">
              Mọi thứ đã sẵn sàng rồi, {displayName}!
            </h2>
            <div
              className={`mx-auto mt-2.5 max-w-[380px] space-y-2 text-[13.5px] leading-[1.65] ${
                darkMode ? "text-slate-300" : "text-slate-600"
              }`}
            >
              <p>
                Chúc bạn có những cuộc trò chuyện thật vui vẻ, thoải mái và an toàn cùng bạn bè trên AegisChat.
              </p>
              <p>
                Khi cần xem lại, bạn luôn có thể mở mục <strong>Hướng dẫn sử dụng</strong> trong menu <strong>☰</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 px-7 pb-6">
            <button
              type="button"
              onClick={() => finishWithFade("friends")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition cursor-pointer ${
                darkMode
                  ? "border-blue-500/40 bg-blue-500/15 text-blue-300 hover:bg-blue-500/25"
                  : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
              }`}
            >
              <UserPlus className="h-4 w-4" />
              <span>Tìm bạn bè ngay</span>
            </button>
            <button
              type="button"
              onClick={() => finishWithFade("chat")}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 cursor-pointer"
            >
              Bắt đầu trò chuyện
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Phase 2: Interactive Live Spotlight Tour
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;
  const pad = currentStep.pad;
  const cardWidth = Math.min(currentStep.width, viewport.w - 32);
  const progressPercent = ((safeIndex + 1) / steps.length) * 100;

  const cutoutStyle = targetRect
    ? {
        left: Math.max(4, targetRect.left - pad),
        top: Math.max(4, targetRect.top - pad),
        width: Math.max(24, Math.min(viewport.w - 8, targetRect.width + pad * 2)),
        height: Math.max(24, Math.min(viewport.h - 8, targetRect.height + pad * 2)),
        borderRadius: currentStep.radius,
      }
    : null;

  let tooltipLeft = clamp(
    (viewport.w - cardWidth) / 2,
    16,
    Math.max(16, viewport.w - cardWidth - 16)
  );
  let tooltipTop = clamp(
    (viewport.h - cardHeight) / 2,
    16,
    Math.max(16, viewport.h - cardHeight - 16)
  );
  let showLeftArrow = false;
  let arrowTop = 36;

  if (targetRect && cutoutStyle) {
    if (currentStep.placement === "center") {
      tooltipLeft = clamp(
        cutoutStyle.left + cutoutStyle.width / 2 - cardWidth / 2,
        16,
        Math.max(16, viewport.w - cardWidth - 16)
      );
      tooltipTop = clamp(
        cutoutStyle.top + cutoutStyle.height / 2 - cardHeight / 2,
        16,
        Math.max(16, viewport.h - cardHeight - 16)
      );
    } else {
      const gap = 18;
      const rightSpace = viewport.w - (cutoutStyle.left + cutoutStyle.width + gap + 16);
      const targetCenterY = cutoutStyle.top + cutoutStyle.height / 2;

      if (rightSpace >= cardWidth) {
        tooltipLeft = cutoutStyle.left + cutoutStyle.width + gap;
        tooltipTop = clamp(
          targetCenterY - cardHeight / 2,
          16,
          Math.max(16, viewport.h - cardHeight - 16)
        );
        showLeftArrow = true;
        arrowTop = clamp(targetCenterY - tooltipTop, 26, Math.max(26, cardHeight - 26));
      } else {
        tooltipLeft = clamp(
          (viewport.w - cardWidth) / 2,
          16,
          Math.max(16, viewport.w - cardWidth - 16)
        );
        tooltipTop = clamp(
          cutoutStyle.top + cutoutStyle.height + gap,
          16,
          Math.max(16, viewport.h - cardHeight - 16)
        );
      }
    }
  }

  return (
    <div
      className={`fixed inset-0 z-[1200] pointer-events-none aegis-tour-backdrop-in transition-opacity duration-200 ${
        exiting ? "opacity-0" : "opacity-100"
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`Hướng dẫn bước ${safeIndex + 1} trên ${steps.length}`}
    >
      {/* 4-panel click blocker leaving the cutout hole clickable on interactive steps */}
      {cutoutStyle ? (
        <>
          <div
            className="pointer-events-auto fixed left-0 right-0 top-0"
            style={{ height: Math.max(0, cutoutStyle.top) }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="pointer-events-auto fixed bottom-0 left-0 right-0"
            style={{ top: cutoutStyle.top + cutoutStyle.height }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="pointer-events-auto fixed left-0"
            style={{
              top: cutoutStyle.top,
              height: cutoutStyle.height,
              width: Math.max(0, cutoutStyle.left),
            }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="pointer-events-auto fixed right-0"
            style={{
              top: cutoutStyle.top,
              height: cutoutStyle.height,
              left: cutoutStyle.left + cutoutStyle.width,
            }}
            onClick={(e) => e.stopPropagation()}
          />
          {!currentStep.interactive && (
            <div
              className="pointer-events-auto fixed"
              style={{
                left: cutoutStyle.left,
                top: cutoutStyle.top,
                width: cutoutStyle.width,
                height: cutoutStyle.height,
              }}
              onClick={(e) => e.stopPropagation()}
            />
          )}
        </>
      ) : (
        <div
          className="pointer-events-auto fixed inset-0"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.58)" }}
          onClick={(e) => e.stopPropagation()}
        />
      )}

      {/* Animated Spotlight cutout (synchronized 460ms glide) */}
      {cutoutStyle && (
        <div
          className="pointer-events-none fixed"
          style={{
            left: cutoutStyle.left,
            top: cutoutStyle.top,
            width: cutoutStyle.width,
            height: cutoutStyle.height,
            borderRadius: cutoutStyle.borderRadius,
            opacity: settling ? 0.55 : 1,
            boxShadow:
              "0 0 0 9999px rgba(15, 23, 42, 0.58), 0 0 0 3px rgba(59, 130, 246, 0.94), 0 0 28px rgba(59, 130, 246, 0.45)",
            transition: `left 460ms ${GLIDE_EASE}, top 460ms ${GLIDE_EASE}, width 460ms ${GLIDE_EASE}, height 460ms ${GLIDE_EASE}, border-radius 360ms ${GLIDE_EASE}, opacity 220ms ease`,
            willChange: "left, top, width, height",
          }}
        >
          {currentStep.interactive && !settling && (
            <span
              className="absolute inset-0 animate-ping opacity-45 border-2 border-blue-400"
              style={{ borderRadius: cutoutStyle.borderRadius }}
            />
          )}
        </div>
      )}

      {/* Tooltip Card (synchronized 460ms glide + smooth top progress bar) */}
      <div
        ref={tooltipRef}
        onClick={(e) => e.stopPropagation()}
        className={`pointer-events-auto fixed rounded-2xl border p-5 shadow-2xl ${
          darkMode
            ? "border-slate-700/90 bg-slate-900 text-slate-100"
            : "border-slate-200/90 bg-white text-slate-900"
        }`}
        style={{
          left: tooltipLeft,
          top: tooltipTop,
          width: cardWidth,
          maxWidth: "calc(100vw - 32px)",
          opacity: exiting ? 0 : settling ? 0.72 : 1,
          transform: exiting ? "scale(0.97)" : "scale(1)",
          transition: `left 460ms ${GLIDE_EASE}, top 460ms ${GLIDE_EASE}, width 460ms ${GLIDE_EASE}, opacity 220ms ease, transform 220ms ease`,
          willChange: "left, top, width, opacity",
        }}
      >
        {/* Continuous sleek progress bar along top edge */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] overflow-hidden rounded-t-2xl ${
            darkMode ? "bg-slate-800" : "bg-slate-100"
          }`}
        >
          <div
            className="h-full rounded-r-full bg-gradient-to-r from-blue-500 to-blue-600"
            style={{
              width: `${progressPercent}%`,
              transition: `width 460ms ${GLIDE_EASE}`,
            }}
          />
        </div>

        {/* Synchronized dynamic left arrow */}
        {showLeftArrow && (
          <div
            aria-hidden="true"
            className={`absolute -left-[7px] h-3.5 w-3.5 rotate-45 border-b border-l ${
              darkMode
                ? "border-slate-700/90 bg-slate-900"
                : "border-slate-200/90 bg-white"
            }`}
            style={{
              top: arrowTop - 7,
              transition: `top 460ms ${GLIDE_EASE}, opacity 220ms ease`,
            }}
          />
        )}

        <div className="flex items-start justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              darkMode ? "bg-blue-500/20 text-blue-300" : "bg-blue-50 text-blue-700"
            }`}
          >
            Bước {safeIndex + 1} / {steps.length}
          </span>
          <button
            type="button"
            onClick={() => finishWithFade("chat")}
            aria-label="Đóng hướng dẫn"
            className={`-mr-1 -mt-1 inline-flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
              darkMode
                ? "text-slate-400 hover:bg-slate-800 hover:text-white"
                : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Directional animated step content */}
        <div
          key={currentStep.id}
          className={direction === "forward" ? "aegis-tour-step-fwd" : "aegis-tour-step-bwd"}
        >
          <h3 className="mt-2.5 text-[17px] font-bold leading-snug tracking-tight">
            {currentStep.title}
          </h3>
          <p
            className={`mt-1.5 text-[13.5px] leading-[1.6] ${
              darkMode ? "text-slate-300" : "text-slate-600"
            }`}
          >
            {currentStep.description}
          </p>

          {currentStep.interactive && currentStep.interactiveHint && (
            <div
              className={`mt-3 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium ${
                darkMode
                  ? "border-blue-500/35 bg-blue-500/15 text-blue-300"
                  : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              <MousePointerClick className="h-3.5 w-3.5 shrink-0" />
              <span>{currentStep.interactiveHint}</span>
            </div>
          )}

          {currentStep.hasMediaPreview && (
            <div className="mt-3.5">
              {isMinor ? (
                <div className="relative h-[146px] w-full overflow-hidden rounded-xl border border-emerald-200/70">
                  <img
                    src="/images/onboarding/slide-minor-shield.jpg"
                    alt="Minh họa chế độ bảo vệ nghiêm ngặt dưới 18 tuổi"
                    className="h-full w-full object-cover object-center"
                  />
                  <div className="absolute inset-x-0 bottom-2.5 flex justify-center px-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-md ${
                        darkMode
                          ? "border-emerald-500/40 bg-slate-900/80 text-emerald-300"
                          : "border-emerald-200 bg-white/90 text-emerald-700"
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      <span>Tự động ẩn hoàn toàn (&lt;18)</span>
                    </span>
                  </div>
                </div>
              ) : (
                <div className="relative h-[160px] w-full overflow-hidden rounded-xl border border-slate-200/70 bg-slate-900">
                  <img
                    src="/images/onboarding/slide-watermelon.jpg"
                    alt="Ảnh minh họa cắt dưa hấu trên thớt"
                    className={`h-full w-full object-cover transition-all duration-500 ${
                      previewRevealed
                        ? "blur-0 scale-100 brightness-100"
                        : "blur-xl scale-110 brightness-[0.45]"
                    }`}
                  />
                  {!previewRevealed ? (
                    <div className="absolute inset-0 flex flex-col justify-between p-3.5 text-white">
                      <div className="pr-24">
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200 backdrop-blur-sm">
                          <EyeOff className="h-3 w-3" />
                          <span>Ảnh bị ẩn</span>
                        </span>
                      </div>
                      <p className="text-xs font-medium leading-snug text-slate-100">
                        Bị ẩn vì có thể chứa cảnh máu me hoặc thương tích.
                      </p>
                      <span className="text-[11px] font-medium text-slate-200/90">Báo cáo nhầm</span>
                    </div>
                  ) : (
                    <div className="absolute inset-x-2 bottom-2 rounded-lg border border-white/25 bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-slate-100 backdrop-blur-md">
                      Ảnh cắt dưa hấu dễ bị nhận diện nhầm. Bạn có thể bấm Báo cáo nhầm.
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewRevealed((v) => !v)}
                    className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border border-white/30 bg-slate-900/75 px-2.5 py-1 text-[11px] font-semibold text-white shadow backdrop-blur-sm transition hover:bg-slate-900/90 cursor-pointer"
                  >
                    {previewRevealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    <span>{previewRevealed ? "Ẩn lại" : "Xem ảnh"}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div
          className={`mt-4 flex items-center justify-between gap-2 border-t pt-3.5 ${
            darkMode ? "border-slate-800" : "border-slate-100"
          }`}
        >
          <button
            type="button"
            onClick={() => finishWithFade("chat")}
            className={`rounded-lg px-2 py-1.5 text-xs font-medium transition cursor-pointer ${
              darkMode
                ? "text-slate-400 hover:text-slate-200"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Bỏ qua
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => goToStep(safeIndex - 1)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  darkMode
                    ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Quay lại
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={() =>
                  transitionWithFade(() => {
                    onSyncTourState({ menuOpen: false, leftPane: "chats" });
                    setPhase("done");
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 cursor-pointer"
              >
                <span>Tiếp tục</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(safeIndex + 1)}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 cursor-pointer"
              >
                <span>Tiếp theo</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
