/**
 * Màn hình Chat chính tuân thủ 1:1 kiến trúc Floating Islands trên Wallpaper trong DESIGN_SYSTEM.md & design-preview.html:
 * - Đảo Trái (332px): nút ☰ (Menu pop + badges) + Search pill + 3 Tab (Tất cả | Chưa đọc | Nhóm) + FAB ✎ + Push/Pop Drawers
 * - Khung Chat giữa (max-w-740px trên Wallpaper): Floating Header (i) + Tin nhắn (mốc giờ pill, Request Banner) + Staged Bar + Floating Composer
 * - Đảo Phải (320px, mặc định đóng < 1200px): Tự phân biệt Group Info (4 tab: Thành viên | Phương tiện | Tệp | Liên kết) vs User Info (3 tab + @username Hạn chế/Chặn) + Tùy chỉnh
 * - Cài đặt 2–3 tầng đầy đủ: Hồ sơ cá nhân (+ Đổi mật khẩu), An toàn nội dung (+ Trạng thái tài khoản 3 dòng), Quyền riêng tư (+ Hạn chế/Chặn), Thông báo & Âm thanh, Giao diện
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  Ban,
  Bell,
  BellOff,
  BookOpen,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Info,
  KeyRound,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Mail,
  MailOpen,
  Maximize2,
  Menu,
  MessageSquare,
  Moon,
  MoreVertical,
  Palette,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Search,
  Send,
  Shield,
  ShieldCheck,
  ShieldOff,
  Sliders,
  Trash2,
  User as UserIcon,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  Video,
  X,
  XCircle
} from "lucide-react";
import { ApiError, apiClient, apiStorage, getRoomAvatarUrl, getUserAvatarUrl } from "@/services/apiClient";
import { stompService } from "@/services/stompClient";
import type { ChatRoom, FolderStatus, FriendshipItem, RoomMemberProfile, UserProfile, UserSearchItem } from "@/types/chat";
import type { ChatMessageView, TrustScoreLogItem } from "@/types/moderation";
import { ImageMessageBubble } from "@/components/chat/image/ImageMessageBubble";
import { VideoMessageBubble } from "@/components/chat/video/VideoMessageBubble";
import { MediaLightbox, type LightboxMediaItem } from "@/components/chat/MediaLightbox";
import { AppealModal } from "@/components/chat/image/AppealModal";
import { AdminPortalOverlay } from "@/components/admin/AdminPortalOverlay";
import {
  OnboardingCarouselModal,
  ONBOARDING_JUST_REGISTERED_KEY,
  hasCompletedOnboarding,
  markOnboardingCompleted,
} from "@/components/chat/OnboardingCarouselModal";
import { PasswordRequirements } from "@/components/auth/PasswordRequirements";
import { evaluatePasswordPolicy, PASSWORD_POLICY_ERROR } from "@/utils/passwordPolicy";

interface ChatPageProps {
  user: UserProfile;
  darkMode: boolean;
  onToggleDark: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onLogout: () => void;
}

type LeftPaneType = "chats" | "friends" | "folder" | "settings";
type SettingsSubType = null | "profile" | "safety" | "privacy" | "notifications" | "appearance";
type SettingsTier3Type = null | "password" | "trust" | "restricted" | "blocked";

type NoticeTone = "success" | "error" | "warning" | "info";
type NoticeZone = "left" | "center" | "right";
interface NoticeState {
  text: string;
  tone: NoticeTone;
}

interface StagedAttachment {
  kind: "media" | "file";
  mediaType?: "IMAGE" | "VIDEO";
  file: File;
  name: string;
  meta: string;
  extLabel: string;
}

const THEME_PRESETS = [
  {
    color: "#2563EB",
    accent: "#2563EB",
    label: "Aegis Sapphire",
    dark: false,
    lightBg: "linear-gradient(155deg, #DCE8F8 0%, #CEE0F7 100%)",
    darkBg: "linear-gradient(155deg, #090F1D 0%, #0E1729 100%)",
    patternStrokeLight: "#2563EB",
    patternStrokeDark: "#93C5FD"
  },
  {
    color: "#0D9488",
    accent: "#0D9488",
    label: "Teal Shield",
    dark: false,
    lightBg: "linear-gradient(155deg, #CEF2EB 0%, #B2E6DC 100%)",
    darkBg: "linear-gradient(155deg, #052224 0%, #0B3A3D 100%)",
    patternStrokeLight: "#0D9488",
    patternStrokeDark: "#5EEAD4"
  },
  {
    color: "#4F46E5",
    accent: "#4F46E5",
    label: "Indigo Sky",
    dark: false,
    lightBg: "linear-gradient(155deg, #DEE1FC 0%, #CBD1F9 100%)",
    darkBg: "linear-gradient(155deg, #10102C 0%, #1F1F52 100%)",
    patternStrokeLight: "#4F46E5",
    patternStrokeDark: "#A5B4FC"
  },
  {
    color: "#15803D",
    accent: "#15803D",
    label: "Forest Mint",
    dark: false,
    lightBg: "linear-gradient(155deg, #D1F2DC 0%, #B5E6C6 100%)",
    darkBg: "linear-gradient(155deg, #072214 0%, #103C24 100%)",
    patternStrokeLight: "#15803D",
    patternStrokeDark: "#86EFAC"
  },
  {
    color: "#334155",
    accent: "#475569",
    label: "Midnight Slate",
    dark: true,
    lightBg: "linear-gradient(155deg, #E2E8F0 0%, #CBD5E1 100%)",
    darkBg: "linear-gradient(155deg, #0B1120 0%, #1E293B 100%)",
    patternStrokeLight: "#334155",
    patternStrokeDark: "#CBD5E1"
  }
];

function buildStagePattern(hexColor: string, opacity: number): string {
  const encoded = encodeURIComponent(hexColor);
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='144' height='144' viewBox='0 0 144 144'%3E%3Cg fill='none' stroke='${encoded}' stroke-opacity='${opacity}' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M34 18l12 4.5v9.5c0 8.5-5.2 14.2-12 17-6.8-2.8-12-8.5-12-17v-9.5L34 18z'/%3E%3Cpath d='M96 32h22a5 5 0 0 1 5 5v11a5 5 0 0 1-5 5h-12l-6 5v-5h-4a5 5 0 0 1-5-5V37a5 5 0 0 1 5-5z'/%3E%3Ccircle cx='34' cy='98' r='10'/%3E%3Cpath d='M30.5 98l2.5 2.5 4.5-5'/%3E%3Crect x='94' y='90' width='20' height='15' rx='3'/%3E%3Cpath d='M99 90v-4a5 5 0 0 1 10 0v4'/%3E%3C/g%3E%3C/svg%3E")`;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 60;

function initials(name?: string | null): string {
  const clean = (name || "AC").replace(/\s*\([^)]*\)\s*/g, " ").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
  }
  return (clean || "AC").slice(0, 2).toUpperCase();
}

const AVATAR_TONE_COUNT = 8;

function getAvatarToneIndex(seed?: string | null): number {
  const key = (seed || "aegis").trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % AVATAR_TONE_COUNT;
}

function avatarToneClass(seed?: string | null): string {
  return `av-tone-${getAvatarToneIndex(seed)}`;
}

function senderToneClass(seed?: string | null): string {
  return `sn-tone-${getAvatarToneIndex(seed)}`;
}

function formatTimeShort(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function formatSidebarTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) return "Hôm qua";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  if (d.getFullYear() === now.getFullYear()) return `${dd}/${mm}`;
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function trimTextPreview(text?: string | null): string {
  if (!text) return "";
  const normalized = text.trim().replace(/\s+/g, " ");
  return normalized.length > 60 ? `${normalized.slice(0, 60)}...` : normalized;
}

function shortSenderName(name?: string | null): string {
  if (!name) return "";
  const trimmed = name.trim();
  if (trimmed.length <= 10) return trimmed;
  const parts = trimmed.split(/\s+/);
  return parts[parts.length - 1] || trimmed;
}

function buildPreviewFromMessage(msg: ChatMessageView): string {
  const status = String(msg.moderationStatus || "");
  if (msg.messageType === "IMAGE") {
    if (status === "BLOCKED") return "Ảnh đã bị ẩn do vi phạm";
    if (status === "PENDING" || status === "PREMOD_HOLD") {
      return "Đang kiểm duyệt một ảnh...";
    }
    return "Đã gửi một ảnh";
  }
  if (msg.messageType === "VIDEO") {
    if (status === "BLOCKED") return "Video đã bị ẩn do vi phạm";
    if (status === "PENDING" || status === "PREMOD_HOLD") {
      return "Đang kiểm duyệt một video...";
    }
    return "Đã gửi một video";
  }
  return trimTextPreview(msg.textContent);
}

function sortRoomsByRecent(list: ChatRoom[]): ChatRoom[] {
  return [...list].sort((a, b) => {
    const aPinned = a.pinnedAt ? 0 : 1;
    const bPinned = b.pinnedAt ? 0 : 1;
    if (aPinned !== bPinned) return aPinned - bPinned;
    if (a.pinnedAt && b.pinnedAt) {
      return new Date(b.pinnedAt).getTime() - new Date(a.pinnedAt).getTime();
    }
    const ta = new Date(a.lastMessageAt || a.createdAt || 0).getTime();
    const tb = new Date(b.lastMessageAt || b.createdAt || 0).getTime();
    return tb - ta;
  });
}

function stripViChar(ch: string): string {
  if (ch === "đ" || ch === "Đ") return "d";
  return ch
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function findDiacriticInsensitiveRanges(text: string, query: string): Array<[number, number]> {
  const cleanQ = Array.from(query.trim()).map(stripViChar).join("");
  if (!cleanQ) return [];
  const origChars = Array.from(text);
  let normStr = "";
  const charToOrigStart: number[] = [];
  const charToOrigEnd: number[] = [];
  let cursor = 0;
  for (const ch of origChars) {
    const stripped = stripViChar(ch);
    const nextCursor = cursor + ch.length;
    for (let i = 0; i < stripped.length; i++) {
      normStr += stripped[i];
      charToOrigStart.push(cursor);
      charToOrigEnd.push(nextCursor);
    }
    cursor = nextCursor;
  }
  const ranges: Array<[number, number]> = [];
  let pos = 0;
  while (pos <= normStr.length - cleanQ.length) {
    const idx = normStr.indexOf(cleanQ, pos);
    if (idx === -1) break;
    const endIdx = idx + cleanQ.length - 1;
    ranges.push([charToOrigStart[idx], charToOrigEnd[endIdx]]);
    pos = idx + Math.max(1, cleanQ.length);
  }
  return ranges;
}

function renderHighlightedText(text: string, query: string, isActiveMatch: boolean) {
  if (!query.trim()) return text;
  const ranges = findDiacriticInsensitiveRanges(text, query);
  if (ranges.length === 0) return text;
  const nodes: Array<string | JSX.Element> = [];
  let last = 0;
  ranges.forEach(([start, end], i) => {
    if (start > last) {
      nodes.push(text.slice(last, start));
    }
    nodes.push(
      <mark key={`${start}-${end}-${i}`} className={`search-hl ${isActiveMatch ? "active" : ""}`}>
        {text.slice(start, end)}
      </mark>
    );
    last = end;
  });
  if (last < text.length) {
    nodes.push(text.slice(last));
  }
  return nodes;
}

function toSafeHttpUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function splitTrailingUrlPunctuation(rawUrl: string): { url: string; trailing: string } {
  let url = rawUrl;
  let trailing = "";
  while (url.length > 0) {
    const ch = url[url.length - 1];
    if (ch === "." || ch === "," || ch === ";" || ch === ":" || ch === "!" || ch === "?") {
      trailing = ch + trailing;
      url = url.slice(0, -1);
      continue;
    }
    if (ch === ")") {
      const openCount = (url.match(/\(/g) || []).length;
      const closeCount = (url.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        trailing = ch + trailing;
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return { url, trailing };
}

function renderMessageTextWithLinks(text: string, query: string, isActiveMatch: boolean) {
  if (!text) return text;
  const urlPattern = /https?:\/\/[^\s<>"']+/gi;
  const nodes: Array<string | JSX.Element | Array<string | JSX.Element>> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;
  while ((match = urlPattern.exec(text)) !== null) {
    const start = match.index;
    const rawMatched = match[0];
    if (start > lastIndex) {
      nodes.push(renderHighlightedText(text.slice(lastIndex, start), query, isActiveMatch));
    }
    const { url: cleanUrl, trailing } = splitTrailingUrlPunctuation(rawMatched);
    const safeHref = toSafeHttpUrl(cleanUrl);
    if (safeHref) {
      nodes.push(
        <a
          key={`url-${start}-${tokenIdx}`}
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="msg-inline-link"
          onClick={(e) => e.stopPropagation()}
        >
          {renderHighlightedText(cleanUrl, query, isActiveMatch)}
        </a>
      );
      if (trailing) {
        nodes.push(renderHighlightedText(trailing, query, isActiveMatch));
      }
    } else {
      nodes.push(renderHighlightedText(rawMatched, query, isActiveMatch));
    }
    lastIndex = start + rawMatched.length;
    tokenIdx += 1;
  }
  if (lastIndex < text.length) {
    nodes.push(renderHighlightedText(text.slice(lastIndex), query, isActiveMatch));
  }
  return nodes;
}

function formatMonthLabel(iso?: string | null): string {
  if (!iso) return "Gần đây";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Gần đây";
  return `Tháng ${d.getMonth() + 1}`;
}

function formatDateVn(iso?: string | null): string | null {
  if (!iso) return null;
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(video.duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Không đọc được thời lượng video."));
    };
    video.src = url;
  });
}

function trustEventCopy(log: TrustScoreLogItem): { title: string; badge: string; cls: string; desc: string } {
  const isRefunded = log.logStatus === "REFUNDED";
  switch (log.reasonType) {
    case "AUTO_BLOCKED":
      return {
        title: "Nội dung bị chặn tự động",
        badge: isRefunded ? "Đã hoàn lại" : "Lưu ý",
        cls: isRefunded ? "badge-safe" : "badge-danger",
        desc: isRefunded
          ? "Cảnh báo trước đó đã được hoàn lại sau khi kiểm duyệt viên xác nhận an toàn."
          : "Hệ thống kiểm duyệt tự động đã chặn một nội dung vi phạm tiêu chuẩn an toàn."
      };
    case "ADMIN_CONFIRMED_VIOLATION":
      return {
        title: "Xác nhận vi phạm nội dung",
        badge: isRefunded ? "Đã hoàn lại" : "Vi phạm",
        cls: isRefunded ? "badge-safe" : "badge-danger",
        desc: "Kiểm duyệt viên đã xác nhận nội dung chưa phù hợp với quy tắc an toàn cộng đồng."
      };
    case "APPEAL_APPROVED":
      return {
        title: "Khiếu nại được chấp nhận",
        badge: "An toàn",
        cls: "badge-safe",
        desc: "Nội dung bạn gửi đã được kiểm duyệt viên xem xét lại và xác nhận an toàn."
      };
    case "APPEAL_REJECTED":
      return {
        title: "Khiếu nại không được chấp nhận",
        badge: "Giữ nguyên",
        cls: "badge-warn",
        desc: "Sau khi xem xét lại, kiểm duyệt viên giữ nguyên kết quả kiểm duyệt trước đó."
      };
    case "WEEKLY_RECOVERY":
      return {
        title: "Phục hồi trạng thái định kỳ",
        badge: "Tốt",
        cls: "badge-safe",
        desc: "Tài khoản duy trì hoạt động an toàn và được phục hồi định kỳ."
      };
    case "ADMIN_ADJUST":
      return {
        title: "Cập nhật từ quản trị viên",
        badge: log.deltaScore >= 0 ? "Khôi phục" : "Lưu ý",
        cls: log.deltaScore >= 0 ? "badge-brand" : "badge-warn",
        desc: "Quản trị viên đã xem xét và cập nhật trạng thái tài khoản của bạn."
      };
    case "BAN_RECOVERED":
      return {
        title: "Mở khóa lại tài khoản",
        badge: "Khôi phục",
        cls: "badge-safe",
        desc: "Tài khoản của bạn đã được khôi phục quyền sử dụng đầy đủ."
      };
    default:
      return {
        title: "Hoạt động bảo vệ tài khoản",
        badge: isRefunded ? "Đã hoàn lại" : "Ghi nhận",
        cls: isRefunded ? "badge-safe" : "badge-neutral",
        desc: "Hệ thống kiểm duyệt tự động ghi nhận biến động trạng thái an toàn."
      };
  }
}

export function ChatPage({ user, darkMode, onToggleDark, onUserUpdated, onLogout }: ChatPageProps) {
  // Responsive & Navigation States
  const [windowWidth, setWindowWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1440
  );
  const [leftPane, setLeftPane] = useState<LeftPaneType>("chats");
  const [menuOpen, setMenuOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1200 : true
  );
  const [rightCustomizeOpen, setRightCustomizeOpen] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [newMsgOpen, setNewMsgOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  useEffect(() => {
    let justRegistered = false;
    try {
      if (sessionStorage.getItem(ONBOARDING_JUST_REGISTERED_KEY) === user.id) {
        justRegistered = true;
        sessionStorage.removeItem(ONBOARDING_JUST_REGISTERED_KEY);
      }
    } catch {
      /* ignore storage errors */
    }
    if (justRegistered || !hasCompletedOnboarding(user.id)) {
      setLeftPane("chats");
      setMenuOpen(false);
      setMobileChatOpen(false);
      setOnboardingOpen(true);
    }
  }, [user.id]);

  const handleCompleteOnboarding = (action?: "chat" | "friends") => {
    markOnboardingCompleted(user.id);
    setOnboardingOpen(false);
    setMenuOpen(false);
    setSettingsSub(null);
    setSettingsTier3(null);
    if (action === "friends") {
      openLeftPane("friends");
    } else {
      setLeftPane("chats");
    }
  };

  const handleSyncTourState = useCallback(
    (state: { menuOpen: boolean; leftPane: LeftPaneType }) => {
      setMenuOpen(state.menuOpen);
      setLeftPane(state.leftPane);
      setSettingsSub(null);
      setSettingsTier3(null);
      setMobileChatOpen(false);
    },
    []
  );

  // Left Tabs & Drawers
  const [chatTab, setChatTab] = useState<"all" | "unread" | "group">("all");
  const [roomSearch, setRoomSearch] = useState("");
  const [searchedRooms, setSearchedRooms] = useState<ChatRoom[]>([]);
  const [unreadRoomIds, setUnreadRoomIds] = useState<Set<string>>(new Set());
  const [friendTab, setFriendTab] = useState<0 | 1 | 2>(0);
  const [friendFilter, setFriendFilter] = useState("");
  const [discoverUsers, setDiscoverUsers] = useState<UserSearchItem[]>([]);
  const [userDirectory, setUserDirectory] = useState<Record<string, UserSearchItem>>({});
  const [sentRequestIds, setSentRequestIds] = useState<Set<string>>(new Set());
  const [folderType, setFolderType] = useState<FolderStatus>("REQUEST");
  const [folderRooms, setFolderRooms] = useState<ChatRoom[]>([]);

  // Folder Counts for Badges
  const [requestRooms, setRequestRooms] = useState<ChatRoom[]>([]);
  const [archivedRooms, setArchivedRooms] = useState<ChatRoom[]>([]);
  const [restrictedRooms, setRestrictedRooms] = useState<ChatRoom[]>([]);
  const [adminPendingCount, setAdminPendingCount] = useState(0);

  // Settings 2-Tier & 3-Tier Sub-drawers
  const [settingsSub, setSettingsSub] = useState<SettingsSubType>(null);
  const [settingsTier3, setSettingsTier3] = useState<SettingsTier3Type>(null);
  const [trustLogs, setTrustLogs] = useState<TrustScoreLogItem[]>([]);
  const [roomTheme, setRoomTheme] = useState("#2563EB");
  const [roomMuted, setRoomMuted] = useState(false);
  const [displayNameInput, setDisplayNameInput] = useState(user.displayName);
  const [savingProfile, setSavingProfile] = useState(false);
  const [pwdCurrent, setPwdCurrent] = useState("");
  const [pwdNew, setPwdNew] = useState("");
  const [pwdConfirm, setPwdConfirm] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Real group members & Add Member right drawer
  const [roomMembers, setRoomMembers] = useState<RoomMemberProfile[]>([]);
  const [roomMembersRoomId, setRoomMembersRoomId] = useState<string | null>(null);
  const [rightAddMemberOpen, setRightAddMemberOpen] = useState(false);
  const [addMemberFilter, setAddMemberFilter] = useState("");
  const [selectedNewMembers, setSelectedNewMembers] = useState<string[]>([]);
  const [addingMembers, setAddingMembers] = useState(false);
  const [openMemberMenuId, setOpenMemberMenuId] = useState<string | null>(null);
  const [rightUserMenuOpen, setRightUserMenuOpen] = useState(false);

  // Receipts (Đã gửi / Đã nhận / Đã xem) & Typing Indicator
  const [typingByRoom, setTypingByRoom] = useState<Record<string, Record<string, number>>>({});
  const [presenceMap, setPresenceMap] = useState<Record<string, { online: boolean; lastSeenAt?: string | null }>>({});
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());
  const trackedPresenceIdsRef = useRef<string[]>([]);
  const lastTypingSentRef = useRef<number>(0);
  const typingIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingRoomRef = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [receiptPopoverOpen, setReceiptPopoverOpen] = useState(false);

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 120);
  };
  const [profileMember, setProfileMember] = useState<{
    id: string;
    displayName: string;
    username: string;
    avatarObjectKey?: string | null;
    isOwner: boolean;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    kind: "kick" | "transfer" | "leave" | "delete_chat" | "unfriend" | "block";
    targetId?: string;
    roomId?: string;
    targetName: string;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    room: ChatRoom;
    folder: FolderStatus;
    x: number;
    y: number;
  } | null>(null);

  // Wave 2: Customize drawer (rename group, AI-moderated group avatar, nicknames, theme)
  const [renameRoomOpen, setRenameRoomOpen] = useState(false);
  const [renameRoomInput, setRenameRoomInput] = useState("");
  const [savingRoomName, setSavingRoomName] = useState(false);
  const [uploadingRoomAvatar, setUploadingRoomAvatar] = useState(false);
  const [nicknamesOpen, setNicknamesOpen] = useState(false);
  const [nicknameDrafts, setNicknameDrafts] = useState<Record<string, string>>({});
  const [savingNicknameId, setSavingNicknameId] = useState<string | null>(null);
  const roomAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const [blockStrangers, setBlockStrangers] = useState(!user.allowStrangerMessages);
  const notifStorageKey = `aegis_notif_prefs_${user.id}`;
  const loadNotifPrefs = () => {
    try {
      const raw = localStorage.getItem(notifStorageKey);
      if (!raw) return { enabled: true, sound: true, preview: true };
      const parsed = JSON.parse(raw) as Partial<{ enabled: boolean; sound: boolean; preview: boolean }>;
      return {
        enabled: parsed.enabled !== false,
        sound: parsed.sound !== false,
        preview: parsed.preview !== false
      };
    } catch {
      return { enabled: true, sound: true, preview: true };
    }
  };
  const [notifEnabled, setNotifEnabled] = useState(() => loadNotifPrefs().enabled);
  const [notifSound, setNotifSound] = useState(() => loadNotifPrefs().sound);
  const [notifPreview, setNotifPreview] = useState(() => loadNotifPrefs().preview);
  const [incomingNotif, setIncomingNotif] = useState<{
    roomId: string;
    title: string;
    body: string;
    avatarText: string;
  } | null>(null);
  const notifPrefsRef = useRef({ enabled: notifEnabled, sound: notifSound, preview: notifPreview });
  const notifTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const allRoomsRef = useRef<ChatRoom[]>([]);
  const restrictedRoomIdsRef = useRef<Set<string>>(new Set());
  const [blockedUsers, setBlockedUsers] = useState<UserSearchItem[]>([]);

  useEffect(() => {
    const prefs = { enabled: notifEnabled, sound: notifSound, preview: notifPreview };
    notifPrefsRef.current = prefs;
    try {
      localStorage.setItem(notifStorageKey, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [notifEnabled, notifSound, notifPreview, notifStorageKey]);

  useEffect(() => {
    return () => {
      if (notifTimerRef.current !== null) {
        window.clearTimeout(notifTimerRef.current);
      }
    };
  }, []);

  const playNotificationChime = useCallback(() => {
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => undefined);
      }
      const now = ctx.currentTime;
      const playTone = (freq: number, start: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.07, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      playTone(880, now, 0.09);
      playTone(1174.66, now + 0.08, 0.14);
    } catch {
      // browser autoplay policy or audio unavailable
    }
  }, []);

  const triggerIncomingNotification = useCallback(
    (roomId: string, senderName: string, previewText: string) => {
      const prefs = notifPrefsRef.current;
      if (!prefs.enabled) return;
      const matched = allRoomsRef.current.find((r) => r.id === roomId);
      if (matched?.isMuted || restrictedRoomIdsRef.current.has(roomId)) return;

      if (prefs.sound) {
        playNotificationChime();
      }
      const title = prefs.preview ? senderName : "AegisChat";
      const body = prefs.preview ? (previewText || "Đã gửi một tin nhắn mới") : "Bạn có tin nhắn mới";
      setIncomingNotif({ roomId, title, body, avatarText: initials(senderName) });
      if (notifTimerRef.current !== null) {
        window.clearTimeout(notifTimerRef.current);
      }
      notifTimerRef.current = window.setTimeout(() => {
        setIncomingNotif(null);
      }, 4500);

      if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
        try {
          const nativeNotif = new Notification(title, { body });
          nativeNotif.onclick = () => {
            window.focus();
            nativeNotif.close();
          };
        } catch {
          // ignore desktop notification errors
        }
      }
    },
    [playNotificationChime]
  );

  // Right Tabs & Filter
  const [rightTabIdx, setRightTabIdx] = useState<number>(0);
  const [mediaKindFilter, setMediaKindFilter] = useState<"all" | "image" | "video">("all");
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState("");
  const [activeSearchMatchIdx, setActiveSearchMatchIdx] = useState(0);
  const messageNodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [mutualGroups, setMutualGroups] = useState<ChatRoom[]>([]);
  const [loadingMutualGroups, setLoadingMutualGroups] = useState(false);
  const [avatarLightboxUrl, setAvatarLightboxUrl] = useState<string | null>(null);
  const [mediaLightbox, setMediaLightbox] = useState<{
    items: LightboxMediaItem[];
    index: number;
  } | null>(null);

  // Core Data
  const [rooms, setRooms] = useState<ChatRoom[]>([]);

  useEffect(() => {
    allRoomsRef.current = [...rooms, ...requestRooms, ...archivedRooms, ...restrictedRooms];
    restrictedRoomIdsRef.current = new Set(restrictedRooms.map((r) => r.id));
  }, [rooms, requestRooms, archivedRooms, restrictedRooms]);
  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<FriendshipItem[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FriendshipItem[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  const [selectedRoomFolder, setSelectedRoomFolder] = useState<FolderStatus>("INBOX");
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [text, setText] = useState("");
  const [stagedAttachment, setStagedAttachment] = useState<StagedAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [profileNotice, setProfileNotice] = useState<NoticeState | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<NoticeState | null>(null);
  const [leftNotice, setLeftNotice] = useState<NoticeState | null>(null);
  const [centerNotice, setCenterNotice] = useState<NoticeState | null>(null);
  const [rightNotice, setRightNotice] = useState<NoticeState | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [failedAvatarKeys, setFailedAvatarKeys] = useState<Record<string, boolean>>({});

  // New message multi-recipient picker
  const [newMsgQuery, setNewMsgQuery] = useState("");
  const [newMsgCandidates, setNewMsgCandidates] = useState<UserSearchItem[]>([]);
  const [newMsgLoading, setNewMsgLoading] = useState(false);
  const [selectedRecipients, setSelectedRecipients] = useState<UserSearchItem[]>([]);
  const newMsgSearchSeqRef = useRef(0);
  const newMsgDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Appeal Modal
  const [appealTarget, setAppealTarget] = useState<{
    message: ChatMessageView;
    type: "FALSE_POSITIVE_APPEAL" | "FALSE_NEGATIVE_REPORT";
  } | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimersRef = useRef<Partial<Record<NoticeZone, ReturnType<typeof setTimeout>>>>({});
  const lastWideRef = useRef<boolean>(typeof window !== "undefined" ? window.innerWidth >= 1200 : true);

  const clearZoneNotice = (zone: NoticeZone) => {
    const existing = noticeTimersRef.current[zone];
    if (existing) clearTimeout(existing);
    delete noticeTimersRef.current[zone];
    if (zone === "left") setLeftNotice(null);
    else if (zone === "center") setCenterNotice(null);
    else setRightNotice(null);
  };

  const showZoneNotice = (zone: NoticeZone, text: string, tone: NoticeTone = "info", durationMs = 4000) => {
    const existing = noticeTimersRef.current[zone];
    if (existing) clearTimeout(existing);
    const payload: NoticeState = { text, tone };
    if (zone === "left") setLeftNotice(payload);
    else if (zone === "center") setCenterNotice(payload);
    else setRightNotice(payload);
    noticeTimersRef.current[zone] = setTimeout(() => {
      clearZoneNotice(zone);
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      Object.values(noticeTimersRef.current).forEach((t) => t && clearTimeout(t));
    };
  }, []);

  const renderNoticeIcon = (tone: NoticeTone) => {
    if (tone === "success") return <CheckCircle2 className="h-4 w-4 notice-icon" />;
    if (tone === "error") return <XCircle className="h-4 w-4 notice-icon" />;
    if (tone === "warning") return <AlertTriangle className="h-4 w-4 notice-icon" />;
    return <Info className="h-4 w-4 notice-icon" />;
  };

  const renderNoticeBanner = (notice: NoticeState | null, className: string, onClose: () => void) => {
    if (!notice) return null;
    return (
      <div className={`${className} notice-${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}>
        {renderNoticeIcon(notice.tone)}
        <span className="notice-text">{notice.text}</span>
        <button type="button" className="notice-close" aria-label="Đóng thông báo" onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  };

  const renderAvatarContent = (
    userId?: string | null,
    displayName?: string | null,
    avatarObjectKey?: string | null
  ) => {
    const url = getUserAvatarUrl(userId, avatarObjectKey);
    if (url && !failedAvatarKeys[url]) {
      return (
        <img
          src={url}
          alt={displayName || "Ảnh đại diện"}
          className="av-img"
          onError={() => setFailedAvatarKeys((prev) => (prev[url] ? prev : { ...prev, [url]: true }))}
        />
      );
    }
    return initials(displayName);
  };

  useEffect(() => {
    setDisplayNameInput(user.displayName);
    setBlockStrangers(!user.allowStrangerMessages);
  }, [user.displayName, user.allowStrangerMessages]);

  useEffect(() => {
    const preset = THEME_PRESETS.find((p) => p.color === roomTheme) || THEME_PRESETS[0];
    const bodyStyle = document.body.style;
    bodyStyle.setProperty("--room-theme", preset.accent || roomTheme);
    bodyStyle.setProperty("--stage-bg", darkMode ? preset.darkBg : preset.lightBg);
    bodyStyle.setProperty(
      "--stage-pattern",
      buildStagePattern(darkMode ? preset.patternStrokeDark : preset.patternStrokeLight, darkMode ? 0.11 : 0.12)
    );
    return () => {
      bodyStyle.removeProperty("--room-theme");
      bodyStyle.removeProperty("--stage-bg");
      bodyStyle.removeProperty("--stage-pattern");
    };
  }, [roomTheme, darkMode]);

  // Responsive layout sync matching design-preview.html
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      setWindowWidth(w);
      setMenuOpen(false);
      setAttachMenuOpen(false);
      if (w < 1200 && lastWideRef.current) {
        setRightOpen(false);
      } else if (w >= 1200) {
        setMobileChatOpen(false);
      }
      lastWideRef.current = w >= 1200;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    let active = true;
    void apiClient
      .me()
      .then((fresh) => {
        if (!active) return;
        apiStorage.setUser(fresh);
        onUserUpdated(fresh);
        setDisplayNameInput(fresh.displayName);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const mergeDirectory = (list: UserSearchItem[]) => {
    setUserDirectory((prev) => {
      const next = { ...prev };
      list.forEach((u) => {
        next[u.id] = u;
      });
      return next;
    });
  };

  const refreshSidebar = async () => {
    const [inbox, reqFolder, archFolder, restFolder, f, inReqs, outReqs, allUsers] = await Promise.all([
      apiClient.listRooms("INBOX"),
      apiClient.listRooms("REQUEST").catch(() => [] as ChatRoom[]),
      apiClient.listRooms("ARCHIVED").catch(() => [] as ChatRoom[]),
      apiClient.listRooms("RESTRICTED").catch(() => [] as ChatRoom[]),
      apiClient.listFriends(),
      apiClient.listFriendRequests("INCOMING"),
      apiClient.listFriendRequests("OUTGOING").catch(() => [] as FriendshipItem[]),
      apiClient.searchUsers("").catch(() => [] as UserSearchItem[])
    ]);
    setRooms(sortRoomsByRecent(inbox));
    setRequestRooms(sortRoomsByRecent(reqFolder));
    setArchivedRooms(sortRoomsByRecent(archFolder));
    setRestrictedRooms(sortRoomsByRecent(restFolder));
    setFriends(f);
    setIncomingReqs(inReqs);
    setOutgoingReqs(outReqs);
    setSentRequestIds(new Set(outReqs.map((r) => r.addresseeId)));
    mergeDirectory(allUsers);
    setDiscoverUsers(allUsers);
    if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
      apiClient
        .listTickets()
        .then((t) => setAdminPendingCount(t.filter((x) => x.status === "PENDING" || x.status === "IN_REVIEW").length))
        .catch(() => undefined);
    }
  };

  const refreshRoomLists = async () => {
    const [inbox, reqFolder, archFolder, restFolder] = await Promise.all([
      apiClient.listRooms("INBOX"),
      apiClient.listRooms("REQUEST").catch(() => [] as ChatRoom[]),
      apiClient.listRooms("ARCHIVED").catch(() => [] as ChatRoom[]),
      apiClient.listRooms("RESTRICTED").catch(() => [] as ChatRoom[])
    ]);
    setRooms(sortRoomsByRecent(inbox));
    setRequestRooms(sortRoomsByRecent(reqFolder));
    setArchivedRooms(sortRoomsByRecent(archFolder));
    setRestrictedRooms(sortRoomsByRecent(restFolder));
  };

  const patchRoomLastMessage = (roomId: string, patch: Partial<ChatRoom>) => {
    const apply = (prev: ChatRoom[]) => {
      if (!prev.some((r) => r.id === roomId)) return prev;
      return sortRoomsByRecent(prev.map((r) => (r.id === roomId ? { ...r, ...patch } : r)));
    };
    setRooms(apply);
    setRequestRooms(apply);
    setArchivedRooms(apply);
    setRestrictedRooms(apply);
  };

  const formatRoomSubtitle = (r: ChatRoom): string => {
    if (!r.lastMessagePreview) return "Chưa có tin nhắn";
    if (r.lastMessageSenderId === user.id) return `Bạn: ${r.lastMessagePreview}`;
    if (r.roomType === "GROUP" && r.lastMessageSenderName) {
      return `${shortSenderName(r.lastMessageSenderName)}: ${r.lastMessagePreview}`;
    }
    return r.lastMessagePreview;
  };

  const refreshMessages = async (roomId: string) => {
    const list = await apiClient.listMessages(roomId, 50);
    setMessages([...list].reverse());
    if (list.length > 0) {
      const latest = list[0];
      const member = selectedRoom?.id === roomId
        ? roomMembers.find((mb) => mb.userId === latest.senderId)
        : undefined;
      const resolvedSenderName =
        latest.senderId === user.id
          ? user.displayName
          : member?.nickname?.trim() || member?.displayName || userDirectory[latest.senderId]?.displayName || null;
      patchRoomLastMessage(roomId, {
        lastMessagePreview: buildPreviewFromMessage(latest),
        lastMessageAt: latest.createdAt,
        lastMessageSenderId: latest.senderId,
        lastMessageSenderName: resolvedSenderName,
        lastMessageType: latest.messageType,
        lastMessageStatus: latest.moderationStatus
      });
    }
  };

  useEffect(() => {
    void refreshSidebar().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedRoom) return;
    setUnreadRoomIds((prev) => {
      if (!prev.has(selectedRoom.id)) return prev;
      const next = new Set(prev);
      next.delete(selectedRoom.id);
      return next;
    });
    setRightTabIdx(0);
    setRightAddMemberOpen(false);
    setRightCustomizeOpen(false);
    setRenameRoomOpen(false);
    setNicknamesOpen(false);
    setOpenMemberMenuId(null);
    setRightUserMenuOpen(false);
    setProfileMember(null);
    setAddMemberFilter("");
    setSelectedNewMembers([]);
    setInChatSearchOpen(false);
    setInChatSearchQuery("");
    setShowScrollDown(false);
    setReceiptPopoverOpen(false);
    setMediaLightbox(null);
    if (selectedRoom.themeColor) {
      setRoomTheme(selectedRoom.themeColor);
    }
    setRoomMuted(Boolean(selectedRoom.isMuted));
    void refreshMessages(selectedRoom.id).catch(() => undefined);
    if (
      selectedRoomFolder !== "REQUEST" &&
      selectedRoomFolder !== "RESTRICTED" &&
      document.visibilityState === "visible"
    ) {
      const clearUnreadLocal = (prev: ChatRoom[]) =>
        prev.some((x) => x.id === selectedRoom.id && ((x.unreadCount ?? 0) > 0 || x.markedUnread))
          ? prev.map((x) =>
              x.id === selectedRoom.id ? { ...x, unreadCount: 0, markedUnread: false } : x
            )
          : prev;
      setRooms(clearUnreadLocal);
      setArchivedRooms(clearUnreadLocal);
      setFolderRooms(clearUnreadLocal);
      void apiClient.markRoomRead(selectedRoom.id).catch(() => undefined);
      stompService.sendRead(selectedRoom.id);
    }
    let cancelled = false;
    setRoomMembers([]);
    setRoomMembersRoomId(null);
    void apiClient
      .listRoomMembers(selectedRoom.id)
      .then((members) => {
        if (cancelled) return;
        setRoomMembers(members);
        setRoomMembersRoomId(selectedRoom.id);
        const drafts: Record<string, string> = {};
        members.forEach((m) => {
          drafts[m.userId] = m.nickname || "";
        });
        setNicknameDrafts(drafts);
        mergeDirectory(
          members.map((m) => ({
            id: m.userId,
            username: m.username,
            displayName: m.displayName,
            avatarObjectKey: m.avatarObjectKey,
            accountType: userDirectory[m.userId]?.accountType || "ADULT"
          }))
        );
      })
      .catch(() => {
        if (cancelled) return;
        setRoomMembers([]);
        setRoomMembersRoomId(null);
      });
    return () => {
      cancelled = true;
      if (typingRoomRef.current) {
        stompService.sendTyping(typingRoomRef.current, false);
        typingRoomRef.current = null;
        lastTypingSentRef.current = 0;
      }
      if (typingIdleTimerRef.current) {
        clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
    };
  }, [selectedRoom]);

  const applyTypingEvent = (roomId: string, uid: string, isTyping: boolean) => {
    if (!roomId || !uid || uid === user.id) return;
    setTypingByRoom((prev) => {
      const cur = prev[roomId] ? { ...prev[roomId] } : {};
      if (isTyping) {
        cur[uid] = Date.now() + 4200;
      } else {
        if (!(uid in cur)) return prev;
        delete cur[uid];
      }
      if (Object.keys(cur).length === 0) {
        const next = { ...prev };
        delete next[roomId];
        return next;
      }
      return { ...prev, [roomId]: cur };
    });
  };

  const applyReceiptUpdate = (
    roomId: string,
    uid: string,
    lastDeliveredAt?: string | null,
    lastReadAt?: string | null
  ) => {
    if (!roomId || !uid) return;
    const pickLater = (a?: string | null, b?: string | null): string | null | undefined => {
      if (!b) return a;
      if (!a) return b;
      return new Date(b).getTime() > new Date(a).getTime() ? b : a;
    };
    if (selectedRoom?.id === roomId) {
      setRoomMembers((prev) =>
        prev.map((mb) =>
          mb.userId === uid
            ? {
                ...mb,
                lastDeliveredAt: pickLater(mb.lastDeliveredAt, lastDeliveredAt),
                lastReadAt: pickLater(mb.lastReadAt, lastReadAt)
              }
            : mb
        )
      );
    }
    if (uid !== user.id) {
      const updateList = (prev: ChatRoom[]) => {
        if (!prev.some((r) => r.id === roomId)) return prev;
        return prev.map((r) =>
          r.id === roomId
            ? {
                ...r,
                peerMaxDeliveredAt: pickLater(r.peerMaxDeliveredAt, lastDeliveredAt),
                peerMaxReadAt: pickLater(r.peerMaxReadAt, lastReadAt)
              }
            : r
        );
      };
      setRooms(updateList);
      setRequestRooms(updateList);
      setArchivedRooms(updateList);
      setRestrictedRooms(updateList);
    }
  };

  const stopSelfTyping = () => {
    if (typingIdleTimerRef.current) {
      clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    if (typingRoomRef.current) {
      stompService.sendTyping(typingRoomRef.current, false);
      typingRoomRef.current = null;
      lastTypingSentRef.current = 0;
    }
  };

  const handleComposerTextChange = (val: string) => {
    setText(val);
    if (
      newMsgOpen ||
      !selectedRoom ||
      selectedRoomFolder === "REQUEST" ||
      selectedRoomFolder === "RESTRICTED"
    ) {
      return;
    }
    if (!val.trim()) {
      stopSelfTyping();
      return;
    }
    const now = Date.now();
    if (typingRoomRef.current !== selectedRoom.id || now - lastTypingSentRef.current >= 2000) {
      stompService.sendTyping(selectedRoom.id, true);
      typingRoomRef.current = selectedRoom.id;
      lastTypingSentRef.current = now;
    }
    if (typingIdleTimerRef.current) {
      clearTimeout(typingIdleTimerRef.current);
    }
    typingIdleTimerRef.current = setTimeout(() => {
      stopSelfTyping();
    }, 2500);
  };

  // Auto-expire stale typing indicators (e.g. peer closed tab abruptly)
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setTypingByRoom((prev) => {
        let changed = false;
        const next: Record<string, Record<string, number>> = {};
        for (const [rid, map] of Object.entries(prev)) {
          const kept: Record<string, number> = {};
          for (const [uid, exp] of Object.entries(map)) {
            if (exp > now) {
              kept[uid] = exp;
            } else {
              changed = true;
            }
          }
          if (Object.keys(kept).length > 0) {
            next[rid] = kept;
          } else if (Object.keys(map).length > 0) {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Send read receipt when tab becomes visible again
  useEffect(() => {
    const onVisibility = () => {
      if (
        document.visibilityState === "visible" &&
        selectedRoom &&
        selectedRoomFolder !== "REQUEST" &&
        selectedRoomFolder !== "RESTRICTED"
      ) {
        void apiClient.markRoomRead(selectedRoom.id).catch(() => undefined);
        stompService.sendRead(selectedRoom.id);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [selectedRoom, selectedRoomFolder]);

  const activeTypersInSelectedRoom = selectedRoom
    ? Object.keys(typingByRoom[selectedRoom.id] || {})
    : [];

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeTypersInSelectedRoom.length]);

  useEffect(() => {
    let unsubRoom: (() => void) | undefined;
    let unsubRoomEvents: (() => void) | undefined;
    let unsubTrustAlerts: (() => void) | undefined;

    stompService.connect(() => {
      void apiClient.ackDeliveredAll().catch(() => undefined);
      if (selectedRoom) {
        unsubRoom = stompService.subscribe(`/topic/room.${selectedRoom.id}`, (payload) => {
          const eventType = String(payload.eventType ?? "");
          if (eventType === "TYPING") {
            applyTypingEvent(selectedRoom.id, String(payload.userId ?? ""), Boolean(payload.isTyping));
            return;
          }
          if (eventType === "RECEIPT_UPDATED") {
            applyReceiptUpdate(
              selectedRoom.id,
              String(payload.userId ?? ""),
              payload.lastDeliveredAt ? String(payload.lastDeliveredAt) : null,
              payload.lastReadAt ? String(payload.lastReadAt) : null
            );
            return;
          }
          const msgObj = payload.message as Record<string, unknown> | undefined;
          const senderId = String(payload.senderId ?? msgObj?.senderId ?? "");
          if (senderId) {
            applyTypingEvent(selectedRoom.id, senderId, false);
          }
          void refreshMessages(selectedRoom.id).catch(() => undefined);
          if (
            senderId &&
            senderId !== user.id &&
            selectedRoomFolder !== "REQUEST" &&
            selectedRoomFolder !== "RESTRICTED" &&
            document.visibilityState === "visible"
          ) {
            stompService.sendRead(selectedRoom.id);
          }
        });
      }
      unsubRoomEvents = stompService.subscribe("/user/queue/room-events", (payload) => {
        const eventRoomId = String(payload.roomId ?? "");
        const eventType = String(payload.eventType ?? "");
        const eventSenderId = String(payload.senderId ?? "");
        if (eventType === "TYPING") {
          applyTypingEvent(eventRoomId, String(payload.userId ?? ""), Boolean(payload.isTyping));
          return;
        }
        if (eventType === "RECEIPT_UPDATED") {
          applyReceiptUpdate(
            eventRoomId,
            String(payload.userId ?? ""),
            payload.lastDeliveredAt ? String(payload.lastDeliveredAt) : null,
            payload.lastReadAt ? String(payload.lastReadAt) : null
          );
          return;
        }
        if (eventType === "NEW_MESSAGE_TEXT" && eventSenderId) {
          applyTypingEvent(eventRoomId, eventSenderId, false);
        }
        if (eventType === "MODERATION_UPDATED" || eventType === "NEW_MESSAGE_TEXT") {
          void refreshRoomLists().catch(() => undefined);
        }
        if (eventType === "NEW_MESSAGE_TEXT" && eventRoomId && eventSenderId !== user.id) {
          if (
            selectedRoom &&
            eventRoomId === selectedRoom.id &&
            selectedRoomFolder !== "REQUEST" &&
            selectedRoomFolder !== "RESTRICTED" &&
            document.visibilityState === "visible"
          ) {
            stompService.sendRead(eventRoomId);
          } else {
            stompService.sendDelivered(eventRoomId);
          }
        }
        if (eventType === "MODERATION_UPDATED" && selectedRoom && eventRoomId === selectedRoom.id) {
          void refreshMessages(selectedRoom.id).catch(() => undefined);
        } else if (
          eventRoomId &&
          eventSenderId !== user.id &&
          (!selectedRoom || eventRoomId !== selectedRoom.id)
        ) {
          setUnreadRoomIds((prev) => new Set(prev).add(eventRoomId));
          if (eventType === "NEW_MESSAGE_TEXT") {
            const bumpUnread = (prev: ChatRoom[]) =>
              prev.some((x) => x.id === eventRoomId)
                ? prev.map((x) =>
                    x.id === eventRoomId
                      ? { ...x, unreadCount: (x.unreadCount ?? 0) + 1 }
                      : x
                  )
                : prev;
            setRooms(bumpUnread);
            setRequestRooms(bumpUnread);
            setArchivedRooms(bumpUnread);
            setRestrictedRooms(bumpUnread);
          }
        }
        if (eventType === "NEW_MESSAGE_TEXT" || eventType === "MODERATION_UPDATED") {
          const msgObj = payload.message as Record<string, unknown> | undefined;
          const effectiveSenderId = eventSenderId || String(msgObj?.senderId ?? "");
          const isViewingSameRoom =
            Boolean(selectedRoom) && eventRoomId === selectedRoom?.id && document.visibilityState === "visible";
          if (eventRoomId && effectiveSenderId && effectiveSenderId !== user.id && !isViewingSameRoom) {
            const targetRoom = allRoomsRef.current.find((r) => r.id === eventRoomId);
            const displayTitle = targetRoom?.name || "Tin nhắn mới";
            const previewText =
              eventType === "NEW_MESSAGE_TEXT"
                ? String(payload.previewText ?? "").trim()
                : msgObj?.messageType === "VIDEO"
                  ? "Đã gửi một video"
                  : "Đã gửi một ảnh";
            triggerIncomingNotification(eventRoomId, displayTitle, previewText);
          }
        }
      });
      unsubTrustAlerts = stompService.subscribe("/user/queue/moderation-alerts", (payload) => {
        if (payload.eventType === "TRUST_SCORE_UPDATED") {
          showZoneNotice("center", "Trạng thái bảo vệ tài khoản của bạn vừa được cập nhật.", "warning", 5000);
        }
      });
    });

    return () => {
      unsubRoom?.();
      unsubRoomEvents?.();
      unsubTrustAlerts?.();
    };
  }, [selectedRoom, selectedRoomFolder]);

  const isUserOnline = useCallback(
    (targetId?: string | null): boolean => {
      if (!targetId) return false;
      if (targetId === user.id) return true;
      return Boolean(presenceMap[targetId]?.online);
    },
    [presenceMap, user.id]
  );

  const formatPresenceText = useCallback(
    (targetId?: string | null): string | null => {
      if (!targetId) return null;
      if (targetId === user.id || presenceMap[targetId]?.online) return "Đang hoạt động";
      const lastSeen = presenceMap[targetId]?.lastSeenAt;
      if (!lastSeen) return null;
      const seenMs = new Date(lastSeen).getTime();
      if (!Number.isFinite(seenMs)) return null;
      const diffSec = Math.max(0, Math.floor((presenceNowMs - seenMs) / 1000));
      if (diffSec < 60) return "Hoạt động vài giây trước";
      if (diffSec < 3600) return `Hoạt động ${Math.floor(diffSec / 60)} phút trước`;
      if (diffSec < 86400) return `Hoạt động ${Math.floor(diffSec / 3600)} giờ trước`;
      if (diffSec < 172800) return "Hoạt động hôm qua";
      if (diffSec < 604800) return `Hoạt động ${Math.floor(diffSec / 86400)} ngày trước`;
      return null;
    },
    [presenceMap, presenceNowMs, user.id]
  );

  const hasGroupOnlinePeer = useCallback(
    (roomObj?: ChatRoom | null): boolean => {
      if (!roomObj) return false;
      if (selectedRoom && roomObj.id === selectedRoom.id && roomMembersRoomId === roomObj.id && roomMembers.length > 0) {
        return roomMembers.some((m) => m.userId !== user.id && isUserOnline(m.userId));
      }
      return Boolean(roomObj.memberPreviews?.some((m) => m.userId !== user.id && isUserOnline(m.userId)));
    },
    [selectedRoom, roomMembersRoomId, roomMembers, user.id, isUserOnline]
  );

  const trackedPresenceKey = useMemo(() => {
    const ids = new Set<string>();
    const collectRoom = (r: ChatRoom) => {
      if (r.peerUserId && r.peerUserId !== user.id) ids.add(r.peerUserId);
      r.memberPreviews?.forEach((m) => {
        if (m.userId && m.userId !== user.id) ids.add(m.userId);
      });
    };
    rooms.forEach(collectRoom);
    requestRooms.forEach(collectRoom);
    archivedRooms.forEach(collectRoom);
    restrictedRooms.forEach(collectRoom);
    friends.forEach((f) => {
      const peerId = f.requesterId === user.id ? f.addresseeId : f.requesterId;
      if (peerId && peerId !== user.id) ids.add(peerId);
    });
    roomMembers.forEach((m) => {
      if (m.userId && m.userId !== user.id) ids.add(m.userId);
    });
    if (profileMember?.id && profileMember.id !== user.id) ids.add(profileMember.id);
    return Array.from(ids).sort().join(",");
  }, [rooms, requestRooms, archivedRooms, restrictedRooms, friends, roomMembers, profileMember?.id, user.id]);

  useEffect(() => {
    const ids = trackedPresenceKey ? trackedPresenceKey.split(",") : [];
    trackedPresenceIdsRef.current = ids;
    if (ids.length === 0) return;
    let active = true;
    void apiClient
      .queryPresence(ids)
      .then((res) => {
        if (!active || !res) return;
        setPresenceMap((prev) => ({ ...prev, ...res }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [trackedPresenceKey]);

  useEffect(() => {
    const timer = window.setInterval(() => setPresenceNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let unsubPresence: (() => void) | undefined;
    stompService.connect(() => {
      unsubPresence = stompService.subscribe("/topic/presence", (payload) => {
        if (payload.eventType !== "PRESENCE_UPDATED") return;
        const uid = String(payload.userId ?? "");
        if (!uid) return;
        const online = Boolean(payload.online);
        const lastSeenAt = payload.lastSeenAt ? String(payload.lastSeenAt) : undefined;
        setPresenceMap((prev) => ({
          ...prev,
          [uid]: {
            online,
            lastSeenAt: lastSeenAt ?? prev[uid]?.lastSeenAt ?? null
          }
        }));
        setPresenceNowMs(Date.now());
      });
      const ids = trackedPresenceIdsRef.current;
      if (ids.length > 0) {
        void apiClient
          .queryPresence(ids)
          .then((res) => {
            if (res) setPresenceMap((prev) => ({ ...prev, ...res }));
          })
          .catch(() => undefined);
      }
    });
    return () => {
      unsubPresence?.();
    };
  }, [user.id]);

  useEffect(() => {
    const closeMenus = () => {
      setMenuOpen(false);
      setAttachMenuOpen(false);
      setReceiptPopoverOpen(false);
      setContextMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAvatarLightboxUrl(null);
        setContextMenu(null);
        if (!confirmBusy) {
          setConfirmAction(null);
        }
      }
    };
    window.addEventListener("click", closeMenus);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("click", closeMenus);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const friendUserIds = useMemo(
    () => new Set(friends.map((f) => (f.requesterId === user.id ? f.addresseeId : f.requesterId))),
    [friends, user.id]
  );

  const defaultFriendCandidates = useMemo(() => {
    const recentByPeer = new Map<string, number>();
    for (const r of rooms) {
      if (r.roomType !== "DIRECT" || !r.peerUserId) continue;
      const ts = new Date(r.lastMessageAt || r.createdAt || 0).getTime();
      if (ts > (recentByPeer.get(r.peerUserId) ?? -1)) {
        recentByPeer.set(r.peerUserId, ts);
      }
    }
    const list: UserSearchItem[] = [];
    friendUserIds.forEach((fid) => {
      const info = userDirectory[fid] || discoverUsers.find((u) => u.id === fid);
      if (info) list.push(info);
    });
    return list.sort((a, b) => {
      const ta = recentByPeer.get(a.id) ?? 0;
      const tb = recentByPeer.get(b.id) ?? 0;
      if (tb !== ta) return tb - ta;
      return a.displayName.localeCompare(b.displayName, "vi");
    });
  }, [friendUserIds, userDirectory, discoverUsers, rooms]);

  useEffect(() => {
    if (!newMsgOpen) return;
    if (newMsgDebounceRef.current) {
      clearTimeout(newMsgDebounceRef.current);
      newMsgDebounceRef.current = null;
    }
    const trimmed = newMsgQuery.trim();
    const cleaned = trimmed.replace(/^@+/, "").trim();
    if (!cleaned) {
      setNewMsgLoading(false);
      setNewMsgCandidates([]);
      return;
    }
    setNewMsgLoading(true);
    const seq = ++newMsgSearchSeqRef.current;
    newMsgDebounceRef.current = setTimeout(() => {
      void apiClient
        .searchUsers(trimmed)
        .then((res) => {
          if (seq !== newMsgSearchSeqRef.current) return;
          mergeDirectory(res);
          setNewMsgCandidates(res);
        })
        .catch(() => {
          if (seq === newMsgSearchSeqRef.current) setNewMsgCandidates([]);
        })
        .finally(() => {
          if (seq === newMsgSearchSeqRef.current) setNewMsgLoading(false);
        });
    }, 200);
    return () => {
      if (newMsgDebounceRef.current) {
        clearTimeout(newMsgDebounceRef.current);
        newMsgDebounceRef.current = null;
      }
    };
  }, [newMsgOpen, newMsgQuery]);

  const openLeftPane = (pane: LeftPaneType) => {
    setMenuOpen(false);
    setLeftPane(pane);
    if (pane === "friends") {
      void apiClient
        .searchUsers(friendFilter.trim())
        .then((res) => {
          mergeDirectory(res);
          setDiscoverUsers(res);
        })
        .catch(() => undefined);
    }
    if (pane === "settings") {
      setSettingsSub(null);
      setSettingsTier3(null);
    }
  };

  const openFolder = async (folder: FolderStatus) => {
    setMenuOpen(false);
    setFolderType(folder);
    setLeftPane("folder");
    try {
      const list = await apiClient.listRooms(folder);
      setFolderRooms(list);
      if (folder === "REQUEST") setRequestRooms(list);
      if (folder === "ARCHIVED") setArchivedRooms(list);
      if (folder === "RESTRICTED") setRestrictedRooms(list);
    } catch {
      setFolderRooms([]);
    }
  };

  const handleSelectRoom = (r: ChatRoom, folder: FolderStatus = "INBOX") => {
    setNewMsgOpen(false);
    setSelectedRoom(r);
    setSelectedRoomFolder(folder);
    setRightCustomizeOpen(false);
    setMobileChatOpen(true);
    if (window.innerWidth < 1200) {
      setRightOpen(false);
    }
  };

  const openRoomContextMenu = (
    e: { preventDefault: () => void; stopPropagation: () => void; clientX: number; clientY: number },
    room: ChatRoom,
    folder: FolderStatus
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const menuW = 232;
    const menuH = 360;
    const x = Math.max(8, Math.min(e.clientX, window.innerWidth - menuW - 8));
    const y = Math.max(8, Math.min(e.clientY, window.innerHeight - menuH - 8));
    setContextMenu({ room, folder, x, y });
  };

  const handleCloseActiveRoom = () => {
    stopSelfTyping();
    setSelectedRoom(null);
    setMessages([]);
    setRoomMembers([]);
    setRoomMembersRoomId(null);
    setProfileMember(null);
    setRightOpen(false);
    setMobileChatOpen(false);
    setContextMenu(null);
  };

  const handleTogglePinRoom = async (room: ChatRoom) => {
    const nextPinned = !room.pinnedAt;
    setContextMenu(null);
    try {
      await apiClient.updateMemberState(room.id, undefined, undefined, nextPinned);
      const nextPinnedAt = nextPinned ? new Date().toISOString() : null;
      const updateList = (prev: ChatRoom[]) =>
        sortRoomsByRecent(prev.map((x) => (x.id === room.id ? { ...x, pinnedAt: nextPinnedAt } : x)));
      setRooms(updateList);
      setFolderRooms(updateList);
      showZoneNotice(
        "left",
        nextPinned ? `Đã ghim "${room.name || "đoạn chat"}" lên đầu.` : `Đã bỏ ghim "${room.name || "đoạn chat"}".`,
        "success"
      );
      void refreshRoomLists().catch(() => undefined);
    } catch (err) {
      showZoneNotice(
        "left",
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái ghim.",
        "warning"
      );
    }
  };

  const handleToggleMuteRoom = async (room: ChatRoom, zone: NoticeZone = "left") => {
    const nextMuted = !room.isMuted;
    setContextMenu(null);
    try {
      await apiClient.updateMemberState(room.id, undefined, nextMuted);
      const updateList = (prev: ChatRoom[]) =>
        prev.map((x) => (x.id === room.id ? { ...x, isMuted: nextMuted } : x));
      setRooms(updateList);
      setRequestRooms(updateList);
      setArchivedRooms(updateList);
      setRestrictedRooms(updateList);
      setFolderRooms(updateList);
      if (selectedRoom?.id === room.id) {
        setRoomMuted(nextMuted);
      }
      showZoneNotice(
        zone,
        nextMuted ? "Đã tắt thông báo đoạn chat này." : "Đã bật lại thông báo.",
        "info"
      );
    } catch (err) {
      showZoneNotice(
        zone,
        err instanceof Error ? err.message : "Không thể cập nhật thông báo.",
        "error"
      );
    }
  };

  const getRoomUnreadCount = (r: ChatRoom): number => Math.max(0, r.unreadCount ?? 0);

  const isRoomUnread = (r: ChatRoom): boolean =>
    getRoomUnreadCount(r) > 0 || Boolean(r.markedUnread) || unreadRoomIds.has(r.id);

  const handleToggleUnreadRoom = async (room: ChatRoom) => {
    setContextMenu(null);
    const nextUnread = !isRoomUnread(room);
    const applyLocal = (prev: ChatRoom[]) =>
      prev.some((x) => x.id === room.id)
        ? prev.map((x) =>
            x.id === room.id
              ? { ...x, markedUnread: nextUnread, unreadCount: nextUnread ? x.unreadCount ?? 0 : 0 }
              : x
          )
        : prev;
    setRooms(applyLocal);
    setRequestRooms(applyLocal);
    setArchivedRooms(applyLocal);
    setRestrictedRooms(applyLocal);
    setFolderRooms(applyLocal);
    setUnreadRoomIds((prev) => {
      const next = new Set(prev);
      if (nextUnread) next.add(room.id);
      else next.delete(room.id);
      return next;
    });
    if (nextUnread && selectedRoom?.id === room.id) {
      handleCloseActiveRoom();
    }
    try {
      await apiClient.updateMemberState(room.id, undefined, undefined, undefined, nextUnread);
      void refreshRoomLists().catch(() => undefined);
    } catch (err) {
      showZoneNotice(
        "left",
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái đọc.",
        "error"
      );
      void refreshRoomLists().catch(() => undefined);
    }
  };

  const handleMoveRoomFolder = async (
    roomId: string,
    nextFolder: FolderStatus,
    msg: string,
    zone: NoticeZone = "left"
  ) => {
    try {
      await apiClient.updateMemberState(roomId, nextFolder);
      showZoneNotice(zone, msg, "success");
      await refreshSidebar();
      if (leftPane === "folder") {
        const list = await apiClient.listRooms(folderType);
        setFolderRooms(list);
      }
      if (selectedRoom?.id === roomId && nextFolder !== selectedRoomFolder) {
        if (nextFolder === "ARCHIVED" || nextFolder === "RESTRICTED") {
          handleCloseActiveRoom();
        } else {
          setSelectedRoomFolder(nextFolder);
        }
      }
    } catch (err) {
      showZoneNotice(
        zone,
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái đoạn chat.",
        "error"
      );
    }
  };

  const handleSendText = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;

    // Nếu đang ở card Tin nhắn mới -> tạo phòng DIRECT (1 người) hoặc GROUP (>= 2 người) rồi gửi tin
    if (newMsgOpen) {
      if (selectedRecipients.length === 0) {
        showZoneNotice("center", "Vui lòng chọn ít nhất 1 người nhận trong Danh bạ!", "warning");
        return;
      }
      setSending(true);
      try {
        const isGroupNew = selectedRecipients.length > 1;
        const roomName = isGroupNew
          ? selectedRecipients.map((r) => r.displayName.split(" ").slice(-1)[0]).join(", ")
          : selectedRecipients[0].displayName;
        const created = await apiClient.createRoom(
          isGroupNew ? "GROUP" : "DIRECT",
          roomName,
          selectedRecipients.map((r) => r.id)
        );
        setNewMsgOpen(false);
        setSelectedRecipients([]);
        await refreshSidebar();
        setSelectedRoom(created);
        setSelectedRoomFolder("INBOX");

        if (stagedAttachment?.kind === "media" && stagedAttachment.mediaType) {
          await apiClient.uploadMedia(created.id, stagedAttachment.mediaType, stagedAttachment.file);
          setStagedAttachment(null);
        }
        if (text.trim()) {
          const trimmed = text.trim();
          stompService.sendText(created.id, trimmed);
          patchRoomLastMessage(created.id, {
            lastMessagePreview: trimTextPreview(trimmed),
            lastMessageAt: new Date().toISOString(),
            lastMessageSenderId: user.id,
            lastMessageSenderName: user.displayName,
            lastMessageType: "TEXT",
            lastMessageStatus: "SAFE"
          });
          setText("");
        }
        await refreshMessages(created.id);
      } catch (err) {
        showZoneNotice("center", err instanceof Error ? err.message : "Không thể tạo cuộc trò chuyện.", "error");
      } finally {
        setSending(false);
      }
      return;
    }

    if (!selectedRoom || (!text.trim() && !stagedAttachment)) return;

    setSending(true);
    try {
      if (stagedAttachment) {
        if (stagedAttachment.kind === "media" && stagedAttachment.mediaType) {
          await apiClient.uploadMedia(selectedRoom.id, stagedAttachment.mediaType, stagedAttachment.file);
          await refreshMessages(selectedRoom.id);
        } else {
          showZoneNotice(
            "center",
            `Đã chuẩn bị tệp ${stagedAttachment.name} (tính năng gửi tài liệu sẽ mở ở bản tiếp theo).`,
            "info"
          );
        }
        setStagedAttachment(null);
      }
      if (text.trim()) {
        const trimmed = text.trim();
        stopSelfTyping();
        stompService.sendText(selectedRoom.id, trimmed);
        patchRoomLastMessage(selectedRoom.id, {
          lastMessagePreview: trimTextPreview(trimmed),
          lastMessageAt: new Date().toISOString(),
          lastMessageSenderId: user.id,
          lastMessageSenderName: user.displayName,
          lastMessageType: "TEXT",
          lastMessageStatus: "SAFE"
        });
        setText("");
      }
    } catch (err) {
      showZoneNotice("center", err instanceof Error ? err.message : "Gửi tin nhắn thất bại.", "error");
    } finally {
      setSending(false);
    }
  };

  const handleMediaFilePicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setAttachMenuOpen(false);
    if (!file) return;

    const isVideo = file.type.startsWith("video/");
    if (isVideo) {
      if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
        showZoneNotice("center", "Chỉ hỗ trợ video MP4, WEBM hoặc MOV.", "warning");
        return;
      }
      if (file.size > MAX_VIDEO_BYTES) {
        showZoneNotice("center", "Video vượt quá giới hạn 50MB.", "warning");
        return;
      }
      try {
        const dur = await readVideoDuration(file);
        if (Number.isFinite(dur) && dur > MAX_VIDEO_SECONDS) {
          showZoneNotice("center", `Video dài ${Math.ceil(dur)}s, vượt quá giới hạn tối đa 60 giây.`, "warning");
          return;
        }
        setStagedAttachment({
          kind: "media",
          mediaType: "VIDEO",
          file,
          name: file.name,
          meta: `Video (${formatBytes(file.size)})`,
          extLabel: "VID"
        });
      } catch (err) {
        showZoneNotice("center", err instanceof Error ? err.message : "Không đọc được video.", "error");
      }
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showZoneNotice("center", "Chỉ hỗ trợ ảnh JPEG, PNG, WEBP hoặc video MP4/WEBM.", "warning");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showZoneNotice("center", "Ảnh vượt quá giới hạn 10MB.", "warning");
      return;
    }
    setStagedAttachment({
      kind: "media",
      mediaType: "IMAGE",
      file,
      name: file.name,
      meta: `Hình ảnh (${formatBytes(file.size)})`,
      extLabel: "IMG"
    });
  };

  const handleDocFilePicked = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setAttachMenuOpen(false);
    if (!file) return;
    const ext = file.name.split(".").pop()?.toUpperCase() || "FILE";
    setStagedAttachment({
      kind: "file",
      file,
      name: file.name,
      meta: `Tệp ${ext} (${formatBytes(file.size)})`,
      extLabel: ext.slice(0, 4)
    });
  };

  const handleToggleShield = async () => {
    if (user.accountType === "MINOR") {
      showZoneNotice("left", "Chế độ bảo vệ luôn bật cố định cho tài khoản trẻ em.", "warning");
      return;
    }
    try {
      const next = user.personalShield === "OFF" ? "ON" : "OFF";
      const updated = await apiClient.updateShield(next);
      apiStorage.setUser(updated);
      onUserUpdated(updated);
      showZoneNotice(
        "left",
        next === "ON" ? "Đã bật lọc nội dung nhạy cảm." : "Đã tắt làm mờ ảnh nhạy cảm.",
        next === "ON" ? "success" : "warning"
      );
    } catch (err) {
      showZoneNotice("left", err instanceof Error ? err.message : "Không thể cập nhật cài đặt.", "error");
    }
  };

  const handleAcceptFriend = async (req: FriendshipItem) => {
    try {
      await apiClient.acceptFriendRequest(req.id);
      const peer = userDirectory[req.requesterId];
      showZoneNotice(
        "left",
        peer ? `Bạn và ${peer.displayName} đã trở thành bạn bè!` : "Đã chấp nhận lời mời kết bạn.",
        "success"
      );
      await refreshSidebar();
      const updatedInbox = await apiClient.listRooms("INBOX").catch(() => [] as ChatRoom[]);
      setRooms(updatedInbox);
      const directRoom = updatedInbox.find(
        (r) =>
          r.roomType === "DIRECT" &&
          ((r.peerUserId && r.peerUserId === req.requesterId) ||
            (peer && r.name?.toLowerCase().includes(peer.displayName.toLowerCase())))
      );
      if (directRoom) {
        setLeftPane("chats");
        handleSelectRoom(directRoom, "INBOX");
      }
    } catch (err) {
      showZoneNotice("left", err instanceof Error ? err.message : "Không thể xác nhận lời mời.", "error");
    }
  };

  const handleRejectFriend = async (id: string, isCancel = false) => {
    try {
      await apiClient.rejectFriendRequest(id);
      showZoneNotice("left", isCancel ? "Đã hủy lời mời đã gửi." : "Đã xóa lời mời kết bạn.", "info");
      await refreshSidebar();
    } catch (err) {
      showZoneNotice("left", err instanceof Error ? err.message : "Thao tác thất bại.", "error");
    }
  };

  const handleSendFriendRequest = async (uid: string, zone: NoticeZone = "left") => {
    try {
      await apiClient.sendFriendRequest(uid);
      setSentRequestIds((prev) => new Set(prev).add(uid));
      showZoneNotice(zone, "Đã gửi lời mời kết bạn.", "success");
      await refreshSidebar();
    } catch (err) {
      showZoneNotice(zone, err instanceof Error ? err.message : "Không thể gửi lời mời.", "error");
    }
  };

  const handleOpenChatWithPeer = async (peerId: string, peerInfo?: UserSearchItem) => {
    try {
      const targetName = peerInfo?.displayName;
      const existing = rooms.find(
        (r) =>
          r.roomType === "DIRECT" &&
          ((r.peerUserId && r.peerUserId === peerId) || (targetName && r.name?.toLowerCase() === targetName.toLowerCase()))
      );
      if (existing) {
        setLeftPane("chats");
        handleSelectRoom(existing, "INBOX");
        return;
      }
      const created = await apiClient.createRoom("DIRECT", targetName || "Cuộc trò chuyện", [peerId]);
      await refreshSidebar();
      setLeftPane("chats");
      handleSelectRoom(created, "INBOX");
    } catch (err) {
      showZoneNotice("left", err instanceof Error ? err.message : "Không thể mở cuộc trò chuyện.", "error");
    }
  };

  const openNewMessage = () => {
    setMenuOpen(false);
    setLeftPane("chats");
    setNewMsgOpen(true);
    setNewMsgQuery("");
    setNewMsgCandidates([]);
    setSelectedRecipients([]);
    setMobileChatOpen(true);
    if (window.innerWidth < 1200) setRightOpen(false);
    void apiClient
      .searchUsers("")
      .then((res) => {
        mergeDirectory(res);
        setDiscoverUsers(res);
      })
      .catch(() => undefined);
  };

  const toggleRecipient = (target: UserSearchItem) => {
    setSelectedRecipients((prev) => {
      const exists = prev.some((r) => r.id === target.id);
      if (exists) return prev.filter((r) => r.id !== target.id);
      const isStranger = !friendUserIds.has(target.id);
      if (isStranger && target.allowStrangerMessages === false) {
        return prev;
      }
      const hasStrangerSelected = prev.some((r) => !friendUserIds.has(r.id));
      if ((isStranger && prev.length >= 1) || (!isStranger && hasStrangerSelected)) {
        return prev;
      }
      return [...prev, target];
    });
    setNewMsgQuery("");
  };

  const syncUpdatedRoom = (updated: ChatRoom) => {
    setSelectedRoom((cur) => (cur && cur.id === updated.id ? updated : cur));
    setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleApplyRoomTheme = async (preset: (typeof THEME_PRESETS)[number], zone: NoticeZone = "left") => {
    setRoomTheme(preset.color);
    if (selectedRoom) {
      try {
        const updated = await apiClient.updateRoom(selectedRoom.id, { themeColor: preset.color });
        syncUpdatedRoom(updated);
      } catch {
        // Non-blocking fallback: UI theme already updated locally
      }
    }
    showZoneNotice(zone, `Đã đổi chủ đề sang ${preset.label}`, "success");
  };

  const handleSaveRoomName = async () => {
    if (!selectedRoom || savingRoomName) return;
    const clean = renameRoomInput.trim();
    if (clean.length < 2 || clean.length > 80) {
      showZoneNotice("right", "Tên nhóm phải từ 2 đến 80 ký tự.", "error");
      return;
    }
    if (clean.includes("<") || clean.includes(">")) {
      showZoneNotice("right", "Tên nhóm không được chứa ký tự '<' hoặc '>'.", "error");
      return;
    }
    setSavingRoomName(true);
    try {
      const updated = await apiClient.updateRoom(selectedRoom.id, { name: clean });
      syncUpdatedRoom(updated);
      setRenameRoomOpen(false);
      showZoneNotice("right", "Đã đổi tên nhóm thành công.", "success");
    } catch (err) {
      showZoneNotice("right", err instanceof Error ? err.message : "Không thể đổi tên nhóm.", "error");
    } finally {
      setSavingRoomName(false);
    }
  };

  const handleRoomAvatarSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selectedRoom) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showZoneNotice("right", "Chỉ hỗ trợ ảnh nhóm định dạng JPG, PNG hoặc WebP.", "warning");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showZoneNotice("right", "Ảnh nhóm không được vượt quá 5 MB.", "warning");
      return;
    }
    setUploadingRoomAvatar(true);
    showZoneNotice("right", "Đang kiểm duyệt ảnh nhóm bằng AI...", "info", 8000);
    try {
      const updated = await apiClient.uploadRoomAvatar(selectedRoom.id, file);
      setFailedAvatarKeys({});
      syncUpdatedRoom(updated);
      showZoneNotice("right", "Đã cập nhật ảnh nhóm thành công.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể cập nhật ảnh nhóm.";
      const isPolicyReject = err instanceof ApiError && err.code === "MEDIA_POLICY_REJECTED";
      showZoneNotice("right", msg, isPolicyReject ? "warning" : "error");
    } finally {
      setUploadingRoomAvatar(false);
    }
  };

  const handleDeleteRoomAvatar = async () => {
    if (!selectedRoom?.avatarObjectKey || uploadingRoomAvatar) return;
    setUploadingRoomAvatar(true);
    try {
      const updated = await apiClient.deleteRoomAvatar(selectedRoom.id);
      syncUpdatedRoom(updated);
      showZoneNotice("right", "Đã xóa ảnh nhóm, quay về avatar ghép động.", "info");
    } catch (err) {
      showZoneNotice("right", err instanceof Error ? err.message : "Không thể xóa ảnh nhóm.", "error");
    } finally {
      setUploadingRoomAvatar(false);
    }
  };

  const handleSaveNickname = async (targetUserId: string) => {
    if (!selectedRoom || savingNicknameId) return;
    const raw = (nicknameDrafts[targetUserId] ?? "").trim();
    if (raw.length > 40) {
      showZoneNotice("right", "Biệt danh tối đa 40 ký tự.", "error");
      return;
    }
    if (raw.includes("<") || raw.includes(">")) {
      showZoneNotice("right", "Biệt danh không được chứa ký tự '<' hoặc '>'.", "error");
      return;
    }
    setSavingNicknameId(targetUserId);
    try {
      const updated = await apiClient.updateMemberNickname(selectedRoom.id, targetUserId, raw);
      setRoomMembers(updated);
      showZoneNotice("right", raw ? "Đã cập nhật biệt danh." : "Đã xóa biệt danh.", "success");
    } catch (err) {
      showZoneNotice("right", err instanceof Error ? err.message : "Không thể cập nhật biệt danh.", "error");
    } finally {
      setSavingNicknameId(null);
    }
  };

  const handleAvatarFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setProfileNotice({ text: "Chỉ hỗ trợ ảnh đại diện định dạng JPG, PNG hoặc WebP.", tone: "warning" });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileNotice({ text: "Ảnh đại diện không được vượt quá 5 MB.", tone: "warning" });
      return;
    }
    setUploadingAvatar(true);
    setProfileNotice({ text: "Đang kiểm duyệt ảnh đại diện bằng AI...", tone: "info" });
    try {
      const updated = await apiClient.uploadAvatar(file);
      apiStorage.setUser(updated);
      onUserUpdated(updated);
      setFailedAvatarKeys({});
      setUserDirectory((prev) => ({
        ...prev,
        [updated.id]: {
          ...(prev[updated.id] || {
            id: updated.id,
            username: updated.username,
            displayName: updated.displayName,
            accountType: updated.accountType
          }),
          avatarObjectKey: updated.avatarObjectKey
        }
      }));
      setProfileNotice({ text: "Đã cập nhật ảnh đại diện thành công.", tone: "success" });
      void refreshSidebar().catch(() => undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể cập nhật ảnh đại diện.";
      const isPolicyReject = err instanceof ApiError && err.code === "MEDIA_POLICY_REJECTED";
      setProfileNotice({ text: msg, tone: isPolicyReject ? "warning" : "error" });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleDeleteAvatar = async () => {
    if (!user.avatarObjectKey || uploadingAvatar) return;
    setUploadingAvatar(true);
    try {
      const updated = await apiClient.deleteAvatar();
      apiStorage.setUser(updated);
      onUserUpdated(updated);
      setProfileNotice({ text: "Đã xóa ảnh đại diện, quay về chữ cái mặc định.", tone: "info" });
      void refreshSidebar().catch(() => undefined);
    } catch (err) {
      setProfileNotice({
        text: err instanceof Error ? err.message : "Không thể xóa ảnh đại diện.",
        tone: "error"
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async () => {
    const clean = displayNameInput.trim();
    if (clean.length < 2 || clean.length > 50) {
      setProfileNotice({ text: "Tên hiển thị phải từ 2 đến 50 ký tự.", tone: "error" });
      return;
    }
    if (clean.includes("<") || clean.includes(">")) {
      setProfileNotice({ text: "Tên hiển thị không được chứa ký tự '<' hoặc '>'.", tone: "error" });
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await apiClient.updateProfile(clean);
      apiStorage.setUser(updated);
      onUserUpdated(updated);
      setDisplayNameInput(updated.displayName);
      setProfileNotice({ text: "Đã cập nhật tên hiển thị.", tone: "success" });
    } catch (err) {
      setProfileNotice({
        text: err instanceof Error ? err.message : "Không thể cập nhật tên hiển thị.",
        tone: "error"
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitPassword = async () => {
    if (!pwdCurrent || !pwdNew || !pwdConfirm) {
      setPasswordNotice({ text: "Vui lòng nhập đầy đủ các trường mật khẩu.", tone: "error" });
      return;
    }
    if (!evaluatePasswordPolicy(pwdNew).isValid) {
      setPasswordNotice({ text: PASSWORD_POLICY_ERROR, tone: "error" });
      return;
    }
    if (pwdNew !== pwdConfirm) {
      setPasswordNotice({ text: "Xác nhận mật khẩu chưa khớp.", tone: "error" });
      return;
    }
    if (pwdNew === pwdCurrent) {
      setPasswordNotice({ text: "Mật khẩu mới phải khác mật khẩu hiện tại.", tone: "error" });
      return;
    }
    setSavingPassword(true);
    try {
      await apiClient.changePassword(pwdCurrent, pwdNew);
      setPwdCurrent("");
      setPwdNew("");
      setPwdConfirm("");
      setPasswordNotice(null);
      setSettingsTier3(null);
      setProfileNotice({ text: "Đã cập nhật mật khẩu thành công.", tone: "success" });
    } catch (err) {
      setPasswordNotice({
        text: err instanceof Error ? err.message : "Không thể đổi mật khẩu.",
        tone: "error"
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogoutClick = () => {
    stompService.disconnect();
    void apiClient.logout().finally(() => {
      onLogout();
    });
  };

  const isMinor = user.accountType === "MINOR";
  const isAdminRole = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const isNarrow = windowWidth < 1200;

  const totalUnreadRooms = useMemo(
    () => rooms.filter((r) => isRoomUnread(r)).length,
    [rooms, unreadRoomIds]
  );

  useEffect(() => {
    const q = roomSearch.trim();
    if (!q) {
      setSearchedRooms([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void apiClient
        .searchRooms(q)
        .then((res) => {
          if (!cancelled) setSearchedRooms(res);
        })
        .catch(() => {
          if (!cancelled) setSearchedRooms([]);
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [roomSearch]);

  const hiddenSearchIds = useMemo(() => {
    const existingIds = new Set(rooms.map((r) => r.id));
    return new Set(searchedRooms.filter((sr) => !existingIds.has(sr.id)).map((sr) => sr.id));
  }, [searchedRooms, rooms]);

  const handleOpenSidebarRoom = async (r: ChatRoom) => {
    if (hiddenSearchIds.has(r.id)) {
      try {
        const reopened = await apiClient.reopenRoom(r.id);
        setRooms((prev) => [reopened, ...prev.filter((item) => item.id !== reopened.id)]);
        setRoomSearch("");
        setSearchedRooms([]);
        handleSelectRoom(reopened, "INBOX");
        return;
      } catch {
        // Fallback: still open room view if reopen fails transiently
      }
    }
    handleSelectRoom(r, "INBOX");
  };

  const visibleRooms = useMemo(() => {
    const q = roomSearch.trim();
    const localFiltered = rooms.filter((r) => {
      if (chatTab === "group" && r.roomType !== "GROUP") return false;
      if (chatTab === "unread" && !isRoomUnread(r)) return false;
      if (!q) return true;
      return findDiacriticInsensitiveRanges(r.name || "Cuộc trò chuyện", q).length > 0;
    });
    if (!q || chatTab === "unread") {
      return localFiltered;
    }
    const existingIds = new Set(rooms.map((r) => r.id));
    const extras = searchedRooms.filter((sr) => {
      if (existingIds.has(sr.id)) return false;
      if (chatTab === "group" && sr.roomType !== "GROUP") return false;
      return true;
    });
    return extras.length > 0 ? [...localFiltered, ...extras] : localFiltered;
  }, [rooms, searchedRooms, roomSearch, chatTab, unreadRoomIds]);

  const matchedMessageIds = useMemo(() => {
    if (!inChatSearchOpen || !inChatSearchQuery.trim()) return [] as string[];
    return messages
      .filter((m) => findDiacriticInsensitiveRanges(m.textContent || "", inChatSearchQuery).length > 0)
      .map((m) => m.id);
  }, [messages, inChatSearchOpen, inChatSearchQuery]);

  const activeMatchedMessageId =
    matchedMessageIds.length > 0
      ? matchedMessageIds[Math.min(activeSearchMatchIdx, matchedMessageIds.length - 1)]
      : null;

  useEffect(() => {
    if (matchedMessageIds.length > 0) {
      setActiveSearchMatchIdx(matchedMessageIds.length - 1);
    } else {
      setActiveSearchMatchIdx(0);
    }
  }, [inChatSearchQuery, selectedRoom?.id, matchedMessageIds.length]);

  useEffect(() => {
    if (!inChatSearchOpen || !inChatSearchQuery.trim() || !activeMatchedMessageId) return;
    const node = messageNodeRefs.current[activeMatchedMessageId];
    node?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [inChatSearchOpen, inChatSearchQuery, activeMatchedMessageId]);

  const stepSearchMatch = (delta: number) => {
    const len = matchedMessageIds.length;
    if (len === 0) return;
    setActiveSearchMatchIdx((prev) => (prev + delta + len) % len);
  };

  useEffect(() => {
    if (!profileMember) {
      setMutualGroups([]);
      setLoadingMutualGroups(false);
      return;
    }
    let cancelled = false;
    setLoadingMutualGroups(true);
    apiClient
      .listMutualGroups(profileMember.id)
      .then((list) => {
        if (!cancelled) setMutualGroups(list);
      })
      .catch(() => {
        if (!cancelled) setMutualGroups([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMutualGroups(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileMember?.id]);

  const openDirectPeerProfile = () => {
    if (!selectedRoom || selectedRoom.roomType === "GROUP") return;
    const pid = peerUserForDirect?.id || selectedRoom.peerUserId;
    if (!pid) return;
    const dirInfo = userDirectory[pid];
    const memberInfo = roomMembers.find((mb) => mb.userId === pid);
    setRightUserMenuOpen(false);
    setRightOpen(true);
    setProfileMember({
      id: pid,
      displayName: memberInfo?.displayName || peerUserForDirect?.displayName || dirInfo?.displayName || roomDisplayName,
      username: memberInfo?.username || peerUserForDirect?.username || dirInfo?.username || "user",
      avatarObjectKey:
        memberInfo?.avatarObjectKey ||
        selectedRoom.avatarObjectKey ||
        peerUserForDirect?.avatarObjectKey ||
        dirInfo?.avatarObjectKey ||
        null,
      isOwner: false
    });
  };

  const openMediaLightbox = (targetMsg: ChatMessageView, sourceList: ChatMessageView[]) => {
    const status = String(targetMsg.moderationStatus || "");
    const targetIsSafe = status === "SAFE" || status === "OVERRIDDEN_SAFE";
    if (
      !targetMsg.mediaUrl ||
      status === "BLOCKED" ||
      status === "OVERRIDDEN_BLOCKED" ||
      status === "PENDING" ||
      (isMinor && !targetIsSafe)
    ) {
      return;
    }

    const viewableMessages = sourceList.filter((m) => {
      if (m.messageType !== "IMAGE" && m.messageType !== "VIDEO") return false;
      if (!m.mediaUrl) return false;
      const st = String(m.moderationStatus || "");
      const isSafe = st === "SAFE" || st === "OVERRIDDEN_SAFE";
      return isSafe || m.id === targetMsg.id;
    });

    const items: LightboxMediaItem[] = viewableMessages.map((m) => {
      const member = roomMembers.find((rm) => rm.userId === m.senderId);
      const senderName =
        m.senderId === user.id
          ? "Bạn"
          : nicknameByUserId[m.senderId] ||
            member?.displayName ||
            userDirectory[m.senderId]?.displayName ||
            "Thành viên";
      return {
        id: m.id,
        kind: m.messageType === "VIDEO" ? "VIDEO" : "IMAGE",
        url: m.mediaUrl as string,
        senderName,
        timestampLabel: formatTimeShort(m.createdAt)
      };
    });

    const targetIndex = Math.max(
      0,
      viewableMessages.findIndex((m) => m.id === targetMsg.id)
    );
    if (items.length === 0) return;
    setMediaLightbox({ items, index: targetIndex });
  };

  const handleDownloadLightboxMedia = async (item: LightboxMediaItem) => {
    if (!selectedRoom) return;
    try {
      const { downloadUrl, fileName } = await apiClient.getMessageDownloadUrl(
        selectedRoom.id,
        item.id
      );
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      showZoneNotice(
        "center",
        err instanceof Error ? err.message : "Không thể tải xuống phương tiện.",
        "error"
      );
    }
  };

  const safeMediaItems = messages.filter(
    (m) =>
      (m.messageType === "IMAGE" || m.messageType === "VIDEO") &&
      (m.moderationStatus === "SAFE" || m.moderationStatus === "OVERRIDDEN_SAFE") &&
      Boolean(m.mediaUrl) &&
      (mediaKindFilter === "all" ||
        (mediaKindFilter === "image" && m.messageType === "IMAGE") ||
        (mediaKindFilter === "video" && m.messageType === "VIDEO"))
  );

  const groupedMediaByMonth = useMemo(() => {
    const map = new Map<string, ChatMessageView[]>();
    safeMediaItems.forEach((m) => {
      const lbl = formatMonthLabel(m.createdAt);
      const list = map.get(lbl) ?? [];
      list.push(m);
      map.set(lbl, list);
    });
    return Array.from(map.entries());
  }, [safeMediaItems]);

  const sharedLinksByMonth = useMemo(() => {
    const map = new Map<string, string[]>();
    messages.forEach((m) => {
      if (!m.extractedLinks?.length) return;
      const lbl = formatMonthLabel(m.createdAt);
      const list = map.get(lbl) ?? [];
      list.push(...m.extractedLinks);
      map.set(lbl, list);
    });
    return Array.from(map.entries());
  }, [messages]);

  const nicknameByUserId = useMemo(() => {
    const map: Record<string, string> = {};
    roomMembers.forEach((m) => {
      if (m.nickname && m.nickname.trim()) map[m.userId] = m.nickname.trim();
    });
    return map;
  }, [roomMembers]);

  const useLiveRoomMembers = Boolean(
    selectedRoom &&
      selectedRoom.roomType === "GROUP" &&
      roomMembersRoomId === selectedRoom.id &&
      roomMembers.length > 0
  );

  // Real group members from backend (fallback to room memberPreviews while loading so count/list never flickers)
  const roomMembersList = useMemo(() => {
    if (selectedRoom?.roomType === "GROUP" && useLiveRoomMembers) {
      return roomMembers.map((m) => ({
        id: m.userId,
        displayName: m.userId === user.id ? `${m.displayName} (Bạn)` : m.displayName,
        username: m.username,
        nickname: m.nickname,
        avatarObjectKey: m.avatarObjectKey,
        isOwner: m.memberRole === "OWNER"
      }));
    }
    if (selectedRoom?.roomType === "GROUP" && selectedRoom.memberPreviews && selectedRoom.memberPreviews.length > 0) {
      return selectedRoom.memberPreviews.map((m) => {
        const isSelf = m.userId === user.id;
        const info = userDirectory[m.userId];
        return {
          id: m.userId,
          displayName: isSelf ? `${m.displayName} (Bạn)` : m.displayName,
          username: isSelf ? user.username : info?.username || "member",
          nickname: nicknameByUserId[m.userId] || null,
          avatarObjectKey: m.avatarObjectKey ?? (isSelf ? user.avatarObjectKey : info?.avatarObjectKey),
          isOwner: selectedRoom.createdBy === m.userId
        };
      });
    }
    const ids = new Set<string>([user.id]);
    messages.forEach((m) => {
      if (m.senderId) ids.add(m.senderId);
    });
    return Array.from(ids).map((id) => {
      if (id === user.id) {
        return {
          id,
          displayName: `${user.displayName} (Bạn)`,
          username: user.username,
          nickname: nicknameByUserId[id] || null,
          avatarObjectKey: user.avatarObjectKey,
          isOwner: selectedRoom?.createdBy === id
        };
      }
      const info = userDirectory[id];
      return {
        id,
        displayName: info?.displayName || "Thành viên",
        username: info?.username || "member",
        nickname: nicknameByUserId[id] || null,
        avatarObjectKey: info?.avatarObjectKey,
        isOwner: selectedRoom?.createdBy === id
      };
    });
  }, [messages, nicknameByUserId, roomMembers, selectedRoom?.createdBy, selectedRoom?.memberPreviews, selectedRoom?.roomType, useLiveRoomMembers, user.avatarObjectKey, user.displayName, user.id, user.username, userDirectory]);

  const groupMemberSummary = useMemo<string | null>(() => {
    if (!selectedRoom || selectedRoom.roomType !== "GROUP") return null;
    const total = useLiveRoomMembers
      ? roomMembers.length
      : (selectedRoom.memberCount ?? selectedRoom.memberPreviews?.length ?? 0);
    if (total <= 0) return null;
    const onlinePeers = useLiveRoomMembers
      ? roomMembers.filter((m) => m.userId !== user.id && isUserOnline(m.userId)).length
      : (selectedRoom.memberPreviews?.filter((m) => m.userId !== user.id && isUserOnline(m.userId)).length ?? 0);
    return onlinePeers > 0 ? `${total} thành viên · ${onlinePeers + 1} đang hoạt động` : `${total} thành viên`;
  }, [isUserOnline, roomMembers, selectedRoom, useLiveRoomMembers, user.id]);

  const addableFriends = useMemo(() => {
    const normalizeVn = (s: string) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[đĐ]/g, "d")
        .toLowerCase()
        .trim();
    const memberIds = new Set(roomMembersList.map((m) => m.id));
    const kw = normalizeVn(addMemberFilter.replace(/^@+/, ""));
    return defaultFriendCandidates.filter((u) => {
      if (memberIds.has(u.id)) return false;
      if (!kw) return true;
      return normalizeVn(u.displayName).includes(kw) || normalizeVn(u.username).includes(kw);
    });
  }, [addMemberFilter, defaultFriendCandidates, roomMembersList]);

  const handleConfirmAddMembers = async () => {
    if (!selectedRoom || selectedNewMembers.length === 0 || addingMembers) return;
    setAddingMembers(true);
    const countToAdd = selectedNewMembers.length;
    try {
      const updated = await apiClient.addRoomMembers(selectedRoom.id, selectedNewMembers);
      setRoomMembers(updated);
      void refreshRoomLists().catch(() => undefined);
      setRightAddMemberOpen(false);
      setSelectedNewMembers([]);
      setAddMemberFilter("");
      showZoneNotice("right", `Đã thêm ${countToAdd} thành viên vào nhóm.`, "success");
    } catch (err) {
      showZoneNotice(
        "right",
        err instanceof Error ? err.message : "Không thể thêm thành viên vào nhóm.",
        "error"
      );
    } finally {
      setAddingMembers(false);
    }
  };

  const roomDisplayName = selectedRoom?.name || "Cuộc trò chuyện";
  const isGroupRoom = selectedRoom?.roomType === "GROUP";
  const isCurrentUserGroupOwner = Boolean(
    isGroupRoom && roomMembersList.some((m) => m.id === user.id && m.isOwner)
  );
  const mediaDisabled = user.trustScore < 20;

  useEffect(() => {
    if (!openMemberMenuId && !rightUserMenuOpen) return;
    const onDocClick = () => {
      setOpenMemberMenuId(null);
      setRightUserMenuOpen(false);
    };
    window.addEventListener("click", onDocClick);
    return () => window.removeEventListener("click", onDocClick);
  }, [openMemberMenuId, rightUserMenuOpen]);

  const handleExecuteConfirmAction = async () => {
    if (!confirmAction || confirmBusy) return;
    setConfirmBusy(true);
    try {
      if (confirmAction.kind === "kick" && selectedRoom && confirmAction.targetId) {
        const updated = await apiClient.removeRoomMember(selectedRoom.id, confirmAction.targetId);
        setRoomMembers(updated);
        void refreshRoomLists().catch(() => undefined);
        if (profileMember?.id === confirmAction.targetId) setProfileMember(null);
        showZoneNotice("right", `Đã mời ${confirmAction.targetName} ra khỏi nhóm.`, "success");
      } else if (confirmAction.kind === "transfer" && selectedRoom && confirmAction.targetId) {
        const updated = await apiClient.transferRoomOwner(selectedRoom.id, confirmAction.targetId);
        setRoomMembers(updated);
        void refreshRoomLists().catch(() => undefined);
        if (profileMember?.id === confirmAction.targetId) {
          setProfileMember({ ...profileMember, isOwner: true });
        }
        showZoneNotice("right", `Đã chuyển quyền Trưởng phòng cho ${confirmAction.targetName}.`, "success");
      } else if (confirmAction.kind === "leave" && (confirmAction.roomId || selectedRoom)) {
        const leavingId = confirmAction.roomId || selectedRoom!.id;
        const leavingName = confirmAction.targetName || roomDisplayName;
        await apiClient.leaveGroupRoom(leavingId);
        const removeFromList = (prev: ChatRoom[]) => prev.filter((r) => r.id !== leavingId);
        setRooms(removeFromList);
        setArchivedRooms(removeFromList);
        setFolderRooms(removeFromList);
        if (selectedRoom?.id === leavingId) {
          handleCloseActiveRoom();
        }
        void refreshSidebar().catch(() => undefined);
        showZoneNotice("left", `Bạn đã rời khỏi nhóm ${leavingName}.`, "info");
      } else if (confirmAction.kind === "delete_chat" && (confirmAction.roomId || selectedRoom)) {
        const delId = confirmAction.roomId || selectedRoom!.id;
        await apiClient.clearRoomHistory(delId);
        const removeFromList = (prev: ChatRoom[]) => prev.filter((r) => r.id !== delId);
        setRooms(removeFromList);
        setRequestRooms(removeFromList);
        setArchivedRooms(removeFromList);
        setRestrictedRooms(removeFromList);
        setFolderRooms(removeFromList);
        setUnreadRoomIds((prev) => {
          if (!prev.has(delId)) return prev;
          const next = new Set(prev);
          next.delete(delId);
          return next;
        });
        if (selectedRoom?.id === delId) {
          handleCloseActiveRoom();
        }
        showZoneNotice("left", `Đã xóa đoạn chat "${confirmAction.targetName}" ở phía bạn.`, "info");
      } else if (confirmAction.kind === "unfriend" && confirmAction.targetId) {
        await apiClient.unfriend(confirmAction.targetId);
        showZoneNotice("right", `Đã hủy kết bạn với ${confirmAction.targetName}.`, "info");
        await refreshSidebar();
      } else if (confirmAction.kind === "block" && confirmAction.targetId) {
        const targetObj =
          userDirectory[confirmAction.targetId] ||
          (peerUserForDirect && peerUserForDirect.id === confirmAction.targetId ? peerUserForDirect : null);
        if (targetObj) {
          setBlockedUsers((prev) => (prev.some((x) => x.id === targetObj.id) ? prev : [...prev, targetObj]));
        }
        showZoneNotice("right", `Đã chặn ${confirmAction.targetName}.`, "warning");
      }
      setConfirmAction(null);
    } catch (err) {
      showZoneNotice(
        confirmAction.kind === "leave" ? "center" : "right",
        err instanceof Error ? err.message : "Thao tác thất bại, vui lòng thử lại.",
        "error"
      );
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };
  const isRequestRoom = selectedRoomFolder === "REQUEST";
  const isDirectStrangerRoom = Boolean(
    !isGroupRoom && selectedRoom?.peerUserId && !friendUserIds.has(selectedRoom.peerUserId)
  );
  const totalMenuAlerts = incomingReqs.length + requestRooms.length;

  const peerUserForDirect = useMemo(() => {
    if (!selectedRoom || selectedRoom.roomType === "GROUP") return null;
    if (selectedRoom.peerUserId && userDirectory[selectedRoom.peerUserId]) {
      return userDirectory[selectedRoom.peerUserId];
    }
    return (
      Object.values(userDirectory).find(
        (u) => u.displayName.toLowerCase() === (selectedRoom.name || "").toLowerCase()
      ) ?? null
    );
  }, [selectedRoom, userDirectory]);

  const friendKeyword = friendFilter.trim().toLowerCase();
  const filteredIncomingReqs = incomingReqs.filter((req) => {
    if (!friendKeyword) return true;
    const u = userDirectory[req.requesterId];
    return !u || `${u.displayName} @${u.username}`.toLowerCase().includes(friendKeyword);
  });
  const filteredFriends = friends.filter((f) => {
    if (!friendKeyword) return true;
    const peerId = f.requesterId === user.id ? f.addresseeId : f.requesterId;
    const u = userDirectory[peerId];
    return !u || `${u.displayName} @${u.username}`.toLowerCase().includes(friendKeyword);
  });

  const renderGroupAvatar = (size: number, fontSize: number, withDot = false, roomObj: ChatRoom | null = selectedRoom) => {
    const customUrl = getRoomAvatarUrl(roomObj?.id, roomObj?.avatarObjectKey);
    if (customUrl && !failedAvatarKeys[customUrl]) {
      return (
        <div
          className={`aegis-avatar ${avatarToneClass(roomObj?.id || "group")}`}
          style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}
        >
          <img
            src={customUrl}
            alt={roomObj?.name || "Ảnh nhóm"}
            className="av-img"
            onError={() => setFailedAvatarKeys((prev) => (prev[customUrl] ? prev : { ...prev, [customUrl]: true }))}
          />
          {withDot && <span className="online-dot" />}
        </div>
      );
    }

    const useLiveSelectedMembers = Boolean(
      selectedRoom &&
        roomObj?.id === selectedRoom.id &&
        roomMembersRoomId === roomObj.id &&
        roomMembers.length > 0
    );
    const sourceMembers = useLiveSelectedMembers
      ? roomMembersList.map((m) => ({
          id: m.id,
          displayName: m.displayName.replace(/\s*\(Bạn\)\s*$/, ""),
          avatarObjectKey: m.avatarObjectKey || (m.id === user.id ? user.avatarObjectKey : userDirectory[m.id]?.avatarObjectKey)
        }))
      : roomObj?.memberPreviews && roomObj.memberPreviews.length > 0
        ? roomObj.memberPreviews.map((m) => ({
            id: m.userId,
            displayName: m.displayName,
            avatarObjectKey: m.avatarObjectKey || (m.userId === user.id ? user.avatarObjectKey : userDirectory[m.userId]?.avatarObjectKey)
          }))
        : [
            {
              id: user.id,
              displayName: user.displayName,
              avatarObjectKey: user.avatarObjectKey
            }
          ];

    const total = useLiveSelectedMembers
      ? sourceMembers.length
      : Math.max(sourceMembers.length, roomObj?.memberCount ?? sourceMembers.length);
    const hasOverflow = total >= 5;
    const shownMembers = sourceMembers.slice(0, hasOverflow ? 3 : Math.min(4, total));
    const layoutClass =
      total <= 1 ? "ga-count-1" : total === 2 ? "ga-count-2" : total === 3 ? "ga-count-3" : "ga-count-4";
    const resolvedFont =
      total <= 1
        ? Math.round(size * 0.34)
        : total === 2
          ? Math.round(size * 0.25)
          : total === 3
            ? Math.round(size * 0.22)
            : fontSize;

    return (
      <div className={`group-avatar ${layoutClass}`} style={{ width: size, height: size, fontSize: resolvedFont }}>
        {shownMembers.map((m) => (
          <span key={m.id} className={`ga-cell ${avatarToneClass(m.id)}`}>
            {renderAvatarContent(m.id, m.displayName, m.avatarObjectKey)}
          </span>
        ))}
        {hasOverflow && (
          <span className="ga-cell ga-count">{`+${total - 3}`}</span>
        )}
        {withDot && <span className="online-dot" />}
      </div>
    );
  };

  return (
    <div className={`app-stage ${mobileChatOpen ? "mobile-chat-open" : ""}`}>
      {/* ==================== ĐẢO TRÁI (332px + Push/Pop Drawers) ==================== */}
      <aside className="left-island">
        {/* PANE 1: Danh sách đoạn chat */}
        <div className={`left-pane base ${leftPane !== "chats" ? "covered" : ""}`}>
          <div className="pane-top">
            <button
              type="button"
              data-tour="menu-btn"
              className="icon-circle"
              title="Menu AegisChat"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
            >
              <Menu className="h-[18px] w-[18px]" />
              {totalMenuAlerts > 0 && <span className="tg-dot" />}
            </button>
            <div className="search-pill" data-tour="chat-search">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <input
                type="text"
                placeholder="Tìm kiếm"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="tg-tabs" data-tour="chat-tabs">
            <button
              type="button"
              className={`tg-tab ${chatTab === "all" ? "active" : ""}`}
              onClick={() => setChatTab("all")}
            >
              Tất cả
            </button>
            <button
              type="button"
              className={`tg-tab ${chatTab === "unread" ? "active" : ""}`}
              onClick={() => setChatTab("unread")}
            >
              Chưa đọc
              {totalUnreadRooms > 0 && (
                <span className="tab-badge">{totalUnreadRooms > 99 ? "99+" : totalUnreadRooms}</span>
              )}
            </button>
            <button
              type="button"
              className={`tg-tab ${chatTab === "group" ? "active" : ""}`}
              onClick={() => setChatTab("group")}
            >
              Nhóm
            </button>
          </div>

          <div className="pane-scroll" onScroll={() => setContextMenu(null)}>
            {newMsgOpen && (
              <div className="chat-item active" onClick={openNewMessage}>
                <div className="aegis-avatar av-slate" style={{ width: 44, height: 44 }}>
                  <UserIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <strong className="block truncate text-[13.5px]">
                    {selectedRecipients.length === 0
                      ? "Tin nhắn mới"
                      : selectedRecipients.length === 1
                        ? `Tin nhắn mới tới ${selectedRecipients[0].displayName}`
                        : `Nhóm mới (${selectedRecipients.length} người)`}
                  </strong>
                </div>
                <button
                  type="button"
                  className="icon-circle"
                  style={{ width: 26, height: 26, color: "#FFFFFF" }}
                  title="Hủy"
                  onClick={(e) => {
                    e.stopPropagation();
                    setNewMsgOpen(false);
                    setSelectedRecipients([]);
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {visibleRooms.length === 0 ? (
              <div className="sidebar-empty-box">
                <div className="sidebar-empty-icon">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <div className="font-semibold text-[13.5px]">
                  {chatTab === "unread"
                    ? "Không có tin nhắn chưa đọc"
                    : roomSearch.trim()
                      ? "Không tìm thấy đoạn chat"
                      : chatTab === "group"
                        ? "Chưa có nhóm nào"
                        : "Chưa có cuộc trò chuyện"}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {chatTab === "unread"
                    ? "Mọi tin nhắn của bạn đều đã được xem."
                    : roomSearch.trim()
                      ? "Hãy thử tìm bằng từ khóa khác."
                      : "Bắt đầu nhắn tin với bạn bè hoặc tạo nhóm mới."}
                </p>
                {chatTab !== "unread" && !roomSearch.trim() && (
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-compact aegis-btn-brand-soft mt-1"
                    onClick={openNewMessage}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Tạo tin nhắn mới</span>
                  </button>
                )}
              </div>
            ) : (
              visibleRooms.map((r) => {
                const active = !newMsgOpen && selectedRoom?.id === r.id;
                const title = r.name || "Cuộc trò chuyện";
                const unreadCount = getRoomUnreadCount(r);
                const isUnread = !active && isRoomUnread(r);
                const lastTime = formatSidebarTime(r.lastMessageAt || r.createdAt);
                const isCtxOpen = contextMenu?.room.id === r.id;
                return (
                  <div
                    key={r.id}
                    className={`chat-item-wrap ${isCtxOpen ? "ctx-open" : ""}`}
                    onContextMenu={(e) => openRoomContextMenu(e, r, "INBOX")}
                  >
                    <button
                      type="button"
                      className={`chat-item ${active ? "active" : ""} ${isUnread ? "unread" : ""} ${r.isMuted ? "muted-room" : ""}`}
                      onClick={() => void handleOpenSidebarRoom(r)}
                    >
                      {r.roomType === "GROUP" ? (
                        renderGroupAvatar(44, 8.5, hasGroupOnlinePeer(r), r)
                      ) : (
                        <div className={`aegis-avatar ${avatarToneClass(r.peerUserId || r.name || r.id)}`} style={{ width: 44, height: 44 }}>
                          {renderAvatarContent(
                            r.peerUserId,
                            title,
                            r.avatarObjectKey || (r.peerUserId ? userDirectory[r.peerUserId]?.avatarObjectKey : null)
                          )}
                          {isUserOnline(r.peerUserId) && <span className="online-dot" />}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="chat-row-top">
                          <strong className="truncate text-[13.5px]">{title}</strong>
                          {lastTime && <span className="chat-time">{lastTime}</span>}
                        </div>
                        {(() => {
                          const typerIds = Object.keys(typingByRoom[r.id] || {});
                          const isTyping = typerIds.length > 0;
                          const firstName = isTyping ? userDirectory[typerIds[0]]?.displayName : null;
                          const typingLabel =
                            r.roomType === "GROUP" && firstName
                              ? `${shortSenderName(firstName)} đang soạn tin...`
                              : "Đang soạn tin...";
                          const showOwnReceipt =
                            !isTyping && !isUnread && r.lastMessageSenderId === user.id && Boolean(r.lastMessageAt);
                          const msgMs = showOwnReceipt ? new Date(r.lastMessageAt!).getTime() : 0;
                          const isSeen =
                            showOwnReceipt &&
                            Boolean(r.peerMaxReadAt && new Date(r.peerMaxReadAt).getTime() >= msgMs);
                          const isDelivered =
                            showOwnReceipt &&
                            Boolean(r.peerMaxDeliveredAt && new Date(r.peerMaxDeliveredAt).getTime() >= msgMs);

                          return (
                            <div className="chat-row-bottom">
                              {isTyping ? (
                                <div className="chat-sub typing flex-1 min-w-0">{typingLabel}</div>
                              ) : hiddenSearchIds.has(r.id) && !r.lastMessagePreview ? (
                                <div className="chat-sub flex-1 min-w-0">Bấm để mở lại cuộc trò chuyện</div>
                              ) : (
                                <div className="chat-sub flex-1 min-w-0">{formatRoomSubtitle(r)}</div>
                              )}
                              {(r.pinnedAt || r.isMuted || isUnread || showOwnReceipt) && (
                                <span className="chat-row-badges">
                                  {r.pinnedAt && (
                                    <span title="Đã ghim" className="chat-pin-icon">
                                      <Pin className="h-3.5 w-3.5" strokeWidth={2.2} />
                                    </span>
                                  )}
                                  {r.isMuted && (
                                    <span title="Đã tắt thông báo" className="chat-muted-icon">
                                      <BellOff className="h-[15px] w-[15px]" strokeWidth={2.25} />
                                    </span>
                                  )}
                                  {isUnread ? (
                                    unreadCount >= 2 ? (
                                      <span
                                        className={`unread-pill ${r.isMuted ? "muted" : ""}`}
                                        title={`${unreadCount} tin nhắn chưa đọc`}
                                      >
                                        {unreadCount > 9 ? "9+" : unreadCount}
                                      </span>
                                    ) : (
                                      <span
                                        className={`unread-dot ${r.isMuted ? "muted" : ""}`}
                                        title={unreadCount === 1 ? "1 tin nhắn chưa đọc" : "Chưa đọc"}
                                      />
                                    )
                                  ) : (
                                    showOwnReceipt && (
                                      <span
                                        className={`sidebar-receipt ${isSeen ? "seen" : ""}`}
                                        title={isSeen ? "Đã xem" : isDelivered ? "Đã nhận" : "Đã gửi"}
                                      >
                                        {isSeen || isDelivered ? (
                                          <CheckCheck className="h-3.5 w-3.5" />
                                        ) : (
                                          <Check className="h-3.5 w-3.5" />
                                        )}
                                      </span>
                                    )
                                  )}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <button
            type="button"
            data-tour="new-chat-fab"
            className="tg-fab"
            title="Tin nhắn mới"
            onClick={openNewMessage}
          >
            <Pencil className="h-[19px] w-[19px]" />
          </button>
        </div>

        {/* PANE 2: Bạn bè & Lời mời */}
        <div className={`left-pane ${leftPane === "friends" ? "active" : ""}`}>
          <div className="pane-top justify-between">
            <div className="flex items-center gap-2">
              <button type="button" className="icon-circle" onClick={() => setLeftPane("chats")}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-base">Bạn bè</span>
            </div>
            <button
              type="button"
              className="icon-circle"
              title="Thêm bạn mới"
              onClick={() => setFriendTab(2)}
            >
              <UserPlus className="h-4 w-4" />
            </button>
          </div>
          <div className="px-3 pb-2">
            <div className="search-pill">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <input
                type="text"
                placeholder="Tìm bạn hoặc @username..."
                value={friendFilter}
                onChange={(e) => {
                  setFriendFilter(e.target.value);
                  if (friendTab === 2) {
                    void apiClient
                      .searchUsers(e.target.value.trim())
                      .then((res) => {
                        mergeDirectory(res);
                        setDiscoverUsers(res);
                      })
                      .catch(() => undefined);
                  }
                }}
              />
            </div>
          </div>

          <div className="pill-tabs cols-3">
            <span className="pill-indicator" style={{ transform: `translateX(${friendTab * 100}%)` }} />
            <button type="button" className={`pill-tab ${friendTab === 0 ? "active" : ""}`} onClick={() => setFriendTab(0)}>
              Lời mời ({incomingReqs.length})
            </button>
            <button type="button" className={`pill-tab ${friendTab === 1 ? "active" : ""}`} onClick={() => setFriendTab(1)}>
              Bạn bè ({friends.length})
            </button>
            <button
              type="button"
              className={`pill-tab ${friendTab === 2 ? "active" : ""}`}
              onClick={() => {
                setFriendTab(2);
                void apiClient
                  .searchUsers(friendFilter.trim())
                  .then((res) => {
                    mergeDirectory(res);
                    setDiscoverUsers(res);
                  })
                  .catch(() => undefined);
              }}
            >
              Tìm mới
            </button>
          </div>

          <div className="tab-slider-viewport">
            <div className="tab-slider-track" style={{ transform: `translateX(-${friendTab * 100}%)` }}>
              {/* Incoming Requests */}
              <div className="tab-slide" style={{ padding: "4px 8px 16px" }}>
                {filteredIncomingReqs.length === 0 ? (
                  <p className="py-8 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                    Không có lời mời kết bạn nào.
                  </p>
                ) : (
                  filteredIncomingReqs.map((req) => {
                    const requester = userDirectory[req.requesterId];
                    const name = requester?.displayName || "Người dùng AegisChat";
                    const handle = requester ? `@${requester.username}` : "Lời mời kết bạn";
                    return (
                      <div key={req.id} className="drawer-friend-card req-card">
                        <div className="req-card-top">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className={`aegis-avatar ${avatarToneClass(req.requesterId)}`}>
                              {renderAvatarContent(req.requesterId, name, requester?.avatarObjectKey)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-[13px] truncate">{name}</div>
                              <div className="text-[11.5px] truncate" style={{ color: "var(--text-secondary)" }}>
                                {handle}
                              </div>
                            </div>
                          </div>
                          <span className="req-card-time">{formatTimeShort(req.createdAt)}</span>
                        </div>
                        <div className="req-card-actions">
                          <button
                            type="button"
                            className="aegis-btn aegis-btn-sm aegis-btn-danger-soft"
                            onClick={() => void handleRejectFriend(req.id)}
                          >
                            Xóa
                          </button>
                          <button
                            type="button"
                            className="aegis-btn aegis-btn-sm aegis-btn-primary"
                            onClick={() => void handleAcceptFriend(req)}
                          >
                            Xác nhận
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* All Friends */}
              <div className="tab-slide" style={{ padding: "4px 8px 16px" }}>
                {filteredFriends.length === 0 ? (
                  <p className="py-8 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                    Chưa có bạn bè nào.
                  </p>
                ) : (
                  filteredFriends.map((f) => {
                    const peerId = f.requesterId === user.id ? f.addresseeId : f.requesterId;
                    const peerInfo = userDirectory[peerId];
                    const name = peerInfo?.displayName || "Bạn bè";
                    return (
                      <div key={f.id} className="drawer-friend-card">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className={`aegis-avatar ${avatarToneClass(peerId)}`}>
                            {renderAvatarContent(peerId, name, peerInfo?.avatarObjectKey)}
                            {isUserOnline(peerId) && <span className="online-dot" />}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[13px] truncate">{name}</div>
                            {(() => {
                              const sub = peerInfo ? `@${peerInfo.username}` : formatPresenceText(peerId);
                              return sub ? (
                                <div className="text-[11.5px] truncate" style={{ color: "var(--text-secondary)" }}>
                                  {sub}
                                </div>
                              ) : null;
                            })()}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="aegis-btn aegis-btn-compact aegis-btn-primary"
                          onClick={() => void handleOpenChatWithPeer(peerId, peerInfo)}
                        >
                          Nhắn tin
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Discover & Outgoing */}
              <div className="tab-slide" style={{ padding: "4px 8px 16px" }}>
                <div className="text-[11.5px] font-bold px-1 pb-2" style={{ color: "var(--text-secondary)" }}>
                  Tìm bạn mới
                </div>
                {discoverUsers.filter((u) => !friendUserIds.has(u.id)).length === 0 ? (
                  <p className="py-4 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                    Không tìm thấy người dùng phù hợp.
                  </p>
                ) : (
                  discoverUsers
                    .filter((u) => !friendUserIds.has(u.id))
                    .map((u) => {
                      const alreadySent = sentRequestIds.has(u.id);
                      return (
                        <div key={u.id} className="drawer-friend-card">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className={`aegis-avatar ${avatarToneClass(u.id)}`}>
                              {renderAvatarContent(u.id, u.displayName, u.avatarObjectKey)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-[13px] truncate">{u.displayName}</div>
                              <div className="mono text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
                                @{u.username}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`aegis-btn aegis-btn-compact ${alreadySent ? "aegis-btn-subtle" : "aegis-btn-brand-soft"}`}
                            disabled={alreadySent}
                            onClick={() => void handleSendFriendRequest(u.id)}
                          >
                            {alreadySent ? "Đã gửi" : "Thêm bạn"}
                          </button>
                        </div>
                      );
                    })
                )}

                {outgoingReqs.length > 0 && (
                  <div className="friends-section-divider">
                    <div className="text-[11.5px] font-bold px-1 pb-2" style={{ color: "var(--text-secondary)" }}>
                      Đã gửi ({outgoingReqs.length})
                    </div>
                    {outgoingReqs.map((req) => {
                      const target = userDirectory[req.addresseeId];
                      const name = target?.displayName || "Người dùng";
                      return (
                        <div key={req.id} className="drawer-friend-card">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className={`aegis-avatar ${avatarToneClass(req.addresseeId)}`}>
                              {renderAvatarContent(req.addresseeId, name, target?.avatarObjectKey)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-[13px] truncate">{name}</div>
                              <div className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
                                {target ? `@${target.username}` : "Đang chờ xác nhận"}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="aegis-btn aegis-btn-compact aegis-btn-danger-soft"
                            onClick={() => void handleRejectFriend(req.id, true)}
                          >
                            Hủy
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* PANE 3: Thư mục con (REQUEST / ARCHIVED / RESTRICTED) */}
        <div className={`left-pane ${leftPane === "folder" ? "active" : ""}`}>
          <div className="pane-top border-b pb-2.5">
            <button type="button" className="icon-circle" onClick={() => setLeftPane("chats")}>
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="font-bold text-[15px]">
                {folderType === "REQUEST"
                  ? "Tin nhắn đang chờ"
                  : folderType === "ARCHIVED"
                    ? "Đoạn chat đã lưu trữ"
                    : "Tài khoản đã hạn chế"}
              </div>
              <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {folderType === "REQUEST"
                  ? "Tự động ẩn ảnh & video từ người lạ"
                  : folderType === "ARCHIVED"
                    ? "Các đoạn chat bạn đã cất khỏi hộp thư chính"
                    : "Tắt thông báo, đối phương không biết"}
              </div>
            </div>
          </div>
          <div className="pane-scroll no-fab">
            {folderRooms.length === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                Không có đoạn chat nào trong mục này.
              </p>
            ) : (
              folderRooms.map((r) => {
                const folderUnreadCount = getRoomUnreadCount(r);
                const folderIsUnread =
                  selectedRoom?.id !== r.id && isRoomUnread(r);
                return (
                <div
                  key={r.id}
                  className={`chat-item ${folderIsUnread ? "unread" : ""} ${r.isMuted ? "muted-room" : ""}`}
                  onClick={() => handleSelectRoom(r, folderType)}
                  onContextMenu={(e) => openRoomContextMenu(e, r, folderType)}
                >
                  <div className={`aegis-avatar ${avatarToneClass(r.peerUserId || r.name || r.id)}`}>
                    {renderAvatarContent(
                      r.peerUserId,
                      r.name || "DM",
                      r.avatarObjectKey || (r.peerUserId ? userDirectory[r.peerUserId]?.avatarObjectKey : null)
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="chat-row-top">
                      <span className="font-semibold text-[13.5px] truncate">{r.name || "Tin nhắn riêng"}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {formatSidebarTime(r.lastMessageAt || r.createdAt) && (
                          <span className="chat-time">{formatSidebarTime(r.lastMessageAt || r.createdAt)}</span>
                        )}
                        {folderType === "REQUEST" && (
                          <span className="aegis-badge badge-neutral" style={{ fontSize: 10, padding: "1px 6px" }}>
                            Người lạ
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="chat-row-bottom">
                      {Object.keys(typingByRoom[r.id] || {}).length > 0 ? (
                        <div className="chat-sub typing flex-1 min-w-0">Đang soạn tin...</div>
                      ) : (
                        <div className="chat-sub flex-1 min-w-0">{formatRoomSubtitle(r)}</div>
                      )}
                      {(r.isMuted || folderIsUnread) && (
                        <span className="chat-row-badges">
                          {r.isMuted && (
                            <span title="Đã tắt thông báo" className="chat-muted-icon">
                              <BellOff className="h-[15px] w-[15px]" strokeWidth={2.25} />
                            </span>
                          )}
                          {folderIsUnread &&
                            (folderUnreadCount >= 2 ? (
                              <span className={`unread-pill ${r.isMuted ? "muted" : ""}`}>
                                {folderUnreadCount > 9 ? "9+" : folderUnreadCount}
                              </span>
                            ) : (
                              <span className={`unread-dot ${r.isMuted ? "muted" : ""}`} />
                            ))}
                        </span>
                      )}
                    </div>
                  </div>
                  {(folderType === "ARCHIVED" || folderType === "RESTRICTED") && (
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-sm aegis-btn-subtle"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleMoveRoomFolder(
                          r.id,
                          "INBOX",
                          `Đã chuyển "${r.name || "đoạn chat"}" về Hộp thư chính.`
                        );
                      }}
                    >
                      {folderType === "ARCHIVED" ? "Bỏ lưu trữ" : "Bỏ hạn chế"}
                    </button>
                  )}
                </div>
                );
              })
            )}
          </div>
        </div>

        {/* PANE 4: Cài đặt 2–3 tầng kiểu Telegram Web K */}
        <div className={`left-pane ${leftPane === "settings" ? "active" : ""}`}>
          <div className={`settings-root ${settingsSub !== null ? "covered" : ""}`}>
            <div className="pane-top border-b pb-2.5 justify-between">
              <div className="flex items-center gap-2">
                <button type="button" className="icon-circle" onClick={() => setLeftPane("chats")}>
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="font-bold text-base">Cài đặt</span>
              </div>
              <button
                type="button"
                className="icon-circle"
                title="Chỉnh sửa hồ sơ"
                onClick={() => setSettingsSub("profile")}
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>
            <div className="pane-scroll no-fab px-3">
              <div className="settings-hero">
                <div className={`aegis-avatar ${avatarToneClass(user.id)}`} style={{ width: 76, height: 76, fontSize: 24 }}>
                  {renderAvatarContent(user.id, user.displayName, user.avatarObjectKey)}
                  <span className="online-dot" />
                </div>
                <div className="font-bold text-base mt-1">{user.displayName}</div>
                <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  @{user.username}
                </div>
              </div>

              <div className="settings-group">
                <button type="button" className="settings-row" onClick={() => setSettingsSub("profile")}>
                  <span className="flex items-center gap-2.5">
                    <span className="settings-ico si-blue">
                      <UserIcon className="h-4 w-4" />
                    </span>
                    <span>Hồ sơ cá nhân</span>
                  </span>
                  <ChevronRight className="h-4 w-4" style={{ color: "var(--text-secondary)" }} />
                </button>

                {/* [SECURITY] Theo DESIGN_SYSTEM 4.6: Ẩn hoàn toàn mục An toàn nội dung khỏi UI đối với MINOR */}
                {!isMinor && (
                  <button
                    type="button"
                    data-tour="settings-safety"
                    className="settings-row"
                    onClick={() => {
                      setSettingsSub("safety");
                      void apiClient.trustHistory().then(setTrustLogs).catch(() => undefined);
                    }}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="settings-ico si-green">
                        <Shield className="h-4 w-4" />
                      </span>
                      <span>An toàn nội dung</span>
                    </span>
                    <span className="settings-meta">
                      <span>{user.personalShield === "OFF" ? "Đang tắt" : "Đang bật"}</span>
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  data-tour="settings-privacy"
                  className="settings-row"
                  onClick={() => setSettingsSub("privacy")}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="settings-ico si-slate">
                      <Lock className="h-4 w-4" />
                    </span>
                    <span>Quyền riêng tư</span>
                  </span>
                  <ChevronRight className="h-4 w-4" style={{ color: "var(--text-secondary)" }} />
                </button>

                <button type="button" className="settings-row" onClick={() => setSettingsSub("notifications")}>
                  <span className="flex items-center gap-2.5">
                    <span className="settings-ico si-orange">
                      <Bell className="h-4 w-4" />
                    </span>
                    <span>Thông báo &amp; Âm thanh</span>
                  </span>
                  <ChevronRight className="h-4 w-4" style={{ color: "var(--text-secondary)" }} />
                </button>

                <button
                  type="button"
                  data-tour="settings-appearance"
                  className="settings-row"
                  onClick={() => setSettingsSub("appearance")}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="settings-ico si-indigo">
                      <Palette className="h-4 w-4" />
                    </span>
                    <span>Giao diện</span>
                  </span>
                  <span className="settings-meta">
                    <span>{darkMode ? "Tối" : "Sáng"}</span>
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Tier 2.1: Hồ sơ cá nhân */}
          <div
            className={`settings-sub ${
              settingsSub === "profile" ? (settingsTier3 === "password" ? "active covered" : "active") : ""
            }`}
          >
            <div className="pane-top border-b pb-2.5">
              <button type="button" className="icon-circle" onClick={() => setSettingsSub(null)}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-[15px]">Hồ sơ cá nhân</span>
            </div>
            <div className="pane-scroll no-fab p-3">
              <div className="drawer-card">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleAvatarFileSelected(e)}
                />
                <div className="flex items-center gap-3 mb-3">
                  <button
                    type="button"
                    className={`aegis-avatar avatar-upload-trigger ${avatarToneClass(user.id)}`}
                    style={{ width: 54, height: 54, fontSize: 18 }}
                    title="Chọn ảnh đại diện mới (JPG, PNG, WebP)"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    {renderAvatarContent(user.id, user.displayName, user.avatarObjectKey)}
                    <span className="avatar-upload-badge">
                      <Camera className="h-2.5 w-2.5" />
                    </span>
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm">Ảnh đại diện</div>
                    <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                      JPG, PNG, WebP · Tối đa 5 MB
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {user.avatarObjectKey && (
                      <button
                        type="button"
                        className="icon-circle"
                        style={{ width: 30, height: 30, color: "var(--danger)" }}
                        title="Xóa ảnh đại diện"
                        disabled={uploadingAvatar}
                        onClick={() => void handleDeleteAvatar()}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-compact"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                    >
                      {uploadingAvatar ? "Đang duyệt..." : "Đổi ảnh"}
                    </button>
                  </div>
                </div>

                <label className="field-label" htmlFor="profile-display-input">
                  Tên hiển thị
                </label>
                <input
                  id="profile-display-input"
                  className="field-input"
                  style={{ marginBottom: 0 }}
                  value={displayNameInput}
                  onChange={(e) => {
                    setDisplayNameInput(e.target.value);
                    if (profileNotice) setProfileNotice(null);
                  }}
                />

                <div className="info-readonly-list">
                  <div className="info-readonly-row">
                    <span className="info-readonly-label">Tên người dùng</span>
                    <span className="info-readonly-val mono">@{user.username}</span>
                  </div>
                  <div className="info-readonly-row">
                    <span className="info-readonly-label">Email</span>
                    <span className="info-readonly-val">{user.email || `${user.username}@aegischat.local`}</span>
                  </div>
                  <div className="info-readonly-row" style={{ borderBottom: "none" }}>
                    <span className="info-readonly-label">Ngày sinh</span>
                    <span className="info-readonly-val">
                      {formatDateVn(user.dateOfBirth) || (isMinor ? "Tài khoản trẻ em" : "Đã xác minh độ tuổi")}
                    </span>
                  </div>
                </div>

                {renderNoticeBanner(profileNotice, "inline-notice", () => setProfileNotice(null))}

                <button
                  type="button"
                  className="aegis-btn aegis-btn-compact aegis-btn-primary w-full"
                  style={{ height: 34 }}
                  disabled={savingProfile}
                  onClick={() => void handleSaveProfile()}
                >
                  {savingProfile ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
              </div>

              <div className="settings-group">
                <button type="button" className="settings-row" onClick={() => setSettingsTier3("password")}>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="settings-ico si-amber">
                      <KeyRound className="h-4 w-4" />
                    </span>
                    <span>
                      <div className="font-semibold text-[13px]">Đổi mật khẩu</div>
                      <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                        Cập nhật mật khẩu đăng nhập
                      </div>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0" style={{ color: "var(--text-secondary)" }} />
                </button>
              </div>
            </div>
          </div>

          {/* Tier 2.2: An toàn nội dung (Chỉ ADULT) */}
          <div
            className={`settings-sub ${
              settingsSub === "safety" ? (settingsTier3 === "trust" ? "active covered" : "active") : ""
            }`}
          >
            <div className="pane-top border-b pb-2.5">
              <button type="button" className="icon-circle" onClick={() => setSettingsSub(null)}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-[15px]">An toàn nội dung</span>
            </div>
            <div className="pane-scroll no-fab p-3 space-y-2.5">
              <div className="drawer-card">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-[13.5px]">Lọc nội dung nhạy cảm</div>
                    <div className="text-xs font-semibold" style={{ color: "var(--brand)" }}>
                      {user.personalShield === "OFF" ? "Đang tắt" : "Đang bật"}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`switch-btn ${user.personalShield !== "OFF" ? "on" : ""}`}
                    onClick={() => void handleToggleShield()}
                  >
                    <span className="switch-knob" />
                  </button>
                </div>
                <p className="text-xs mt-2" style={{ color: "var(--text-secondary)" }}>
                  Tự động làm mờ ảnh và video nhạy cảm trước khi bạn chọn xem.
                </p>
              </div>

              <button
                type="button"
                className="drawer-card status-row-btn"
                onClick={() => setSettingsTier3("trust")}
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: "var(--safe-bg)", color: "var(--safe)" }}
                >
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[13.5px]">Trạng thái tài khoản</div>
                  <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    {user.trustScore >= 80 && user.accountStatus === "GOOD"
                      ? "Không có hạn chế nào"
                      : "Đang có lưu ý bảo vệ gần đây"}
                  </div>
                </div>
                <span className={`aegis-badge ${user.trustScore >= 80 ? "badge-safe" : "badge-warn"}`}>
                  {user.trustScore >= 80 ? "Tốt" : "Lưu ý"}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" style={{ color: "var(--text-secondary)" }} />
              </button>
            </div>
          </div>

          {/* Tier 2.3: Quyền riêng tư */}
          <div
            className={`settings-sub ${
              settingsSub === "privacy"
                ? settingsTier3 === "restricted" || settingsTier3 === "blocked"
                  ? "active covered"
                  : "active"
                : ""
            }`}
          >
            <div className="pane-top border-b pb-2.5">
              <button type="button" className="icon-circle" onClick={() => setSettingsSub(null)}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-[15px]">Quyền riêng tư</span>
            </div>
            <div className="pane-scroll no-fab p-3">
              <div className="drawer-card flex items-center justify-between gap-2.5">
                <div>
                  <div className="font-semibold text-[13px]">Chặn tin nhắn từ người lạ</div>
                  <div className="text-[11.5px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                    Chỉ những người đã kết bạn mới có thể nhắn tin cho bạn
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch-btn ${blockStrangers ? "on" : ""}`}
                  onClick={() => {
                    const next = !blockStrangers;
                    setBlockStrangers(next);
                    showZoneNotice(
                      "left",
                      next ? "Đã bật chặn tin nhắn từ người lạ." : "Tin nhắn từ người lạ sẽ vào Tin nhắn đang chờ.",
                      next ? "success" : "info"
                    );
                  }}
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <div className="settings-group">
                <button type="button" className="settings-row" onClick={() => setSettingsTier3("restricted")}>
                  <span className="flex items-center gap-2.5">
                    <span className="settings-ico si-slate">
                      <ShieldOff className="h-4 w-4" />
                    </span>
                    <span>Tài khoản đã hạn chế</span>
                  </span>
                  <span className="settings-meta">
                    <span>{restrictedRooms.length}</span>
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>
                <button type="button" className="settings-row" onClick={() => setSettingsTier3("blocked")}>
                  <span className="flex items-center gap-2.5">
                    <span className="settings-ico si-red">
                      <Lock className="h-4 w-4" />
                    </span>
                    <span>Tài khoản đã chặn</span>
                  </span>
                  <span className="settings-meta">
                    <span>{blockedUsers.length}</span>
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Tier 2.4: Thông báo & Âm thanh */}
          <div className={`settings-sub ${settingsSub === "notifications" ? "active" : ""}`}>
            <div className="pane-top border-b pb-2.5">
              <button type="button" className="icon-circle" onClick={() => setSettingsSub(null)}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-[15px]">Thông báo &amp; Âm thanh</span>
            </div>
            <div className="pane-scroll no-fab p-3">
              <div className="drawer-card">
                <div className="switch-list-row">
                  <div>
                    <div className="font-semibold text-[13px]">Thông báo tin nhắn mới</div>
                    <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                      Nhận thông báo khi có tin nhắn đến
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`switch-btn ${notifEnabled ? "on" : ""}`}
                    onClick={() => {
                      const next = !notifEnabled;
                      setNotifEnabled(next);
                      if (next && "Notification" in window && Notification.permission === "default") {
                        void Notification.requestPermission().catch(() => undefined);
                      }
                      showZoneNotice(
                        "left",
                        next ? "Đã bật thông báo tin nhắn." : "Đã tắt thông báo tin nhắn.",
                        "info"
                      );
                    }}
                  >
                    <span className="switch-knob" />
                  </button>
                </div>
                <div className="switch-list-row" style={{ opacity: notifEnabled ? 1 : 0.55 }}>
                  <div>
                    <div className="font-semibold text-[13px]">Âm thanh thông báo</div>
                    <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                      Phát tiếng chuông khi có tin nhắn mới
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!notifEnabled}
                    className={`switch-btn ${!notifEnabled ? "locked" : notifSound ? "on" : ""}`}
                    onClick={() => {
                      const next = !notifSound;
                      setNotifSound(next);
                      if (next) playNotificationChime();
                      showZoneNotice(
                        "left",
                        next ? "Đã bật âm thanh thông báo." : "Đã tắt âm thanh thông báo.",
                        "info"
                      );
                    }}
                  >
                    <span className="switch-knob" />
                  </button>
                </div>
                <div className="switch-list-row" style={{ opacity: notifEnabled ? 1 : 0.55 }}>
                  <div>
                    <div className="font-semibold text-[13px]">Hiển thị nội dung tin nhắn</div>
                    <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                      Xem nhanh người gửi và nội dung trên thông báo
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!notifEnabled}
                    className={`switch-btn ${!notifEnabled ? "locked" : notifPreview ? "on" : ""}`}
                    onClick={() => {
                      const next = !notifPreview;
                      setNotifPreview(next);
                      showZoneNotice(
                        "left",
                        next ? "Đã bật xem trước nội dung thông báo." : "Đã ẩn nội dung trên thông báo.",
                        "info"
                      );
                    }}
                  >
                    <span className="switch-knob" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Tier 2.5: Giao diện */}
          <div className={`settings-sub ${settingsSub === "appearance" ? "active" : ""}`}>
            <div className="pane-top border-b pb-2.5">
              <button type="button" className="icon-circle" onClick={() => setSettingsSub(null)}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-[15px]">Giao diện</span>
            </div>
            <div className="pane-scroll no-fab p-3 space-y-2.5">
              <div className="drawer-card flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-xs">Chế độ tối (Aegis Midnight)</div>
                  <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                    Dịu mắt hơn khi sử dụng vào ban đêm
                  </div>
                </div>
                <button type="button" className={`switch-btn ${darkMode ? "on" : ""}`} onClick={onToggleDark}>
                  <span className="switch-knob" />
                </button>
              </div>
              <div className="drawer-card">
                <div className="font-semibold text-xs mb-1">Chủ đề màu</div>
                <div className="theme-dots" style={{ paddingLeft: 0 }}>
                  {THEME_PRESETS.map((p) => (
                    <button
                      key={p.color}
                      type="button"
                      className={`theme-dot ${roomTheme === p.color ? "active" : ""}`}
                      style={{ background: p.color }}
                      title={p.label}
                      onClick={() => handleApplyRoomTheme(p)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Tier 3.1: Đổi mật khẩu */}
          <div className={`settings-sub tier-3 ${settingsTier3 === "password" ? "active" : ""}`}>
            <div className="pane-top border-b pb-2.5">
              <button type="button" className="icon-circle" onClick={() => setSettingsTier3(null)}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-[15px]">Đổi mật khẩu</span>
            </div>
            <div className="pane-scroll no-fab p-3">
              <div className="drawer-card">
                <label className="field-label" htmlFor="pwd-cur">
                  Mật khẩu hiện tại
                </label>
                <input
                  id="pwd-cur"
                  className="field-input"
                  type="password"
                  placeholder="Nhập mật khẩu hiện tại"
                  value={pwdCurrent}
                  onChange={(e) => {
                    setPwdCurrent(e.target.value);
                    if (passwordNotice) setPasswordNotice(null);
                  }}
                />
                <label className="field-label" htmlFor="pwd-new">
                  Mật khẩu mới
                </label>
                <input
                  id="pwd-new"
                  className="field-input"
                  type="password"
                  placeholder="Nhập mật khẩu mới"
                  value={pwdNew}
                  onChange={(e) => {
                    setPwdNew(e.target.value);
                    if (passwordNotice) setPasswordNotice(null);
                  }}
                />
                <PasswordRequirements password={pwdNew} compact />
                <label className="field-label" htmlFor="pwd-cf">
                  Xác nhận mật khẩu mới
                </label>
                <input
                  id="pwd-cf"
                  className="field-input"
                  type="password"
                  placeholder="Nhập lại mật khẩu mới"
                  value={pwdConfirm}
                  onChange={(e) => {
                    setPwdConfirm(e.target.value);
                    if (passwordNotice) setPasswordNotice(null);
                  }}
                />
                {pwdConfirm.length > 0 && pwdConfirm !== pwdNew && (
                  <p className="mt-1 mb-2 text-[11px] text-red-600">Mật khẩu xác nhận chưa khớp.</p>
                )}
                {pwdConfirm.length > 0 && pwdConfirm === pwdNew && (
                  <p className="mt-1 mb-2 inline-flex items-center gap-1 text-[11px] text-emerald-600">
                    <Check className="h-3 w-3" />
                    <span>Mật khẩu đã khớp.</span>
                  </p>
                )}
                {renderNoticeBanner(passwordNotice, "inline-notice", () => setPasswordNotice(null))}
                <button
                  type="button"
                  className="aegis-btn aegis-btn-compact aegis-btn-primary w-full"
                  style={{ height: 34 }}
                  disabled={savingPassword}
                  onClick={() => void handleSubmitPassword()}
                >
                  {savingPassword ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
                </button>
              </div>
            </div>
          </div>

          {/* Tier 3.2: Tài khoản đã hạn chế */}
          <div className={`settings-sub tier-3 ${settingsTier3 === "restricted" ? "active" : ""}`}>
            <div className="pane-top border-b pb-2.5">
              <button type="button" className="icon-circle" onClick={() => setSettingsTier3(null)}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-[15px]">Tài khoản đã hạn chế</span>
            </div>
            <div className="pane-scroll no-fab p-3">
              <p className="text-xs mb-2.5" style={{ color: "var(--text-secondary)" }}>
                Tin nhắn từ các tài khoản này bị tắt thông báo và ẩn khỏi hộp thư chính.
              </p>
              {restrictedRooms.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  Chưa hạn chế tài khoản nào.
                </p>
              ) : (
                restrictedRooms.map((r) => (
                  <div key={r.id} className="drawer-friend-card">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`aegis-avatar ${avatarToneClass(r.peerUserId || r.name || r.id)}`} style={{ width: 36, height: 36, fontSize: 12 }}>
                        {renderAvatarContent(
                          r.peerUserId,
                          r.name || "U",
                          r.avatarObjectKey || (r.peerUserId ? userDirectory[r.peerUserId]?.avatarObjectKey : null)
                        )}
                      </div>
                      <div className="font-semibold text-[13px] truncate">{r.name || "Người dùng"}</div>
                    </div>
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-compact aegis-btn-brand-soft"
                      onClick={() => void handleMoveRoomFolder(r.id, "INBOX", "Đã bỏ hạn chế đoạn chat.")}
                    >
                      Bỏ hạn chế
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Tier 3.3: Tài khoản đã chặn */}
          <div className={`settings-sub tier-3 ${settingsTier3 === "blocked" ? "active" : ""}`}>
            <div className="pane-top border-b pb-2.5">
              <button type="button" className="icon-circle" onClick={() => setSettingsTier3(null)}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-[15px]">Tài khoản đã chặn</span>
            </div>
            <div className="pane-scroll no-fab p-3">
              <p className="text-xs mb-2.5" style={{ color: "var(--text-secondary)" }}>
                Người bị chặn không thể nhắn tin hoặc gửi lời mời kết bạn cho bạn.
              </p>
              {blockedUsers.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  Chưa chặn tài khoản nào.
                </p>
              ) : (
                blockedUsers.map((u) => (
                  <div key={u.id} className="drawer-friend-card">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`aegis-avatar ${avatarToneClass(u.id)}`} style={{ width: 36, height: 36, fontSize: 12 }}>
                        {renderAvatarContent(u.id, u.displayName, u.avatarObjectKey)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[13px] truncate">{u.displayName}</div>
                        <div className="text-[11px] mono" style={{ color: "var(--text-secondary)" }}>
                          @{u.username}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-compact aegis-btn-danger-soft"
                      onClick={() => {
                        setBlockedUsers((prev) => prev.filter((x) => x.id !== u.id));
                        showZoneNotice("left", `Đã bỏ chặn ${u.displayName}.`, "info");
                      }}
                    >
                      Bỏ chặn
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Tier 3.4: Trạng thái tài khoản cá nhân */}
          <div className={`settings-sub tier-3 ${settingsTier3 === "trust" ? "active" : ""}`}>
            <div className="pane-top border-b pb-2.5">
              <button type="button" className="icon-circle" onClick={() => setSettingsTier3(null)}>
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-[15px]">Trạng thái tài khoản</span>
            </div>
            <div className="pane-scroll no-fab p-3">
              <div className="drawer-card status-hero">
                <div className="status-hero-icon">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div className="font-bold text-[15px]">
                  {user.trustScore >= 80 && user.accountStatus === "GOOD"
                    ? "Tài khoản đang ở trạng thái tốt"
                    : "Tài khoản đang có lưu ý bảo vệ"}
                </div>
                <div className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {mediaDisabled
                    ? "Chức năng gửi ảnh và video đang tạm hạn chế. Bạn vẫn có thể nhắn tin văn bản bình thường."
                    : "Bạn có thể sử dụng đầy đủ mọi tính năng nhắn tin và gửi ảnh, video."}
                </div>
                <div className="text-[11px] pt-2 border-t w-full" style={{ color: "var(--text-secondary)" }}>
                  {user.trustScore >= 80 && user.accountStatus === "GOOD"
                    ? "Duy trì sử dụng an toàn để giữ trạng thái tài khoản tốt"
                    : "Trạng thái sẽ hồi phục dần sau mỗi 7 ngày không vi phạm"}
                </div>
              </div>

              <div className="text-[11px] font-bold uppercase tracking-wide mx-1 my-2" style={{ color: "var(--text-secondary)" }}>
                Lịch sử gần đây
              </div>
              {trustLogs.length === 0 ? (
                <p className="text-xs text-center py-4" style={{ color: "var(--text-secondary)" }}>
                  Không có hạn chế nào gần đây.
                </p>
              ) : (
                trustLogs.slice(0, 8).map((l) => {
                  const copy = trustEventCopy(l);
                  const allKnownRooms = [...rooms, ...requestRooms, ...archivedRooms, ...restrictedRooms];
                  const roomName = l.roomId
                    ? allKnownRooms.find((r) => r.id === l.roomId)?.name || "Đoạn chat"
                    : null;
                  return (
                    <div key={l.id} className="drawer-card">
                      <div className="status-event-head">
                        <span className="font-semibold text-[13px]">{copy.title}</span>
                        <span className={`aegis-badge ${copy.cls}`}>{copy.badge}</span>
                      </div>
                      <div className="status-event-desc">{copy.desc}</div>
                      <div className="status-event-foot">
                        <span className="status-meta-pill">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>{new Date(l.createdAt).toLocaleString("vi-VN")}</span>
                        </span>
                        {roomName && (
                          <span className="status-meta-pill">
                            <MessageSquare className="h-3 w-3 shrink-0" />
                            <span className="truncate">{roomName}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
        {renderNoticeBanner(leftNotice, "zone-notice left-zone-notice", () => clearZoneNotice("left"))}
      </aside>

      {/* ==================== KHUNG CHAT GIỮA (Floating Pill Header & Composer trên Wallpaper) ==================== */}
      <main className="center-stage" data-tour="center-stage">
        <div className="center-column">
          {!newMsgOpen && selectedRoom && (
            <header className="floating-header">
              <button
                type="button"
                id="mobile-chat-back-btn"
                className="icon-circle mobile-only-btn"
                onClick={() => {
                  setMobileChatOpen(false);
                  setRightOpen(false);
                }}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="header-clickable" onClick={() => setRightOpen((v) => !v)}>
                {isGroupRoom ? (
                  renderGroupAvatar(38, 7.5, hasGroupOnlinePeer(selectedRoom))
                ) : (
                  <div className={`aegis-avatar ${avatarToneClass(selectedRoom?.peerUserId || roomDisplayName || selectedRoom?.id)}`} style={{ width: 38, height: 38 }}>
                    {renderAvatarContent(
                      selectedRoom?.peerUserId,
                      roomDisplayName,
                      selectedRoom?.avatarObjectKey ||
                        (selectedRoom?.peerUserId ? userDirectory[selectedRoom.peerUserId]?.avatarObjectKey : null)
                    )}
                    {isUserOnline(selectedRoom?.peerUserId) && <span className="online-dot" />}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-bold text-[14.5px] truncate">{roomDisplayName}</div>
                  {(() => {
                    const headerSub = isRequestRoom
                      ? "Tin nhắn đang chờ"
                      : isDirectStrangerRoom
                        ? "Chưa kết bạn"
                        : isGroupRoom
                          ? groupMemberSummary
                          : formatPresenceText(selectedRoom?.peerUserId);
                    return headerSub ? (
                      <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                        {headerSub}
                      </div>
                    ) : null;
                  })()}
                </div>
              </div>
              <button
                type="button"
                className={`icon-circle info-toggle-btn ${rightOpen ? "active" : ""}`}
                title="Thông tin đoạn chat"
                onClick={() => setRightOpen((v) => !v)}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm0 4.5a1.35 1.35 0 1 1 0 2.7 1.35 1.35 0 0 1 0-2.7zm-2.1 4.8c0-.55.45-1 1-1h1.35c.55 0 1 .45 1 1v5.5a1 1 0 1 1-2 0v-4.5H10.9c-.55 0-1-.45-1-1z"
                  />
                </svg>
              </button>
            </header>
          )}

          {renderNoticeBanner(centerNotice, "zone-notice center-zone-notice", () => clearZoneNotice("center"))}

          {inChatSearchOpen && !newMsgOpen && selectedRoom && (
            <div className="staged-attach-bar" style={{ marginTop: 8 }}>
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <Search className="h-4 w-4 shrink-0" style={{ color: "var(--text-secondary)" }} />
                <input
                  id="chat-search-input"
                  type="text"
                  className="new-msg-input"
                  placeholder="Tìm kiếm tin nhắn trong đoạn chat này..."
                  value={inChatSearchQuery}
                  onChange={(e) => setInChatSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      stepSearchMatch(e.shiftKey ? 1 : -1);
                    } else if (e.key === "Escape") {
                      setInChatSearchOpen(false);
                      setInChatSearchQuery("");
                    }
                  }}
                  autoFocus
                />
              </div>
              {inChatSearchQuery.trim() && (
                <div className="inchat-search-meta">
                  <span className="inchat-search-count">
                    {matchedMessageIds.length > 0
                      ? `${Math.min(activeSearchMatchIdx, matchedMessageIds.length - 1) + 1} / ${matchedMessageIds.length}`
                      : "0 / 0"}
                  </span>
                  <button
                    type="button"
                    className="icon-circle"
                    style={{ width: 26, height: 26 }}
                    disabled={matchedMessageIds.length === 0}
                    title="Kết quả cũ hơn (Enter)"
                    onClick={() => stepSearchMatch(-1)}
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="icon-circle"
                    style={{ width: 26, height: 26 }}
                    disabled={matchedMessageIds.length === 0}
                    title="Kết quả mới hơn (Shift + Enter)"
                    onClick={() => stepSearchMatch(1)}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              )}
              <button
                type="button"
                className="icon-circle"
                style={{ width: 28, height: 28 }}
                title="Đóng tìm kiếm (Esc)"
                onClick={() => {
                  setInChatSearchOpen(false);
                  setInChatSearchQuery("");
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {newMsgOpen ? (
            <div className="new-msg-card">
              <div className="new-msg-header">
                <span className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>
                  Đến:
                </span>
                <div className="recipient-chips">
                  {selectedRecipients.map((r) => (
                    <span key={r.id} className="recipient-chip">
                      {r.displayName}
                      <button type="button" title="Xóa" onClick={() => toggleRecipient(r)}>
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  type="text"
                  className="new-msg-input"
                  placeholder="Nhập tên hoặc @username..."
                  value={newMsgQuery}
                  onChange={(e) => setNewMsgQuery(e.target.value)}
                  autoFocus
                />
                <button
                  type="button"
                  className="icon-circle"
                  onClick={() => {
                    setNewMsgOpen(false);
                    setNewMsgQuery("");
                    setSelectedRecipients([]);
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2.5">
                {(() => {
                  const trimmedQuery = newMsgQuery.trim();
                  const hasSearchQuery = trimmedQuery.replace(/^@+/, "").trim().length > 0;
                  const hasStrangerSelected = selectedRecipients.some((r) => !friendUserIds.has(r.id));

                  const renderCandidateRow = (u: UserSearchItem) => {
                    const isStranger = !friendUserIds.has(u.id);
                    const picked = selectedRecipients.some((r) => r.id === u.id);
                    const blocksStrangers = isStranger && u.allowStrangerMessages === false;
                    const disabledForGroup =
                      !picked && ((isStranger && selectedRecipients.length >= 1) || (!isStranger && hasStrangerSelected));
                    const rowDisabled = blocksStrangers || disabledForGroup;

                    let badgeLabel: string | null = null;
                    if (blocksStrangers) badgeLabel = "Không nhận tin người lạ";
                    else if (disabledForGroup && isStranger) badgeLabel = "Cần kết bạn để tạo nhóm";
                    else if (disabledForGroup && !isStranger) badgeLabel = "Chỉ hỗ trợ nhắn riêng";
                    else if (isStranger) badgeLabel = "Người lạ";

                    return (
                      <button
                        key={u.id}
                        type="button"
                        className="contact-row"
                        disabled={rowDisabled}
                        style={{
                          ...(picked ? { background: "var(--brand-tint)" } : {}),
                          ...(rowDisabled ? { opacity: 0.55, cursor: "not-allowed" } : {})
                        }}
                        onClick={() => toggleRecipient(u)}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className={`aegis-avatar ${avatarToneClass(u.id)}`} style={{ width: 36, height: 36 }}>
                            {renderAvatarContent(u.id, u.displayName, u.avatarObjectKey)}
                          </span>
                          <span className="min-w-0 text-left">
                            <div className="font-semibold text-xs truncate">{u.displayName}</div>
                            <div className="text-[11px] mono truncate" style={{ color: "var(--text-secondary)" }}>
                              @{u.username}
                            </div>
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {badgeLabel && (
                            <span className="aegis-badge badge-neutral" style={{ fontSize: 10 }}>
                              {badgeLabel}
                            </span>
                          )}
                          {picked && <Check className="h-4 w-4" style={{ color: "var(--brand)" }} />}
                        </span>
                      </button>
                    );
                  };

                  if (!hasSearchQuery) {
                    return (
                      <>
                        <div className="px-2.5 py-1.5 text-xs font-bold" style={{ color: "var(--text-secondary)" }}>
                          Bạn bè của bạn ({defaultFriendCandidates.length})
                        </div>
                        {defaultFriendCandidates.length === 0 ? (
                          <p className="px-3 py-6 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                            Bạn chưa có bạn bè nào. Hãy nhập tên hoặc @username để tìm người dùng.
                          </p>
                        ) : (
                          defaultFriendCandidates.map(renderCandidateRow)
                        )}
                        <p className="px-3 pt-4 pb-2 text-center text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                          Nhập tên hoặc @username để tìm thêm người dùng trên AegisChat
                        </p>
                      </>
                    );
                  }

                  const friendMatches = newMsgCandidates.filter((u) => friendUserIds.has(u.id));
                  const strangerMatches = newMsgCandidates.filter((u) => !friendUserIds.has(u.id));

                  if (newMsgLoading && newMsgCandidates.length === 0) {
                    return (
                      <p className="px-3 py-8 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                        Đang tìm kiếm...
                      </p>
                    );
                  }

                  if (friendMatches.length === 0 && strangerMatches.length === 0) {
                    return (
                      <p className="px-3 py-8 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                        Không tìm thấy người dùng nào khớp với &ldquo;{trimmedQuery}&rdquo;.
                      </p>
                    );
                  }

                  return (
                    <>
                      {friendMatches.length > 0 && (
                        <>
                          <div className="px-2.5 py-1.5 text-xs font-bold" style={{ color: "var(--text-secondary)" }}>
                            Bạn bè ({friendMatches.length})
                          </div>
                          {friendMatches.map(renderCandidateRow)}
                        </>
                      )}
                      {strangerMatches.length > 0 && (
                        <>
                          <div
                            className="px-2.5 pt-3 pb-1.5 text-xs font-bold"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Người dùng khác trên AegisChat ({strangerMatches.length})
                          </div>
                          {strangerMatches.map(renderCandidateRow)}
                        </>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          ) : !selectedRoom ? (
            <div className="chat-empty-state">
              <div className="chat-empty-card">
                <div className="chat-empty-illus" aria-hidden="true">
                  <svg viewBox="0 0 120 100" width="112" height="94" fill="none">
                    <rect x="10" y="18" width="76" height="52" rx="18" fill="var(--brand-tint)" stroke="var(--brand)" strokeOpacity="0.35" strokeWidth="2" />
                    <path d="M28 70L18 82V66" fill="var(--brand-tint)" stroke="var(--brand)" strokeOpacity="0.35" strokeWidth="2" strokeLinejoin="round" />
                    <rect x="26" y="34" width="38" height="6" rx="3" fill="var(--brand)" fillOpacity="0.55" />
                    <rect x="26" y="47" width="26" height="6" rx="3" fill="var(--brand)" fillOpacity="0.32" />
                    <path
                      d="M84 36L106 44V58C106 72 96 81 84 86C72 81 62 72 62 58V44L84 36Z"
                      fill="var(--brand)"
                    />
                    <path
                      d="M76 60L81.5 65.5L92.5 54"
                      stroke="#FFFFFF"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <div className="chat-empty-title">
                  {rooms.length > 0 ? "Chưa chọn đoạn chat nào" : "Chưa có cuộc trò chuyện nào"}
                </div>
                <p className="chat-empty-desc">
                  {rooms.length > 0
                    ? "Chọn một đoạn chat ở cột bên trái để tiếp tục, hoặc bắt đầu cuộc trò chuyện mới."
                    : "Hãy bắt đầu cuộc trò chuyện đầu tiên với bạn bè của bạn trên AegisChat."}
                </p>
                <div className="chat-empty-actions">
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-primary aegis-btn-compact"
                    onClick={openNewMessage}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{rooms.length > 0 ? "Nhắn tin mới" : "Bắt đầu trò chuyện"}</span>
                  </button>
                  {rooms.length === 0 && (
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-subtle aegis-btn-compact"
                      onClick={() => {
                        setLeftPane("friends");
                        setFriendTab(2);
                      }}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Tìm bạn bè</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="chat-scroll-area" ref={chatScrollRef} onScroll={handleChatScroll}>
              {selectedRoom && (
                <div className="room-intro">
                  {isGroupRoom ? (
                    renderGroupAvatar(56, 10.5, false)
                  ) : (
                    <button
                      type="button"
                      className={`aegis-avatar ${avatarToneClass(selectedRoom?.peerUserId || roomDisplayName || selectedRoom?.id)}`}
                      style={{ width: 52, height: 52, fontSize: 17, border: "none", cursor: "pointer" }}
                      title="Xem hồ sơ người dùng"
                      onClick={openDirectPeerProfile}
                    >
                      {renderAvatarContent(
                        selectedRoom?.peerUserId,
                        roomDisplayName,
                        selectedRoom?.avatarObjectKey ||
                          (selectedRoom?.peerUserId ? userDirectory[selectedRoom.peerUserId]?.avatarObjectKey : null)
                      )}
                    </button>
                  )}
                  <div className="font-bold text-[15px]">{roomDisplayName}</div>
                  {!isGroupRoom && (
                    <div className="flex flex-col items-center gap-1.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                      <div>
                        {isRequestRoom || isDirectStrangerRoom
                          ? "Hai bạn chưa kết bạn trên AegisChat"
                          : "Hai bạn đã kết bạn trên AegisChat"}
                      </div>
                      {isDirectStrangerRoom && !isRequestRoom && selectedRoom?.peerUserId && (
                        <>
                          <div className="text-[11.5px] max-w-sm text-center">
                            Tin nhắn bạn gửi sẽ nằm trong <strong>Tin nhắn chờ</strong> cho đến khi đối phương chấp nhận.
                          </div>
                          <button
                            type="button"
                            className={`aegis-btn aegis-btn-compact mt-0.5 ${
                              sentRequestIds.has(selectedRoom.peerUserId) ? "aegis-btn-subtle" : "aegis-btn-brand-soft"
                            }`}
                            disabled={sentRequestIds.has(selectedRoom.peerUserId)}
                            onClick={() => void handleSendFriendRequest(selectedRoom.peerUserId!, "center")}
                          >
                            {sentRequestIds.has(selectedRoom.peerUserId) ? "Đã gửi lời mời" : "Thêm bạn"}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {messages.map((m, idx) => {
                const mine = m.senderId === user.id;
                const prevMsg = idx > 0 ? messages[idx - 1] : null;
                const isActiveSearchMatch =
                  inChatSearchOpen && Boolean(inChatSearchQuery.trim()) && m.id === activeMatchedMessageId;
                const showTimeDivider =
                  !prevMsg ||
                  new Date(m.createdAt).getTime() - new Date(prevMsg.createdAt).getTime() > 10 * 60 * 1000;
                const senderInfo = userDirectory[m.senderId];
                const senderRealName = mine ? user.displayName : senderInfo?.displayName || "Thành viên";
                const senderLabel = mine
                  ? nicknameByUserId[user.id] || user.displayName
                  : nicknameByUserId[m.senderId] || senderRealName;

                return (
                  <div
                    key={m.id}
                    ref={(el) => {
                      messageNodeRefs.current[m.id] = el;
                    }}
                    className="flex flex-col gap-2"
                  >
                    {showTimeDivider && <div className="time-divider">{formatTimeShort(m.createdAt)}</div>}
                    <div className={`msg-group msg-pop ${mine ? "me" : "them"}`}>
                      {!mine && (
                        <div className={`msg-avatar ${avatarToneClass(m.senderId)}`}>
                          {renderAvatarContent(m.senderId, senderRealName, senderInfo?.avatarObjectKey)}
                        </div>
                      )}
                      <div className="msg-stack">
                        {!mine && isGroupRoom && <span className={`sender-name ${senderToneClass(m.senderId)}`}>{senderLabel}</span>}
                        {m.messageType === "IMAGE" || m.messageType === "VIDEO" ? (
                          isRequestRoom ? (
                            <div className="minor-locked-box">
                              <Shield className="h-4 w-4 shrink-0" />
                              <div>
                                <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
                                  Ảnh/Video từ người lạ đang được ẩn
                                </div>
                                <div>Nội dung trong Tin nhắn đang chờ được ẩn tự động cho đến khi bạn bấm Chấp nhận.</div>
                              </div>
                            </div>
                          ) : m.messageType === "IMAGE" ? (
                            <ImageMessageBubble
                              message={m}
                              viewer={user}
                              onAppealOrReport={(msg, type) => setAppealTarget({ message: msg, type })}
                              onOpenLightbox={(msg) => openMediaLightbox(msg, messages)}
                            />
                          ) : (
                            <VideoMessageBubble
                              message={m}
                              viewer={user}
                              onAppealOrReport={(msg, type) => setAppealTarget({ message: msg, type })}
                              onOpenLightbox={(msg) => openMediaLightbox(msg, messages)}
                            />
                          )
                        ) : (
                          <div
                            className={`bubble ${mine ? "me" : "them"} ${isActiveSearchMatch ? "search-match-active" : ""}`}
                            title={formatTimeShort(m.createdAt)}
                          >
                            <p className="whitespace-pre-wrap">
                              {renderMessageTextWithLinks(
                                m.textContent || "",
                                inChatSearchOpen ? inChatSearchQuery : "",
                                isActiveSearchMatch
                              )}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                    {idx === messages.length - 1 && (mine || isGroupRoom) && (() => {
                      const msgMs = new Date(m.createdAt).getTime();
                      const others = roomMembers.filter(
                        (mb) => mb.userId !== m.senderId && mb.userId !== user.id
                      );
                      const seenBy = others.filter(
                        (mb) => mb.lastReadAt && new Date(mb.lastReadAt).getTime() >= msgMs
                      );
                      const deliveredOnly = others.filter(
                        (mb) =>
                          (!mb.lastReadAt || new Date(mb.lastReadAt).getTime() < msgMs) &&
                          mb.lastDeliveredAt &&
                          new Date(mb.lastDeliveredAt).getTime() >= msgMs
                      );
                      const unseen = others.filter(
                        (mb) =>
                          (!mb.lastReadAt || new Date(mb.lastReadAt).getTime() < msgMs) &&
                          (!mb.lastDeliveredAt || new Date(mb.lastDeliveredAt).getTime() < msgMs)
                      );

                      if (!isGroupRoom) {
                        if (seenBy.length > 0) {
                          return (
                            <div
                              className="msg-receipt-row"
                              title={`Đã xem lúc ${formatTimeShort(seenBy[0].lastReadAt)}`}
                            >
                              <span className={`seen-mini-avatar ${avatarToneClass(seenBy[0].userId)}`}>
                                {renderAvatarContent(
                                  seenBy[0].userId,
                                  seenBy[0].displayName,
                                  seenBy[0].avatarObjectKey
                                )}
                              </span>
                            </div>
                          );
                        }
                        if (deliveredOnly.length > 0) {
                          return (
                            <div className="msg-receipt-row">
                              <CheckCheck className="h-3.5 w-3.5" />
                              <span>Đã nhận</span>
                            </div>
                          );
                        }
                        return (
                          <div className="msg-receipt-row">
                            <Check className="h-3.5 w-3.5" />
                            <span>Đã gửi</span>
                          </div>
                        );
                      }

                      if (!mine && seenBy.length === 0) {
                        return null;
                      }

                      const visibleSeen = seenBy.slice(0, 4);
                      const extraSeen = seenBy.length - visibleSeen.length;
                      const groupLabel =
                        seenBy.length > 0
                          ? seenBy.length <= 2
                            ? `Đã xem bởi ${seenBy
                                .map((mb) => shortSenderName(mb.nickname?.trim() || mb.displayName))
                                .join(", ")}`
                            : `${seenBy.length} người đã xem`
                          : deliveredOnly.length > 0
                            ? `Đã nhận (${deliveredOnly.length})`
                            : "Đã gửi";

                      return (
                        <div className="msg-receipt-wrap" onClick={(e) => e.stopPropagation()}>
                          <div className="msg-receipt-row">
                            <button
                              type="button"
                              className="msg-receipt-trigger"
                              title="Xem chi tiết trạng thái tin nhắn"
                              onClick={() => setReceiptPopoverOpen((v) => !v)}
                            >
                              {seenBy.length > 0 ? (
                                <span className="seen-avatar-stack">
                                  {visibleSeen.map((mb) => (
                                    <span
                                      key={mb.userId}
                                      className={`seen-mini-avatar ${avatarToneClass(mb.userId)}`}
                                    >
                                      {renderAvatarContent(mb.userId, mb.displayName, mb.avatarObjectKey)}
                                    </span>
                                  ))}
                                  {extraSeen > 0 && <span className="seen-mini-more">+{extraSeen}</span>}
                                </span>
                              ) : deliveredOnly.length > 0 ? (
                                <CheckCheck className="h-3.5 w-3.5" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              <span>{groupLabel}</span>
                            </button>
                          </div>

                          {receiptPopoverOpen && (
                            <div className="receipt-popover">
                              {seenBy.length > 0 && (
                                <div className="receipt-pop-section">
                                  <div className="receipt-pop-title">Đã xem ({seenBy.length})</div>
                                  {seenBy.map((mb) => (
                                    <div key={mb.userId} className="receipt-pop-row">
                                      <div className="receipt-pop-user">
                                        <span className={`seen-mini-avatar ${avatarToneClass(mb.userId)}`}>
                                          {renderAvatarContent(mb.userId, mb.displayName, mb.avatarObjectKey)}
                                        </span>
                                        <span className="truncate font-medium">
                                          {mb.nickname?.trim() || mb.displayName}
                                        </span>
                                      </div>
                                      <span className="receipt-pop-time">{formatTimeShort(mb.lastReadAt)}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {deliveredOnly.length > 0 && (
                                <div className="receipt-pop-section">
                                  <div className="receipt-pop-title">Đã nhận ({deliveredOnly.length})</div>
                                  {deliveredOnly.map((mb) => (
                                    <div key={mb.userId} className="receipt-pop-row">
                                      <div className="receipt-pop-user">
                                        <span className={`seen-mini-avatar ${avatarToneClass(mb.userId)}`}>
                                          {renderAvatarContent(mb.userId, mb.displayName, mb.avatarObjectKey)}
                                        </span>
                                        <span className="truncate font-medium">
                                          {mb.nickname?.trim() || mb.displayName}
                                        </span>
                                      </div>
                                      <span className="receipt-pop-time">
                                        {formatTimeShort(mb.lastDeliveredAt)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {unseen.length > 0 && (
                                <div className="receipt-pop-section">
                                  <div className="receipt-pop-title">Chưa nhận ({unseen.length})</div>
                                  {unseen.map((mb) => (
                                    <div key={mb.userId} className="receipt-pop-row">
                                      <div className="receipt-pop-user">
                                        <span className={`seen-mini-avatar ${avatarToneClass(mb.userId)}`}>
                                          {renderAvatarContent(mb.userId, mb.displayName, mb.avatarObjectKey)}
                                        </span>
                                        <span className="truncate" style={{ color: "var(--text-secondary)" }}>
                                          {mb.nickname?.trim() || mb.displayName}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
              {selectedRoom && activeTypersInSelectedRoom.length > 0 && (() => {
                const firstUid = activeTypersInSelectedRoom[0];
                const typerMember = roomMembers.find((mb) => mb.userId === firstUid);
                const typerRealName =
                  typerMember?.displayName || userDirectory[firstUid]?.displayName || "Thành viên";
                const typerAvatar =
                  typerMember?.avatarObjectKey || userDirectory[firstUid]?.avatarObjectKey || null;
                const label =
                  isGroupRoom
                    ? activeTypersInSelectedRoom.length > 1
                      ? `${activeTypersInSelectedRoom.length} người đang soạn tin...`
                      : `${typerMember?.nickname?.trim() || typerRealName} đang soạn tin...`
                    : null;
                return (
                  <div className="msg-group them msg-pop">
                    <div className={`msg-avatar ${avatarToneClass(firstUid)}`}>
                      {renderAvatarContent(firstUid, typerRealName, typerAvatar)}
                    </div>
                    <div className="msg-stack">
                      {label && <span className={`sender-name ${senderToneClass(firstUid)}`}>{label}</span>}
                      <div className="bubble them typing-bubble" aria-label="Đang soạn tin">
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div ref={feedEndRef} />
            </div>
          )}

          {!selectedRoom && !newMsgOpen ? null : isRequestRoom && selectedRoom && !newMsgOpen ? (
            <div className="request-banner">
              <div className="text-[13px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                <strong style={{ color: "var(--text-primary)" }}>{roomDisplayName}</strong> muốn nhắn tin cho bạn. Đối
                phương sẽ không biết bạn đã xem cho đến khi bạn chấp nhận.
              </div>
              <div className="request-banner-actions">
                <button
                  type="button"
                  className="aegis-btn aegis-btn-sm aegis-btn-danger"
                  onClick={() => {
                    if (peerUserForDirect) setBlockedUsers((prev) => [...prev, peerUserForDirect]);
                    void handleMoveRoomFolder(
                      selectedRoom.id,
                      "RESTRICTED",
                      `Đã chặn ${roomDisplayName}.`,
                      "center"
                    );
                  }}
                >
                  Chặn
                </button>
                <button
                  type="button"
                  className="aegis-btn aegis-btn-sm aegis-btn-subtle"
                  onClick={() =>
                    void handleMoveRoomFolder(
                      selectedRoom.id,
                      "RESTRICTED",
                      `Đã chuyển ${roomDisplayName} vào mục hạn chế.`,
                      "center"
                    )
                  }
                >
                  Hạn chế
                </button>
                <button
                  type="button"
                  className="aegis-btn aegis-btn-sm aegis-btn-primary"
                  onClick={() =>
                    void handleMoveRoomFolder(selectedRoom.id, "INBOX", `Đã chấp nhận ${roomDisplayName}.`, "center")
                  }
                >
                  Chấp nhận
                </button>
              </div>
            </div>
          ) : (
            <>
              {newMsgOpen && selectedRecipients.some((r) => !friendUserIds.has(r.id)) && (
                <div
                  className="px-3 py-1.5 text-[11.5px] text-center"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Tin nhắn gửi tới người lạ sẽ vào mục <strong>Tin nhắn chờ</strong> của đối phương.
                </div>
              )}
              {stagedAttachment && (
                <div className="staged-attach-bar">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`file-badge ${
                        stagedAttachment.kind === "media"
                          ? "fb-docx"
                          : stagedAttachment.extLabel === "ZIP"
                            ? "fb-zip"
                            : "fb-pdf"
                      }`}
                    >
                      {stagedAttachment.extLabel}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-[12.5px] truncate">{stagedAttachment.name}</div>
                      <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                        {stagedAttachment.meta}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-circle"
                    style={{ width: 28, height: 28 }}
                    title="Bỏ đính kèm"
                    onClick={() => setStagedAttachment(null)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={(e) => void handleSendText(e)} className="floating-composer">
                {!newMsgOpen && showScrollDown && (
                  <button
                    type="button"
                    className="scroll-down-btn"
                    title="Cuộn xuống tin mới nhất"
                    onClick={() => {
                      feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
                      setShowScrollDown(false);
                    }}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                )}

                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => void handleMediaFilePicked(e)}
                />
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.zip"
                  className="hidden"
                  onChange={handleDocFilePicked}
                />

                <div className={`attach-menu ${attachMenuOpen ? "open" : ""}`} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="attach-item"
                    disabled={mediaDisabled}
                    onClick={() => mediaInputRef.current?.click()}
                  >
                    <span
                      className="icon-circle"
                      style={{ width: 30, height: 30, background: "var(--brand-tint)", color: "var(--brand)" }}
                    >
                      <ImageIcon className="h-4 w-4" />
                    </span>
                    <span>Ảnh hoặc Video</span>
                  </button>
                  <button
                    type="button"
                    className="attach-item"
                    onClick={() => docInputRef.current?.click()}
                  >
                    <span className="icon-circle" style={{ width: 30, height: 30, background: "#DBEAFE", color: "#2563EB" }}>
                      <FileText className="h-4 w-4" />
                    </span>
                    <span>Tài liệu</span>
                  </button>
                </div>

                <div className="composer-dock">
                  <button
                    type="button"
                    className="icon-circle"
                    style={{ width: 34, height: 34 }}
                    disabled={(!selectedRoom && !newMsgOpen) || mediaDisabled}
                    title={mediaDisabled ? "Đang tạm hạn chế gửi media" : "Đính kèm tệp"}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAttachMenuOpen((v) => !v);
                    }}
                  >
                    <Paperclip className="h-[17px] w-[17px]" />
                  </button>
                  <input
                    type="text"
                    placeholder={mediaDisabled ? "Chỉ nhắn chữ (đang hạn chế media)..." : "Tin nhắn..."}
                    value={text}
                    onChange={(e) => handleComposerTextChange(e.target.value)}
                    disabled={!selectedRoom && !newMsgOpen}
                  />
                </div>

                <button
                  type="submit"
                  className="send-fab"
                  title="Gửi tin nhắn"
                  disabled={sending || (!selectedRoom && !newMsgOpen) || (!text.trim() && !stagedAttachment)}
                >
                  <Send className="h-[18px] w-[18px]" />
                </button>
              </form>
            </>
          )}
        </div>
      </main>

      {/* ==================== ĐẢO PHẢI (320px Group Info vs User Info) ==================== */}
      <div
        className={`right-island-backdrop ${rightOpen && selectedRoom && !newMsgOpen && isNarrow ? "open" : ""}`}
        onClick={() => setRightOpen(false)}
      />
      <aside className={`right-island ${!rightOpen || !selectedRoom || newMsgOpen ? "closed" : ""}`}>
        <div className={`right-pane-base ${rightCustomizeOpen ? "covered" : ""}`}>
          <div className="right-head">
            <div className="flex items-center gap-2.5">
              <button type="button" className="icon-circle" style={{ width: 30, height: 30 }} onClick={() => setRightOpen(false)}>
                <X className="h-4 w-4" />
              </button>
              <span className="font-bold text-[15px]">
                {isGroupRoom ? "Thông tin nhóm" : "Thông tin người dùng"}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                className="icon-circle"
                style={{ width: 30, height: 30 }}
                title="Tùy chỉnh đoạn chat"
                onClick={() => {
                  setRightUserMenuOpen(false);
                  setRightCustomizeOpen(true);
                }}
              >
                <Pencil className="h-4 w-4" />
              </button>
              {!isGroupRoom && selectedRoom && (
                <div className="member-menu-wrap" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="icon-circle"
                    style={{ width: 30, height: 30 }}
                    title="Tùy chọn khác"
                    onClick={() => setRightUserMenuOpen((v) => !v)}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                  {rightUserMenuOpen && (
                    <div className="member-menu-pop">
                      <button
                        type="button"
                        className="member-menu-item"
                        onClick={openDirectPeerProfile}
                      >
                        <UserIcon className="h-4 w-4" />
                        <span>Xem hồ sơ</span>
                      </button>
                      <button
                        type="button"
                        className="member-menu-item"
                        onClick={() => {
                          setRightUserMenuOpen(false);
                          void handleMoveRoomFolder(selectedRoom.id, "RESTRICTED", "Đã hạn chế tài khoản này.", "right");
                        }}
                      >
                        <ShieldOff className="h-4 w-4" />
                        <span>Hạn chế tài khoản</span>
                      </button>
                      {peerUserForDirect && friendUserIds.has(peerUserForDirect.id) && (
                        <button
                          type="button"
                          className="member-menu-item"
                          onClick={() => {
                            setRightUserMenuOpen(false);
                            setConfirmAction({
                              kind: "unfriend",
                              targetId: peerUserForDirect.id,
                              targetName: roomDisplayName
                            });
                          }}
                        >
                          <UserX className="h-4 w-4" />
                          <span>Hủy kết bạn</span>
                        </button>
                      )}
                      <div className="member-menu-divider" />
                      <button
                        type="button"
                        className="member-menu-item danger"
                        onClick={() => {
                          setRightUserMenuOpen(false);
                          setConfirmAction({
                            kind: "block",
                            targetId: peerUserForDirect?.id || selectedRoom.peerUserId || undefined,
                            targetName: roomDisplayName
                          });
                        }}
                      >
                        <Ban className="h-4 w-4" />
                        <span>Chặn người dùng</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {renderNoticeBanner(rightNotice, "zone-notice right-zone-notice", () => clearZoneNotice("right"))}

          <div
            className={`right-profile ${!isGroupRoom && selectedRoom ? "right-profile-clickable" : ""}`}
            title={!isGroupRoom && selectedRoom ? "Xem hồ sơ người dùng" : undefined}
            onClick={() => {
              if (!isGroupRoom && selectedRoom) {
                openDirectPeerProfile();
              }
            }}
          >
            {isGroupRoom ? (
              renderGroupAvatar(74, 14, false)
            ) : (
              <div className={`aegis-avatar ${avatarToneClass(selectedRoom?.peerUserId || roomDisplayName || selectedRoom?.id)}`} style={{ width: 74, height: 74, fontSize: 22 }}>
                {renderAvatarContent(
                  selectedRoom?.peerUserId,
                  roomDisplayName,
                  selectedRoom?.avatarObjectKey ||
                    (selectedRoom?.peerUserId ? userDirectory[selectedRoom.peerUserId]?.avatarObjectKey : null)
                )}
                {isUserOnline(selectedRoom?.peerUserId) && <span className="online-dot" />}
              </div>
            )}
            <div>
              <div className="font-bold text-base">{roomDisplayName}</div>
              {(() => {
                const rightSub = isGroupRoom ? groupMemberSummary : formatPresenceText(selectedRoom?.peerUserId);
                return rightSub ? (
                  <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    {rightSub}
                  </div>
                ) : null;
              })()}
              {!isGroupRoom && selectedRoom && (
                <div className="right-profile-hint mt-1">Xem hồ sơ</div>
              )}
            </div>
          </div>

          <div className="right-action-grid">
            <button
              type="button"
              className="right-action-box"
              style={roomMuted ? { color: "var(--brand)" } : undefined}
              onClick={() => {
                if (!selectedRoom) return;
                void handleToggleMuteRoom({ ...selectedRoom, isMuted: roomMuted }, "right");
              }}
            >
              {roomMuted ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
              <span>{roomMuted ? "Đã tắt" : "Thông báo"}</span>
            </button>
            <button
              type="button"
              className="right-action-box"
              onClick={() => {
                setInChatSearchOpen(true);
                if (isNarrow) setRightOpen(false);
              }}
            >
              <Search className="h-4 w-4" />
              <span>Tìm kiếm</span>
            </button>
            {isGroupRoom ? (
              <button
                type="button"
                className="right-action-box"
                onClick={() =>
                  selectedRoom &&
                  setConfirmAction({
                    kind: "leave",
                    targetName: roomDisplayName
                  })
                }
              >
                <LogOut className="h-4 w-4" />
                <span>Rời nhóm</span>
              </button>
            ) : (
              <button
                type="button"
                className="right-action-box"
                onClick={() =>
                  selectedRoom &&
                  void handleMoveRoomFolder(selectedRoom.id, "ARCHIVED", "Đã lưu trữ đoạn chat.", "right")
                }
              >
                <Archive className="h-4 w-4" />
                <span>Lưu trữ</span>
              </button>
            )}
          </div>

          <div className="tg-tabs right-tabs">
            {isGroupRoom && (
              <button
                type="button"
                className={`tg-tab ${rightTabIdx === 0 ? "active" : ""}`}
                onClick={() => setRightTabIdx(0)}
              >
                Thành viên
              </button>
            )}
            <button
              type="button"
              className={`tg-tab ${rightTabIdx === (isGroupRoom ? 1 : 0) ? "active" : ""}`}
              onClick={() => setRightTabIdx(isGroupRoom ? 1 : 0)}
            >
              Phương tiện
            </button>
            <button
              type="button"
              className={`tg-tab ${rightTabIdx === (isGroupRoom ? 2 : 1) ? "active" : ""}`}
              onClick={() => setRightTabIdx(isGroupRoom ? 2 : 1)}
            >
              Tệp
            </button>
            <button
              type="button"
              className={`tg-tab ${rightTabIdx === (isGroupRoom ? 3 : 2) ? "active" : ""}`}
              onClick={() => setRightTabIdx(isGroupRoom ? 3 : 2)}
            >
              Liên kết
            </button>
          </div>

          <div className="tab-slider-viewport">
            <div className="tab-slider-track" style={{ transform: `translateX(-${rightTabIdx * 100}%)` }}>
              {isGroupRoom && (
                <div className="tab-slide" style={{ paddingBottom: 72 }}>
                  {roomMembersList.map((mb) => {
                    const isSelf = mb.id === user.id;
                    const isFriend = isSelf || friendUserIds.has(mb.id);
                    const alreadySent = sentRequestIds.has(mb.id);
                    const cleanName = mb.displayName.replace(/\s*\(Bạn\)\s*$/, "");
                    const memberAvatarKey =
                      mb.avatarObjectKey || (isSelf ? user.avatarObjectKey : userDirectory[mb.id]?.avatarObjectKey);
                    const openProfile = () => {
                      if (isSelf) return;
                      setOpenMemberMenuId(null);
                      setProfileMember({
                        id: mb.id,
                        displayName: cleanName,
                        username: mb.username,
                        avatarObjectKey: memberAvatarKey,
                        isOwner: mb.isOwner
                      });
                    };
                    return (
                      <div key={mb.id} className="member-row">
                        <button
                          type="button"
                          className="member-row-clickable"
                          style={isSelf ? { cursor: "default" } : undefined}
                          onClick={openProfile}
                        >
                          <div className={`aegis-avatar ${avatarToneClass(mb.id)}`} style={{ width: 36, height: 36, fontSize: 12 }}>
                            {renderAvatarContent(mb.id, mb.displayName, memberAvatarKey)}
                            {isUserOnline(mb.id) && <span className="online-dot" />}
                          </div>
                          <div className="min-w-0">
                            <div className="member-name-label font-semibold text-[13px] truncate">
                              {mb.nickname ? (isSelf ? `${mb.nickname} (Bạn)` : mb.nickname) : mb.displayName}
                            </div>
                            <div className="text-[11.5px] truncate" style={{ color: "var(--text-secondary)" }}>
                              {mb.nickname ? cleanName : mb.isOwner ? "Trưởng phòng" : "Thành viên"}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          {mb.isOwner && <span className="owner-pill">Chủ phòng</span>}
                          {!isSelf && (
                            <div className="member-menu-wrap" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                className="icon-circle"
                                style={{ width: 28, height: 28 }}
                                title="Thao tác thành viên"
                                onClick={() => setOpenMemberMenuId((cur) => (cur === mb.id ? null : mb.id))}
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                              {openMemberMenuId === mb.id && (
                                <div className="member-menu-pop">
                                  <button type="button" className="member-menu-item" onClick={openProfile}>
                                    <UserIcon className="h-4 w-4" />
                                    <span>Xem hồ sơ</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="member-menu-item"
                                    onClick={() => {
                                      setOpenMemberMenuId(null);
                                      void handleOpenChatWithPeer(mb.id, userDirectory[mb.id] || {
                                        id: mb.id,
                                        username: mb.username,
                                        displayName: cleanName,
                                        avatarObjectKey: memberAvatarKey,
                                        accountType: "ADULT"
                                      });
                                    }}
                                  >
                                    <MessageSquare className="h-4 w-4" />
                                    <span>Nhắn tin riêng</span>
                                  </button>
                                  {!isFriend ? (
                                    <button
                                      type="button"
                                      className="member-menu-item"
                                      disabled={alreadySent}
                                      onClick={() => {
                                        setOpenMemberMenuId(null);
                                        void handleSendFriendRequest(mb.id, "right");
                                      }}
                                    >
                                      <UserPlus className="h-4 w-4" />
                                      <span>{alreadySent ? "Đã gửi lời mời kết bạn" : "Kết bạn"}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="member-menu-item"
                                      onClick={() => {
                                        setOpenMemberMenuId(null);
                                        setConfirmAction({
                                          kind: "unfriend",
                                          targetId: mb.id,
                                          targetName: cleanName
                                        });
                                      }}
                                    >
                                      <UserX className="h-4 w-4" />
                                      <span>Hủy kết bạn</span>
                                    </button>
                                  )}
                                  {isCurrentUserGroupOwner && (
                                    <>
                                      <div className="member-menu-divider" />
                                      <button
                                        type="button"
                                        className="member-menu-item"
                                        onClick={() => {
                                          setOpenMemberMenuId(null);
                                          setConfirmAction({
                                            kind: "transfer",
                                            targetId: mb.id,
                                            targetName: cleanName
                                          });
                                        }}
                                      >
                                        <Crown className="h-4 w-4" style={{ color: "#F59E0B" }} />
                                        <span>Chuyển quyền Trưởng phòng</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="member-menu-item danger"
                                        onClick={() => {
                                          setOpenMemberMenuId(null);
                                          setConfirmAction({
                                            kind: "kick",
                                            targetId: mb.id,
                                            targetName: cleanName
                                          });
                                        }}
                                      >
                                        <UserMinus className="h-4 w-4" />
                                        <span>Mời ra khỏi nhóm</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Phương tiện SAFE */}
              <div className="tab-slide">
                <div className="media-chips">
                  {(
                    [
                      ["all", "Tất cả"],
                      ["image", "Ảnh"],
                      ["video", "Video"]
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      className={`media-chip ${mediaKindFilter === k ? "active" : ""}`}
                      onClick={() => setMediaKindFilter(k)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {groupedMediaByMonth.length === 0 ? (
                  <p className="py-6 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                    Chưa có phương tiện an toàn nào.
                  </p>
                ) : (
                  groupedMediaByMonth.map(([month, items]) => (
                    <div key={month} className="mb-3">
                      <div className="month-label">{month}</div>
                      <div className="media-grid-3">
                        {items.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            className="media-tile"
                            title={m.messageType === "VIDEO" ? "Xem video phóng to" : "Xem ảnh phóng to"}
                            onClick={() => openMediaLightbox(m, safeMediaItems)}
                          >
                            {m.messageType === "IMAGE" && m.mediaUrl ? (
                              <img src={m.mediaUrl} alt="Ảnh an toàn" className="h-full w-full object-cover" />
                            ) : (
                              <div className="h-full w-full flex items-center justify-center bg-slate-900 text-white">
                                <Video className="h-5 w-5" />
                                {m.mediaPayload?.duration_seconds && (
                                  <span className="video-dur">
                                    0:{String(Math.floor(m.mediaPayload.duration_seconds)).padStart(2, "0")}
                                  </span>
                                )}
                              </div>
                            )}
                            <span className="media-tile-hover" aria-hidden="true">
                              <Maximize2 className="h-4 w-4" />
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Tệp */}
              <div className="tab-slide">
                <p className="py-8 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                  Chưa có tệp tài liệu chia sẻ trong phòng.
                </p>
              </div>

              {/* Liên kết */}
              <div className="tab-slide">
                {sharedLinksByMonth.length === 0 ? (
                  <p className="py-8 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                    Chưa có liên kết nào được trích xuất.
                  </p>
                ) : (
                  sharedLinksByMonth.map(([month, links]) => (
                    <div key={month} className="mb-3">
                      <div className="month-label">{month}</div>
                      {links.map((lnk, idx) => {
                        const safeHref = toSafeHttpUrl(lnk.startsWith("http") ? lnk : `https://${lnk}`);
                        if (!safeHref) return null;
                        const cleanHost = lnk.replace(/^https?:\/\//, "").split("/")[0] || "L";
                        return (
                          <a
                            key={`${lnk}-${idx}`}
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="link-row link-row-anchor"
                            title="Mở liên kết trong tab mới"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="link-icon">{cleanHost[0]?.toUpperCase() || <Link2 className="h-4 w-4" />}</span>
                              <div className="min-w-0">
                                <div className="font-semibold text-[12.5px] truncate">{cleanHost}</div>
                                <div className="truncate text-[11px]" style={{ color: "var(--brand)" }}>
                                  {lnk}
                                </div>
                              </div>
                            </div>
                            <span
                              className="icon-circle shrink-0"
                              style={{ width: 30, height: 30 }}
                              aria-hidden="true"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </span>
                          </a>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {isGroupRoom && rightTabIdx === 0 && (
            <button
              type="button"
              className="tg-fab"
              style={{ width: 44, height: 44 }}
              title="Thêm thành viên vào nhóm"
              onClick={() => {
                setAddMemberFilter("");
                setSelectedNewMembers([]);
                setRightAddMemberOpen(true);
              }}
            >
              <UserPlus className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>

        {/* Ngăn kéo Thêm thành viên vào nhóm */}
        <div className={`right-pane-sub ${rightAddMemberOpen ? "active" : ""}`}>
          <div className="right-head">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="icon-circle"
                style={{ width: 30, height: 30 }}
                onClick={() => setRightAddMemberOpen(false)}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-bold text-[15px]">Thêm thành viên</span>
            </div>
          </div>

          <div className="px-3 pt-2.5 pb-2 border-b shrink-0">
            <div className="search-pill">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <input
                type="text"
                placeholder="Tìm bạn bè theo tên hoặc @username..."
                value={addMemberFilter}
                onChange={(e) => setAddMemberFilter(e.target.value)}
              />
            </div>
            {selectedNewMembers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {selectedNewMembers.map((uid) => {
                  const u = userDirectory[uid] || defaultFriendCandidates.find((f) => f.id === uid);
                  return (
                    <span key={uid} className="recipient-chip">
                      {u?.displayName || "Bạn bè"}
                      <button
                        type="button"
                        title="Bỏ chọn"
                        onClick={() => setSelectedNewMembers((prev) => prev.filter((id) => id !== uid))}
                      >
                        &times;
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="right-scroll flex-1">
            {addableFriends.length === 0 ? (
              <div className="py-8 px-3 text-center space-y-2.5">
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {addMemberFilter.trim()
                    ? "Không tìm thấy bạn bè phù hợp."
                    : "Tất cả bạn bè của bạn đều đã ở trong nhóm này."}
                </p>
                {!addMemberFilter.trim() && (
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-compact aegis-btn-brand-soft"
                    onClick={() => {
                      setRightAddMemberOpen(false);
                      openLeftPane("friends");
                      setFriendTab(2);
                    }}
                  >
                    Tìm bạn mới
                  </button>
                )}
              </div>
            ) : (
              addableFriends.map((u) => {
                const picked = selectedNewMembers.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    className="contact-row"
                    style={picked ? { background: "var(--brand-tint)" } : undefined}
                    onClick={() =>
                      setSelectedNewMembers((prev) =>
                        prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                      )
                    }
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={`aegis-avatar ${avatarToneClass(u.id)}`} style={{ width: 36, height: 36, fontSize: 12 }}>
                        {renderAvatarContent(u.id, u.displayName, u.avatarObjectKey)}
                      </span>
                      <span className="min-w-0 text-left">
                        <div className="font-semibold text-[13px] truncate">{u.displayName}</div>
                        <div className="text-[11px] mono truncate" style={{ color: "var(--text-secondary)" }}>
                          @{u.username}
                        </div>
                      </span>
                    </span>
                    {picked && <Check className="h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />}
                  </button>
                );
              })
            )}
          </div>

          <div className="p-3 border-t shrink-0">
            <button
              type="button"
              className="aegis-btn aegis-btn-primary w-full"
              style={{ height: 36 }}
              disabled={selectedNewMembers.length === 0 || addingMembers}
              onClick={() => void handleConfirmAddMembers()}
            >
              {addingMembers
                ? "Đang thêm..."
                : `Thêm vào nhóm (${selectedNewMembers.length})`}
            </button>
          </div>
        </div>

        {/* Ngăn kéo Hồ sơ người dùng */}
        <div className={`right-pane-sub ${profileMember ? "active" : ""}`}>
          <div className="right-head">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="icon-circle"
                style={{ width: 30, height: 30 }}
                onClick={() => setProfileMember(null)}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-bold text-[15px]">Hồ sơ người dùng</span>
            </div>
          </div>

          {profileMember && (() => {
            const pIsFriend = friendUserIds.has(profileMember.id);
            const pAlreadySent = sentRequestIds.has(profileMember.id);
            const inDirectWithPeer = !isGroupRoom && selectedRoom?.peerUserId === profileMember.id;
            const hasRealAvatar = Boolean(profileMember.avatarObjectKey);
            return (
              <div className="right-scroll p-3 space-y-3">
                <div className="right-profile" style={{ paddingTop: 12, paddingBottom: 8 }}>
                  <div
                    className={`aegis-avatar ${avatarToneClass(profileMember.id)}`}
                    style={{ width: 74, height: 74, fontSize: 22, cursor: hasRealAvatar ? "zoom-in" : "default" }}
                    title={hasRealAvatar ? "Xem ảnh đại diện" : undefined}
                    onClick={() => {
                      if (hasRealAvatar) {
                        setAvatarLightboxUrl(getUserAvatarUrl(profileMember.id, profileMember.avatarObjectKey));
                      }
                    }}
                  >
                    {renderAvatarContent(
                      profileMember.id,
                      profileMember.displayName,
                      profileMember.avatarObjectKey
                    )}
                    {isUserOnline(profileMember.id) && <span className="online-dot" />}
                  </div>
                  <div className="text-center">
                    <div className="font-bold text-base">{profileMember.displayName}</div>
                    {profileMember.id !== user.id && (() => {
                      const presenceLabel = formatPresenceText(profileMember.id);
                      return presenceLabel ? (
                        <div className="text-[11.5px] mt-0.5" style={{ color: isUserOnline(profileMember.id) ? "var(--safe)" : "var(--text-secondary)" }}>
                          {presenceLabel}
                        </div>
                      ) : null;
                    })()}
                    <div className="inline-flex items-center gap-1 mt-0.5">
                      <span className="text-xs mono" style={{ color: "var(--text-secondary)" }}>
                        @{profileMember.username}
                      </span>
                      <button
                        type="button"
                        className="icon-circle"
                        style={{ width: 22, height: 22 }}
                        title="Sao chép @username"
                        onClick={() => {
                          void navigator.clipboard?.writeText(`@${profileMember.username}`).catch(() => undefined);
                          showZoneNotice("right", `Đã sao chép @${profileMember.username}.`, "info");
                        }}
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {profileMember.isOwner && <span className="owner-pill">Chủ phòng</span>}
                    <span className={`aegis-badge ${pIsFriend ? "badge-safe" : "badge-neutral"}`}>
                      {pIsFriend ? "Bạn bè trên AegisChat" : pAlreadySent ? "Đã gửi lời mời kết bạn" : "Chưa kết bạn"}
                    </span>
                  </div>
                </div>

                <div className="drawer-card space-y-2">
                  {!inDirectWithPeer && (
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-primary w-full"
                      style={{ height: 36 }}
                      onClick={() => {
                        const target = profileMember;
                        setProfileMember(null);
                        void handleOpenChatWithPeer(target.id, {
                          id: target.id,
                          username: target.username,
                          displayName: target.displayName,
                          avatarObjectKey: target.avatarObjectKey,
                          accountType: "ADULT"
                        });
                      }}
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>Nhắn tin riêng</span>
                    </button>
                  )}

                  {!pIsFriend ? (
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-brand-soft w-full"
                      style={{ height: 34 }}
                      disabled={pAlreadySent}
                      onClick={() => void handleSendFriendRequest(profileMember.id, "right")}
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>{pAlreadySent ? "Đã gửi lời mời kết bạn" : "Thêm bạn"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-subtle w-full"
                      style={{ height: 34 }}
                      onClick={() =>
                        setConfirmAction({
                          kind: "unfriend",
                          targetId: profileMember.id,
                          targetName: profileMember.displayName
                        })
                      }
                    >
                      <UserX className="h-4 w-4" />
                      <span>Hủy kết bạn</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="aegis-btn aegis-btn-subtle w-full"
                    style={{ height: 34, color: "var(--danger)" }}
                    onClick={() =>
                      setConfirmAction({
                        kind: "block",
                        targetId: profileMember.id,
                        targetName: profileMember.displayName
                      })
                    }
                  >
                    <Ban className="h-4 w-4" />
                    <span>Chặn</span>
                  </button>
                </div>

                <div className="drawer-card space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--text-secondary)" }}>
                    <Users className="h-3.5 w-3.5" />
                    <span>Nhóm chung ({mutualGroups.length})</span>
                  </div>
                  {loadingMutualGroups ? (
                    <p className="text-xs py-1" style={{ color: "var(--text-secondary)" }}>
                      Đang tải nhóm chung...
                    </p>
                  ) : mutualGroups.length === 0 ? (
                    <p className="text-xs py-1" style={{ color: "var(--text-secondary)" }}>
                      Hai bạn chưa có nhóm chung nào.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {mutualGroups.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          className="mutual-group-row"
                          onClick={() => {
                            setProfileMember(null);
                            handleSelectRoom(g, "INBOX");
                          }}
                        >
                          {renderGroupAvatar(34, 6.5, false, g)}
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-[13px] truncate">{g.name || "Nhóm"}</div>
                            <div className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
                              {formatRoomSubtitle(g)}
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0" style={{ color: "var(--text-secondary)" }} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {isCurrentUserGroupOwner && profileMember.id !== user.id && (
                  <div className="drawer-card space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
                      Quản lý trong nhóm
                    </div>
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-subtle w-full"
                      style={{ height: 34 }}
                      onClick={() =>
                        setConfirmAction({
                          kind: "transfer",
                          targetId: profileMember.id,
                          targetName: profileMember.displayName
                        })
                      }
                    >
                      <Crown className="h-4 w-4" style={{ color: "#F59E0B" }} />
                      <span>Chuyển quyền Trưởng phòng</span>
                    </button>
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-danger-soft w-full"
                      style={{ height: 34 }}
                      onClick={() =>
                        setConfirmAction({
                          kind: "kick",
                          targetId: profileMember.id,
                          targetName: profileMember.displayName
                        })
                      }
                    >
                      <UserMinus className="h-4 w-4" />
                      <span>Mời ra khỏi nhóm</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Ngăn kéo Tùy chỉnh đoạn chat */}
        <div className={`right-pane-sub ${rightCustomizeOpen ? "active" : ""}`}>
          <div className="right-head">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="icon-circle"
                style={{ width: 30, height: 30 }}
                onClick={() => setRightCustomizeOpen(false)}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-bold text-[15px]">Tùy chỉnh đoạn chat</span>
            </div>
          </div>
          {renderNoticeBanner(rightNotice, "zone-notice right-zone-notice", () => clearZoneNotice("right"))}
          <div className="right-scroll">
            {isGroupRoom && selectedRoom && (
              <>
                <input
                  ref={roomAvatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleRoomAvatarSelected(e)}
                />
                <button
                  type="button"
                  className="cust-item"
                  onClick={() => {
                    setRenameRoomInput(selectedRoom.name || "");
                    setRenameRoomOpen((v) => !v);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                  <span>Đổi tên đoạn chat</span>
                </button>
                {renameRoomOpen && (
                  <div className="px-3 pb-2.5 flex items-center gap-1.5">
                    <input
                      type="text"
                      className="field-input flex-1"
                      style={{ marginBottom: 0, height: 32, fontSize: 12.5 }}
                      placeholder="Nhập tên nhóm mới..."
                      value={renameRoomInput}
                      maxLength={80}
                      onChange={(e) => setRenameRoomInput(e.target.value)}
                    />
                    <button
                      type="button"
                      className="aegis-btn aegis-btn-compact aegis-btn-primary shrink-0"
                      disabled={savingRoomName}
                      onClick={() => void handleSaveRoomName()}
                    >
                      {savingRoomName ? "..." : "Lưu"}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  className="cust-item"
                  disabled={uploadingRoomAvatar}
                  onClick={() => roomAvatarInputRef.current?.click()}
                >
                  <ImageIcon className="h-4 w-4" />
                  <span>{uploadingRoomAvatar ? "Đang duyệt ảnh nhóm..." : "Thay đổi ảnh nhóm"}</span>
                </button>
                {selectedRoom.avatarObjectKey && (
                  <button
                    type="button"
                    className="cust-item"
                    style={{ color: "var(--danger)" }}
                    disabled={uploadingRoomAvatar}
                    onClick={() => void handleDeleteRoomAvatar()}
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Xóa ảnh nhóm</span>
                  </button>
                )}
              </>
            )}
            <div className="cust-item" style={{ cursor: "default" }}>
              <Sliders className="h-4 w-4" />
              <span>Đổi chủ đề (Nền &amp; Đoạn chat)</span>
            </div>
            <div className="theme-dots" style={{ paddingLeft: 32 }}>
              {THEME_PRESETS.map((p) => (
                <button
                  key={p.color}
                  type="button"
                  className={`theme-dot ${roomTheme === p.color ? "active" : ""}`}
                  style={{ background: p.color }}
                  title={p.label}
                  onClick={() => void handleApplyRoomTheme(p, "right")}
                />
              ))}
            </div>
            <button
              type="button"
              className="cust-item"
              onClick={() => {
                const next = !nicknamesOpen;
                setNicknamesOpen(next);
                if (next) {
                  const drafts: Record<string, string> = {};
                  roomMembers.forEach((m) => {
                    drafts[m.userId] = m.nickname || "";
                  });
                  setNicknameDrafts(drafts);
                }
              }}
            >
              <UserIcon className="h-4 w-4" />
              <span>Chỉnh sửa biệt danh</span>
            </button>
            {nicknamesOpen && (
              <div className="px-3 pb-3 space-y-2">
                {roomMembers.length === 0 ? (
                  <p className="text-xs py-2" style={{ color: "var(--text-secondary)" }}>
                    Chưa tải được danh sách thành viên.
                  </p>
                ) : (
                  roomMembers.map((m) => (
                    <div key={m.userId} className="drawer-card p-2 space-y-1.5" style={{ marginBottom: 0 }}>
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={`aegis-avatar ${avatarToneClass(m.userId)}`} style={{ width: 26, height: 26, fontSize: 10 }}>
                          {renderAvatarContent(m.userId, m.displayName, m.avatarObjectKey)}
                        </div>
                        <span className="text-xs font-semibold truncate">{m.displayName}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          className="field-input flex-1"
                          style={{ marginBottom: 0, height: 30, fontSize: 12 }}
                          placeholder="Đặt biệt danh (để trống để xóa)"
                          maxLength={40}
                          value={nicknameDrafts[m.userId] ?? ""}
                          onChange={(e) =>
                            setNicknameDrafts((prev) => ({ ...prev, [m.userId]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="aegis-btn aegis-btn-compact aegis-btn-primary shrink-0"
                          style={{ height: 30 }}
                          disabled={savingNicknameId === m.userId}
                          onClick={() => void handleSaveNickname(m.userId)}
                        >
                          {savingNicknameId === m.userId ? "..." : "Lưu"}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* ==================== MENU ☰ (Spring Pop Telegram Web K) ==================== */}
      <div className={`popover-menu ${menuOpen ? "open" : ""}`} onClick={(e) => e.stopPropagation()}>
        <div
          onClick={() => openLeftPane("settings")}
          className="flex items-center gap-2.5 p-2.5 border-b mb-1 cursor-pointer rounded-lg hover:bg-[var(--surface)]"
        >
          <div className={`aegis-avatar ${avatarToneClass(user.id)}`} style={{ width: 38, height: 38 }}>
            {renderAvatarContent(user.id, user.displayName, user.avatarObjectKey)}
            <span className="online-dot" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-[13.5px] truncate">{user.displayName}</div>
            <div className="text-[11px] mono truncate" style={{ color: "var(--text-secondary)" }}>
              @{user.username}
            </div>
          </div>
        </div>

        <button
          type="button"
          data-tour="menu-friends"
          className="popover-item"
          onClick={() => openLeftPane("friends")}
        >
          <span className="popover-left">
            <Users className="h-4 w-4" />
            <span>Bạn bè &amp; Lời mời</span>
          </span>
          {incomingReqs.length > 0 && <span className="pill-count">{incomingReqs.length}</span>}
        </button>
        <button
          type="button"
          data-tour="menu-requests"
          className="popover-item"
          onClick={() => void openFolder("REQUEST")}
        >
          <span className="popover-left">
            <MessageSquare className="h-4 w-4" />
            <span>Tin nhắn đang chờ</span>
          </span>
          {requestRooms.length > 0 && <span className="pill-count">{requestRooms.length}</span>}
        </button>
        <button type="button" className="popover-item" onClick={() => void openFolder("ARCHIVED")}>
          <span className="popover-left">
            <Archive className="h-4 w-4" />
            <span>Đoạn chat đã lưu trữ</span>
          </span>
          {archivedRooms.length > 0 && <span className="pill-count muted">{archivedRooms.length}</span>}
        </button>
        <div className="popover-divider" />
        <button
          type="button"
          data-tour="menu-settings"
          className="popover-item"
          onClick={() => openLeftPane("settings")}
        >
          <span className="popover-left">
            <Shield className="h-4 w-4" />
            <span>Cài đặt</span>
          </span>
        </button>
        <button
          type="button"
          className="popover-item"
          onClick={() => {
            setMenuOpen(false);
            setLeftPane("chats");
            setMobileChatOpen(false);
            setOnboardingOpen(true);
          }}
        >
          <span className="popover-left">
            <BookOpen className="h-4 w-4" />
            <span>Hướng dẫn sử dụng</span>
          </span>
        </button>
        {isAdminRole && (
          <button
            type="button"
            className="popover-item"
            onClick={() => {
              setMenuOpen(false);
              setPortalOpen(true);
            }}
          >
            <span className="popover-left">
              <LayoutDashboard className="h-4 w-4" />
              <span>Quản trị hệ thống</span>
            </span>
            {adminPendingCount > 0 && <span className="pill-count muted">{adminPendingCount}</span>}
          </button>
        )}
        <div className="popover-divider" />
        <div className="popover-item" onClick={onToggleDark}>
          <span className="popover-left">
            <Moon className="h-4 w-4" />
            <span>Chế độ tối</span>
          </span>
          <span className={`switch-btn ${darkMode ? "on" : ""}`} style={{ transform: "scale(0.8)" }}>
            <span className="switch-knob" />
          </span>
        </div>
        <button type="button" className="popover-item" style={{ color: "var(--danger)" }} onClick={handleLogoutClick}>
          <span className="popover-left">
            <LogOut className="h-4 w-4" />
            <span>Đăng xuất</span>
          </span>
        </button>
      </div>

      <AdminPortalOverlay
        open={portalOpen}
        user={user}
        initialTab="review"
        onClose={() => setPortalOpen(false)}
      />

      <OnboardingCarouselModal
        open={onboardingOpen}
        user={user}
        darkMode={darkMode}
        menuOpen={menuOpen}
        leftPane={leftPane}
        onSyncTourState={handleSyncTourState}
        onComplete={handleCompleteOnboarding}
      />

      <AppealModal
        open={appealTarget !== null}
        onOpenChange={(open) => !open && setAppealTarget(null)}
        message={appealTarget?.message ?? null}
        ticketType={appealTarget?.type ?? "FALSE_POSITIVE_APPEAL"}
        onSubmitted={(msg) => showZoneNotice("center", msg, "success")}
      />

      {contextMenu && (
        <div
          className="chat-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {contextMenu.folder === "INBOX" && (
            <button
              type="button"
              className="ctx-menu-item"
              onClick={() => void handleTogglePinRoom(contextMenu.room)}
            >
              {contextMenu.room.pinnedAt ? (
                <PinOff className="h-4 w-4 shrink-0" />
              ) : (
                <Pin className="h-4 w-4 shrink-0" />
              )}
              <span>{contextMenu.room.pinnedAt ? "Bỏ ghim đoạn chat" : "Ghim lên đầu"}</span>
            </button>
          )}
          <button
            type="button"
            className="ctx-menu-item"
            onClick={() => void handleToggleUnreadRoom(contextMenu.room)}
          >
            {isRoomUnread(contextMenu.room) ? (
              <MailOpen className="h-4 w-4 shrink-0" />
            ) : (
              <Mail className="h-4 w-4 shrink-0" />
            )}
            <span>{isRoomUnread(contextMenu.room) ? "Đánh dấu đã đọc" : "Đánh dấu chưa đọc"}</span>
          </button>
          <button
            type="button"
            className="ctx-menu-item"
            onClick={() => void handleToggleMuteRoom(contextMenu.room, "left")}
          >
            {contextMenu.room.isMuted ? (
              <Bell className="h-4 w-4 shrink-0" />
            ) : (
              <BellOff className="h-4 w-4 shrink-0" />
            )}
            <span>{contextMenu.room.isMuted ? "Bật thông báo" : "Tắt thông báo"}</span>
          </button>
          {contextMenu.folder === "INBOX" ? (
            <button
              type="button"
              className="ctx-menu-item"
              onClick={() => {
                const target = contextMenu.room;
                setContextMenu(null);
                void handleMoveRoomFolder(
                  target.id,
                  "ARCHIVED",
                  `Đã lưu trữ "${target.name || "đoạn chat"}".`,
                  "left"
                );
              }}
            >
              <Archive className="h-4 w-4 shrink-0" />
              <span>Lưu trữ đoạn chat</span>
            </button>
          ) : (
            <button
              type="button"
              className="ctx-menu-item"
              onClick={() => {
                const target = contextMenu.room;
                setContextMenu(null);
                void handleMoveRoomFolder(
                  target.id,
                  "INBOX",
                  `Đã chuyển "${target.name || "đoạn chat"}" về Hộp thư chính.`,
                  "left"
                );
              }}
            >
              <Archive className="h-4 w-4 shrink-0" />
              <span>Chuyển về Hộp thư chính</span>
            </button>
          )}
          {selectedRoom?.id === contextMenu.room.id && !newMsgOpen && (
            <button type="button" className="ctx-menu-item" onClick={handleCloseActiveRoom}>
              <XCircle className="h-4 w-4 shrink-0" />
              <span>Đóng đoạn chat</span>
            </button>
          )}
          {contextMenu.room.roomType !== "GROUP" && contextMenu.folder !== "RESTRICTED" && (
            <button
              type="button"
              className="ctx-menu-item"
              onClick={() => {
                const target = contextMenu.room;
                setContextMenu(null);
                void handleMoveRoomFolder(
                  target.id,
                  "RESTRICTED",
                  `Đã chuyển "${target.name || "đoạn chat"}" vào Tài khoản đã hạn chế.`,
                  "left"
                );
              }}
            >
              <Ban className="h-4 w-4 shrink-0" />
              <span>Hạn chế tài khoản</span>
            </button>
          )}
          <div className="ctx-menu-divider" />
          <button
            type="button"
            className="ctx-menu-item danger"
            onClick={() => {
              const target = contextMenu.room;
              setContextMenu(null);
              setConfirmAction({
                kind: "delete_chat",
                roomId: target.id,
                targetName: target.name || "đoạn chat"
              });
            }}
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>Xóa đoạn chat</span>
          </button>
          {contextMenu.room.roomType === "GROUP" && (
            <button
              type="button"
              className="ctx-menu-item danger"
              onClick={() => {
                const target = contextMenu.room;
                setContextMenu(null);
                setConfirmAction({
                  kind: "leave",
                  roomId: target.id,
                  targetName: target.name || "nhóm"
                });
              }}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Rời khỏi nhóm</span>
            </button>
          )}
        </div>
      )}

      {mediaLightbox && (
        <MediaLightbox
          items={mediaLightbox.items}
          activeIndex={mediaLightbox.index}
          onChangeIndex={(nextIndex) =>
            setMediaLightbox((cur) => (cur ? { ...cur, index: nextIndex } : null))
          }
          onClose={() => setMediaLightbox(null)}
          onDownload={handleDownloadLightboxMedia}
        />
      )}

      {avatarLightboxUrl && (
        <div
          className="avatar-lightbox-backdrop"
          onClick={() => setAvatarLightboxUrl(null)}
        >
          <img
            src={avatarLightboxUrl}
            alt="Ảnh đại diện"
            className="avatar-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="icon-circle"
            style={{ position: "fixed", top: 18, right: 18, background: "rgba(15, 23, 42, 0.7)", color: "#FFFFFF" }}
            aria-label="Đóng"
            onClick={() => setAvatarLightboxUrl(null)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {confirmAction && (() => {
        const isTransfer = confirmAction.kind === "transfer";
        const IconCmp =
          confirmAction.kind === "delete_chat"
            ? Trash2
            : confirmAction.kind === "leave"
              ? LogOut
              : confirmAction.kind === "kick"
                ? UserMinus
                : confirmAction.kind === "transfer"
                  ? Crown
                  : confirmAction.kind === "block"
                    ? Ban
                    : UserX;

        const title =
          confirmAction.kind === "kick"
            ? "Mời thành viên rời nhóm?"
            : confirmAction.kind === "transfer"
              ? "Chuyển quyền trưởng nhóm?"
              : confirmAction.kind === "leave"
                ? "Rời khỏi nhóm?"
                : confirmAction.kind === "delete_chat"
                  ? "Xóa cuộc trò chuyện?"
                  : confirmAction.kind === "block"
                    ? "Chặn người dùng này?"
                    : "Hủy kết bạn?";

        const actionLabel =
          confirmAction.kind === "kick"
            ? "Mời rời nhóm"
            : confirmAction.kind === "transfer"
              ? "Chuyển quyền"
              : confirmAction.kind === "leave"
                ? "Rời nhóm"
                : confirmAction.kind === "delete_chat"
                  ? "Xóa cuộc trò chuyện"
                  : confirmAction.kind === "block"
                    ? "Chặn"
                    : "Hủy kết bạn";

        return (
          <div className="confirm-backdrop" onClick={() => !confirmBusy && setConfirmAction(null)}>
            <div className="confirm-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
              <div className="confirm-header">
                <div className="confirm-header-main">
                  <span className={`confirm-icon-badge ${isTransfer ? "brand" : "danger"}`}>
                    <IconCmp className="h-5 w-5" />
                  </span>
                  <h3 className="confirm-title">{title}</h3>
                </div>
                <button
                  type="button"
                  className="icon-circle shrink-0"
                  style={{ width: 32, height: 32 }}
                  disabled={confirmBusy}
                  aria-label="Đóng"
                  onClick={() => setConfirmAction(null)}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="confirm-body">
                {confirmAction.kind === "delete_chat" && (
                  <>
                    <p className="confirm-desc">
                      Toàn bộ lịch sử trò chuyện với <strong>{confirmAction.targetName}</strong> sẽ được xóa khỏi danh
                      sách của bạn.
                    </p>
                    <p className="confirm-note">
                      Người bên kia vẫn giữ nguyên tin nhắn. Nếu sau này có tin nhắn mới, cuộc trò chuyện sẽ tự hiện
                      lại.
                    </p>
                  </>
                )}
                {confirmAction.kind === "leave" && (
                  <>
                    <p className="confirm-desc">
                      Bạn chắc chắn muốn rời khỏi nhóm <strong>{confirmAction.targetName}</strong>?
                    </p>
                    <p className="confirm-note">
                      Bạn sẽ không nhận thêm tin nhắn mới từ nhóm này. Nếu bạn đang là trưởng nhóm, quyền quản lý sẽ tự
                      chuyển cho thành viên tham gia sớm nhất.
                    </p>
                  </>
                )}
                {confirmAction.kind === "kick" && (
                  <>
                    <p className="confirm-desc">
                      Bạn muốn mời <strong>{confirmAction.targetName}</strong> rời khỏi nhóm?
                    </p>
                    <p className="confirm-note">
                      Người này sẽ không còn xem được tin nhắn mới trong nhóm kể từ lúc này.
                    </p>
                  </>
                )}
                {confirmAction.kind === "transfer" && (
                  <>
                    <p className="confirm-desc">
                      Bạn muốn chuyển quyền trưởng nhóm cho <strong>{confirmAction.targetName}</strong>?
                    </p>
                    <p className="confirm-note">
                      Sau khi chuyển, tài khoản của bạn sẽ trở về vai trò thành viên bình thường.
                    </p>
                  </>
                )}
                {confirmAction.kind === "block" && (
                  <>
                    <p className="confirm-desc">
                      Bạn muốn chặn <strong>{confirmAction.targetName}</strong>?
                    </p>
                    <p className="confirm-note">
                      Người này sẽ không thể gửi tin nhắn hay lời mời kết bạn cho bạn nữa.
                    </p>
                  </>
                )}
                {confirmAction.kind === "unfriend" && (
                  <>
                    <p className="confirm-desc">
                      Bạn muốn hủy kết bạn với <strong>{confirmAction.targetName}</strong>?
                    </p>
                    <p className="confirm-note">
                      Hai bạn sẽ không còn trong danh sách bạn bè của nhau. Bạn vẫn có thể kết bạn lại bất cứ lúc nào.
                    </p>
                  </>
                )}
              </div>

              <div className="confirm-footer">
                <button
                  type="button"
                  className="aegis-btn aegis-btn-subtle"
                  disabled={confirmBusy}
                  onClick={() => setConfirmAction(null)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className={`aegis-btn ${isTransfer ? "aegis-btn-primary" : "aegis-btn-danger"}`}
                  disabled={confirmBusy}
                  onClick={() => void handleExecuteConfirmAction()}
                >
                  {confirmBusy ? "Đang xử lý..." : actionLabel}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {incomingNotif && (
        <div
          role="button"
          tabIndex={0}
          className="chat-notif-toast"
          onClick={() => {
            const target = allRoomsRef.current.find((r) => r.id === incomingNotif.roomId);
            if (target) {
              const folder: FolderStatus = requestRooms.some((r) => r.id === target.id)
                ? "REQUEST"
                : archivedRooms.some((r) => r.id === target.id)
                  ? "ARCHIVED"
                  : "INBOX";
              setPortalOpen(false);
              handleSelectRoom(target, folder);
            }
            setIncomingNotif(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setIncomingNotif(null);
            }
          }}
        >
          <div className="chat-notif-icon">{incomingNotif.avatarText}</div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-[13px] truncate">{incomingNotif.title}</div>
            <div className="text-xs truncate mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {incomingNotif.body}
            </div>
          </div>
          <button
            type="button"
            className="chat-notif-close"
            aria-label="Đóng thông báo"
            onClick={(e) => {
              e.stopPropagation();
              setIncomingNotif(null);
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
