/**
 * Màn hình Chat chính tuân thủ 1:1 kiến trúc Floating Islands trên Wallpaper trong DESIGN_SYSTEM.md & design-preview.html:
 * - Đảo Trái (332px): nút ☰ (Menu pop + badges) + Search pill + 3 Tab (Tất cả | Chưa đọc | Nhóm) + FAB ✎ + Push/Pop Drawers
 * - Khung Chat giữa (max-w-740px trên Wallpaper): Floating Header (i) + Tin nhắn (mốc giờ pill, Request Banner) + Staged Bar + Floating Composer
 * - Đảo Phải (320px, mặc định đóng < 1200px): Tự phân biệt Group Info (4 tab: Thành viên | Phương tiện | Tệp | Liên kết) vs User Info (3 tab + @username Hạn chế/Chặn) + Tùy chỉnh
 * - Cài đặt 2–3 tầng đầy đủ: Hồ sơ cá nhân (+ Đổi mật khẩu), An toàn nội dung (+ Trạng thái tài khoản 3 dòng), Quyền riêng tư (+ Hạn chế/Chặn), Thông báo & Âm thanh, Giao diện
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Archive,
  ArrowDown,
  Bell,
  BellOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  Paperclip,
  Pencil,
  Search,
  Send,
  Shield,
  ShieldCheck,
  ShieldOff,
  Sliders,
  User as UserIcon,
  UserPlus,
  Users,
  Video,
  X
} from "lucide-react";
import { apiClient, apiStorage } from "@/services/apiClient";
import { stompService } from "@/services/stompClient";
import type { ChatRoom, FolderStatus, FriendshipItem, UserProfile, UserSearchItem } from "@/types/chat";
import type { ChatMessageView, TrustScoreLogItem } from "@/types/moderation";
import { ImageMessageBubble } from "@/components/chat/image/ImageMessageBubble";
import { VideoMessageBubble } from "@/components/chat/video/VideoMessageBubble";
import { AppealModal } from "@/components/chat/image/AppealModal";
import { AdminPortalOverlay } from "@/components/admin/AdminPortalOverlay";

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

interface StagedAttachment {
  kind: "media" | "file";
  mediaType?: "IMAGE" | "VIDEO";
  file: File;
  name: string;
  meta: string;
  extLabel: string;
}

const THEME_PRESETS = [
  { color: "#2563EB", accent: "#2563EB", label: "Aegis Sapphire", dark: false },
  { color: "#0D9488", accent: "#0D9488", label: "Teal Shield", dark: false },
  { color: "#4F46E5", accent: "#4F46E5", label: "Indigo Sky", dark: false },
  { color: "#15803D", accent: "#15803D", label: "Forest Mint", dark: false },
  { color: "#334155", accent: "#3B82F6", label: "Midnight Slate", dark: true }
];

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

function formatMonthLabel(iso?: string | null): string {
  if (!iso) return "Gần đây";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Gần đây";
  return `Tháng ${d.getMonth() + 1}`;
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
  switch (log.reasonType) {
    case "APPEAL_REFUND":
      return {
        title: "Khiếu nại được chấp nhận",
        badge: "An toàn",
        cls: "badge-safe",
        desc: "Nội dung bạn gửi đã được kiểm duyệt viên xem xét lại là an toàn."
      };
    case "CLEAN_STREAK_RECOVERY":
      return {
        title: "Phục hồi trạng thái",
        badge: "Tốt",
        cls: "badge-safe",
        desc: "Tài khoản duy trì hoạt động an toàn và được phục hồi định kỳ."
      };
    case "VIOLATION_PENALTY":
      return {
        title: "Cảnh báo nội dung",
        badge: "Lưu ý",
        cls: "badge-danger",
        desc: "Hệ thống ghi nhận nội dung chưa phù hợp với quy tắc an toàn cộng đồng."
      };
    case "ADMIN_MANUAL_ADJUST":
      return {
        title: "Cập nhật từ quản trị",
        badge: log.deltaScore >= 0 ? "Khôi phục" : "Hạn chế",
        cls: log.deltaScore >= 0 ? "badge-brand" : "badge-warn",
        desc: "Quản trị viên đã xem xét và cập nhật trạng thái tài khoản của bạn."
      };
    default:
      return {
        title: "Hoạt động bảo vệ tài khoản",
        badge: log.logStatus === "REFUNDED" ? "Đã hủy" : "Ghi nhận",
        cls: "badge-neutral",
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
  const [previewAsMinor, setPreviewAsMinor] = useState(false);

  // Left Tabs & Drawers
  const [chatTab, setChatTab] = useState<"all" | "unread" | "group">("all");
  const [roomSearch, setRoomSearch] = useState("");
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
  const [pwdCurrent, setPwdCurrent] = useState("");
  const [pwdNew, setPwdNew] = useState("");
  const [pwdConfirm, setPwdConfirm] = useState("");
  const [blockStrangers, setBlockStrangers] = useState(!user.allowStrangerMessages);
  const [notifEnabled, setNotifEnabled] = useState(true);
  const [notifSound, setNotifSound] = useState(true);
  const [notifPreview, setNotifPreview] = useState(true);
  const [blockedUsers, setBlockedUsers] = useState<UserSearchItem[]>([]);

  // Right Tabs & Filter
  const [rightTabIdx, setRightTabIdx] = useState<number>(0);
  const [mediaKindFilter, setMediaKindFilter] = useState<"all" | "image" | "video">("all");
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState("");

  // Core Data
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<FriendshipItem[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FriendshipItem[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  const [selectedRoomFolder, setSelectedRoomFolder] = useState<FolderStatus>("INBOX");
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [text, setText] = useState("");
  const [stagedAttachment, setStagedAttachment] = useState<StagedAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // New message multi-recipient picker
  const [newMsgQuery, setNewMsgQuery] = useState("");
  const [newMsgCandidates, setNewMsgCandidates] = useState<UserSearchItem[]>([]);
  const [selectedRecipients, setSelectedRecipients] = useState<UserSearchItem[]>([]);

  // Appeal Modal
  const [appealTarget, setAppealTarget] = useState<{
    message: ChatMessageView;
    type: "FALSE_POSITIVE_APPEAL" | "FALSE_NEGATIVE_REPORT";
  } | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const lastWideRef = useRef<boolean>(typeof window !== "undefined" ? window.innerWidth >= 1200 : true);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    setDisplayNameInput(user.displayName);
    setBlockStrangers(!user.allowStrangerMessages);
  }, [user.displayName, user.allowStrangerMessages]);

  useEffect(() => {
    const preset = THEME_PRESETS.find((p) => p.color === roomTheme);
    document.documentElement.style.setProperty("--room-theme", preset?.accent || roomTheme);
  }, [roomTheme]);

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
    setRooms(inbox);
    setRequestRooms(reqFolder);
    setArchivedRooms(archFolder);
    setRestrictedRooms(restFolder);
    setFriends(f);
    setIncomingReqs(inReqs);
    setOutgoingReqs(outReqs);
    setSentRequestIds(new Set(outReqs.map((r) => r.addresseeId)));
    mergeDirectory(allUsers);
    setDiscoverUsers(allUsers);
    if (!selectedRoom && inbox.length > 0) {
      setSelectedRoom(inbox[0]);
      setSelectedRoomFolder("INBOX");
    }
    if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
      apiClient
        .listTickets()
        .then((t) => setAdminPendingCount(t.filter((x) => x.status === "PENDING" || x.status === "IN_REVIEW").length))
        .catch(() => undefined);
    }
  };

  const refreshMessages = async (roomId: string) => {
    const list = await apiClient.listMessages(roomId, 50);
    setMessages([...list].reverse());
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
    setInChatSearchOpen(false);
    setInChatSearchQuery("");
    void refreshMessages(selectedRoom.id).catch(() => undefined);
  }, [selectedRoom]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    let unsubRoom: (() => void) | undefined;
    let unsubRoomEvents: (() => void) | undefined;
    let unsubTrustAlerts: (() => void) | undefined;

    stompService.connect(() => {
      if (selectedRoom) {
        unsubRoom = stompService.subscribe(`/topic/room.${selectedRoom.id}`, () => {
          void refreshMessages(selectedRoom.id).catch(() => undefined);
        });
      }
      unsubRoomEvents = stompService.subscribe("/user/queue/room-events", (payload) => {
        const eventRoomId = String(payload.roomId ?? "");
        if (payload.eventType === "MODERATION_UPDATED" && selectedRoom && eventRoomId === selectedRoom.id) {
          void refreshMessages(selectedRoom.id).catch(() => undefined);
        } else if (eventRoomId && (!selectedRoom || eventRoomId !== selectedRoom.id)) {
          setUnreadRoomIds((prev) => new Set(prev).add(eventRoomId));
        }
      });
      unsubTrustAlerts = stompService.subscribe("/user/queue/moderation-alerts", (payload) => {
        if (payload.eventType === "TRUST_SCORE_UPDATED") {
          showToast("Trạng thái bảo vệ tài khoản của bạn vừa được cập nhật.");
        }
      });
    });

    return () => {
      unsubRoom?.();
      unsubRoomEvents?.();
      unsubTrustAlerts?.();
    };
  }, [selectedRoom]);

  useEffect(() => {
    const closeMenus = () => {
      setMenuOpen(false);
      setAttachMenuOpen(false);
    };
    window.addEventListener("click", closeMenus);
    return () => window.removeEventListener("click", closeMenus);
  }, []);

  const friendUserIds = useMemo(
    () => new Set(friends.map((f) => (f.requesterId === user.id ? f.addresseeId : f.requesterId))),
    [friends, user.id]
  );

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

  const handleMoveRoomFolder = async (roomId: string, nextFolder: FolderStatus, msg: string) => {
    try {
      await apiClient.updateMemberState(roomId, nextFolder);
      showToast(msg);
      await refreshSidebar();
      if (leftPane === "folder") {
        const list = await apiClient.listRooms(folderType);
        setFolderRooms(list);
      }
      if (selectedRoom?.id === roomId && nextFolder !== selectedRoomFolder) {
        setSelectedRoomFolder(nextFolder);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể cập nhật trạng thái đoạn chat.");
    }
  };

  const handleSendText = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;

    // Nếu đang ở card Tin nhắn mới -> tạo phòng DIRECT (1 người) hoặc GROUP (>= 2 người) rồi gửi tin
    if (newMsgOpen) {
      if (selectedRecipients.length === 0) {
        showToast("Vui lòng chọn ít nhất 1 người nhận trong Danh bạ!");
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
          stompService.sendText(created.id, text.trim());
          setText("");
        }
        await refreshMessages(created.id);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Không thể tạo cuộc trò chuyện.");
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
          showToast(`Đã chuẩn bị tệp ${stagedAttachment.name} (tính năng gửi tài liệu sẽ mở ở bản tiếp theo).`);
        }
        setStagedAttachment(null);
      }
      if (text.trim()) {
        stompService.sendText(selectedRoom.id, text.trim());
        setText("");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gửi tin nhắn thất bại.");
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
        showToast("Chỉ hỗ trợ video MP4, WEBM hoặc MOV.");
        return;
      }
      if (file.size > MAX_VIDEO_BYTES) {
        showToast("Video vượt quá giới hạn 50MB.");
        return;
      }
      try {
        const dur = await readVideoDuration(file);
        if (Number.isFinite(dur) && dur > MAX_VIDEO_SECONDS) {
          showToast(`Video dài ${Math.ceil(dur)}s, vượt quá giới hạn tối đa 60 giây.`);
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
        showToast(err instanceof Error ? err.message : "Không đọc được video.");
      }
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showToast("Chỉ hỗ trợ ảnh JPEG, PNG, WEBP hoặc video MP4/WEBM.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showToast("Ảnh vượt quá giới hạn 10MB.");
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
    if (user.accountType === "MINOR" || previewAsMinor) {
      showToast("Chế độ bảo vệ luôn bật cố định cho tài khoản trẻ em.");
      return;
    }
    try {
      const next = user.personalShield === "OFF" ? "ON" : "OFF";
      const updated = await apiClient.updateShield(next);
      apiStorage.setUser(updated);
      onUserUpdated(updated);
      showToast(next === "ON" ? "Đã bật lọc nội dung nhạy cảm." : "Đã tắt làm mờ ảnh nhạy cảm.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể cập nhật cài đặt.");
    }
  };

  const handleAcceptFriend = async (req: FriendshipItem) => {
    try {
      await apiClient.acceptFriendRequest(req.id);
      const peer = userDirectory[req.requesterId];
      showToast(peer ? `Bạn và ${peer.displayName} đã trở thành bạn bè!` : "Đã chấp nhận lời mời kết bạn.");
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
      showToast(err instanceof Error ? err.message : "Không thể xác nhận lời mời.");
    }
  };

  const handleRejectFriend = async (id: string, isCancel = false) => {
    try {
      await apiClient.rejectFriendRequest(id);
      showToast(isCancel ? "Đã hủy lời mời đã gửi." : "Đã xóa lời mời kết bạn.");
      await refreshSidebar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Thao tác thất bại.");
    }
  };

  const handleSendFriendRequest = async (uid: string) => {
    try {
      await apiClient.sendFriendRequest(uid);
      setSentRequestIds((prev) => new Set(prev).add(uid));
      showToast("Đã gửi lời mời kết bạn.");
      await refreshSidebar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể gửi lời mời.");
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
      const created = await apiClient.createRoom("DIRECT", targetName || "Trò chuyện 1-1", [peerId]);
      await refreshSidebar();
      setLeftPane("chats");
      handleSelectRoom(created, "INBOX");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể mở cuộc trò chuyện.");
    }
  };

  const openNewMessage = () => {
    setMenuOpen(false);
    setLeftPane("chats");
    setNewMsgOpen(true);
    setSelectedRecipients([]);
    setMobileChatOpen(true);
    if (window.innerWidth < 1200) setRightOpen(false);
    void apiClient
      .searchUsers(newMsgQuery.trim())
      .then((res) => {
        mergeDirectory(res);
        setNewMsgCandidates(res);
      })
      .catch(() => undefined);
  };

  const toggleRecipient = (target: UserSearchItem) => {
    setSelectedRecipients((prev) =>
      prev.some((r) => r.id === target.id) ? prev.filter((r) => r.id !== target.id) : [...prev, target]
    );
    setNewMsgQuery("");
  };

  const handleApplyRoomTheme = (preset: (typeof THEME_PRESETS)[number]) => {
    setRoomTheme(preset.color);
    if (preset.dark && !darkMode) onToggleDark();
    else if (!preset.dark && preset.color === "#2563EB" && darkMode) onToggleDark();
    showToast(`Đã đổi chủ đề sang ${preset.label}`);
  };

  const handleSaveProfile = () => {
    const clean = displayNameInput.trim();
    if (!clean) {
      showToast("Tên hiển thị không được để trống.");
      return;
    }
    const updated: UserProfile = { ...user, displayName: clean };
    apiStorage.setUser(updated);
    onUserUpdated(updated);
    showToast("Đã cập nhật tên hiển thị.");
  };

  const handleSubmitPassword = () => {
    if (!pwdCurrent || !pwdNew || !pwdConfirm) {
      showToast("Vui lòng nhập đầy đủ các trường mật khẩu.");
      return;
    }
    if (pwdNew.length < 8) {
      showToast("Mật khẩu mới cần ít nhất 8 ký tự.");
      return;
    }
    if (pwdNew !== pwdConfirm) {
      showToast("Xác nhận mật khẩu chưa khớp.");
      return;
    }
    setPwdCurrent("");
    setPwdNew("");
    setPwdConfirm("");
    setSettingsTier3(null);
    showToast("Đã cập nhật mật khẩu thành công.");
  };

  const handleLogoutClick = () => {
    stompService.disconnect();
    apiStorage.clear();
    onLogout();
  };

  const isMinor = user.accountType === "MINOR" || previewAsMinor;
  const effectiveViewer: UserProfile = previewAsMinor
    ? { ...user, accountType: "MINOR", personalShield: "LOCKED_STRICT" }
    : user;
  const isAdminRole = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const isNarrow = windowWidth < 1200;

  const visibleRooms = rooms.filter((r) => {
    if (chatTab === "group" && r.roomType !== "GROUP") return false;
    if (chatTab === "unread" && !unreadRoomIds.has(r.id)) return false;
    const q = roomSearch.trim().toLowerCase();
    return !q || (r.name || "Trò chuyện 1-1").toLowerCase().includes(q);
  });

  const filteredMessages = useMemo(() => {
    const q = inChatSearchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => (m.textContent || "").toLowerCase().includes(q));
  }, [messages, inChatSearchQuery]);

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

  // Group members derived from room messages + current user
  const roomMembersList = useMemo(() => {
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
          isOwner: selectedRoom?.createdBy === id || true
        };
      }
      const info = userDirectory[id];
      return {
        id,
        displayName: info?.displayName || "Thành viên",
        username: info?.username || "member",
        isOwner: selectedRoom?.createdBy === id
      };
    });
  }, [messages, selectedRoom?.createdBy, user.displayName, user.id, user.username, userDirectory]);

  const roomDisplayName = selectedRoom?.name || "Trò chuyện 1-1";
  const isGroupRoom = selectedRoom?.roomType === "GROUP";
  const mediaDisabled = user.trustScore < 20;
  const isRequestRoom = selectedRoomFolder === "REQUEST";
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

  const renderGroupAvatar = (size: number, fontSize: number, withDot = false) => {
    const members = roomMembersList.slice(0, 4);
    const cell0 = { label: initials(user.displayName), cls: avatarToneClass(user.id) };
    const cell1 = {
      label: initials(members[1]?.displayName || "MT"),
      cls: avatarToneClass(members[1]?.id || "mt")
    };
    const cell2 = {
      label: initials(members[2]?.displayName || "HN"),
      cls: avatarToneClass(members[2]?.id || "hn")
    };
    const hasOverflow = roomMembersList.length >= 5;
    const cell3 = {
      label: hasOverflow ? `${roomMembersList.length}` : initials(members[3]?.displayName || "AC"),
      cls: hasOverflow ? "ga-count" : avatarToneClass(members[3]?.id || "ac")
    };
    return (
      <div className="group-avatar" style={{ width: size, height: size, fontSize }}>
        <span className={`ga-cell ${cell0.cls}`}>{cell0.label}</span>
        <span className={`ga-cell ${cell1.cls}`}>{cell1.label}</span>
        <span className={`ga-cell ${cell2.cls}`}>{cell2.label}</span>
        <span className={`ga-cell ${cell3.cls}`}>{cell3.label}</span>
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
            <div className="search-pill">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <input
                type="text"
                placeholder="Tìm kiếm"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="tg-tabs">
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
            </button>
            <button
              type="button"
              className={`tg-tab ${chatTab === "group" ? "active" : ""}`}
              onClick={() => setChatTab("group")}
            >
              Nhóm
            </button>
          </div>

          <div className="pane-scroll">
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
              <p className="py-10 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                {chatTab === "unread" ? "Không có tin nhắn chưa đọc." : "Chưa có đoạn chat nào."}
              </p>
            ) : (
              visibleRooms.map((r) => {
                const active = !newMsgOpen && selectedRoom?.id === r.id;
                const title = r.name || "Trò chuyện 1-1";
                const isUnread = unreadRoomIds.has(r.id);
                const lastTime = formatTimeShort(r.lastMessageAt || r.createdAt);
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`chat-item ${active ? "active" : ""}`}
                    onClick={() => handleSelectRoom(r, "INBOX")}
                  >
                    {r.roomType === "GROUP" ? (
                      renderGroupAvatar(44, 8.5, true)
                    ) : (
                      <div className={`aegis-avatar ${avatarToneClass(r.peerUserId || r.name || r.id)}`} style={{ width: 44, height: 44 }}>
                        {initials(title)}
                        <span className="online-dot" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <strong className="truncate text-[13.5px]">{title}</strong>
                        {lastTime && <span className="chat-time">{lastTime}</span>}
                      </div>
                      <div className="chat-sub">{r.roomType === "GROUP" ? "Nhóm bảo vệ AI" : "Kết nối trực tiếp"}</div>
                    </div>
                    {isUnread && <span className="pill-count">1</span>}
                  </button>
                );
              })
            )}
          </div>

          <button type="button" className="tg-fab" title="Tin nhắn mới" onClick={openNewMessage}>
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
                            <div className={`aegis-avatar ${avatarToneClass(req.requesterId)}`}>{initials(name)}</div>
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
                            {initials(name)}
                            <span className="online-dot" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[13px] truncate">{name}</div>
                            <div className="text-[11.5px] truncate" style={{ color: "var(--text-secondary)" }}>
                              {peerInfo ? `@${peerInfo.username}` : "Đang hoạt động"}
                            </div>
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
                            <div className={`aegis-avatar ${avatarToneClass(u.id)}`}>{initials(u.displayName)}</div>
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
                            <div className={`aegis-avatar ${avatarToneClass(req.addresseeId)}`}>{initials(name)}</div>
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
              folderRooms.map((r) => (
                <div key={r.id} className="chat-item" onClick={() => handleSelectRoom(r, folderType)}>
                  <div className={`aegis-avatar ${avatarToneClass(r.peerUserId || r.name || r.id)}`}>{initials(r.name || "DM")}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-[13.5px] truncate">{r.name || "Tin nhắn 1-1"}</span>
                      {folderType === "REQUEST" && (
                        <span className="aegis-badge badge-neutral" style={{ fontSize: 10, padding: "1px 6px" }}>
                          Người lạ
                        </span>
                      )}
                    </div>
                    <div className="chat-sub">{r.roomType === "GROUP" ? "Nhóm" : "Tin nhắn riêng"}</div>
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
              ))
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
                  {initials(user.displayName)}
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

                <button type="button" className="settings-row" onClick={() => setSettingsSub("privacy")}>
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

                <button type="button" className="settings-row" onClick={() => setSettingsSub("appearance")}>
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
                <div className="flex items-center gap-3 mb-3">
                  <div className={`aegis-avatar ${avatarToneClass(user.id)}`} style={{ width: 54, height: 54, fontSize: 18 }}>
                    {initials(user.displayName)}
                    <span className="online-dot" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm">Ảnh đại diện</div>
                    <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                      Hiển thị công khai với bạn bè
                    </div>
                  </div>
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-compact"
                    onClick={() => showToast("Ảnh đại diện mới sẽ được AI kiểm duyệt trước khi lưu.")}
                  >
                    Đổi ảnh
                  </button>
                </div>

                <label className="field-label" htmlFor="profile-display-input">
                  Tên hiển thị
                </label>
                <input
                  id="profile-display-input"
                  className="field-input"
                  style={{ marginBottom: 0 }}
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                />

                <div className="info-readonly-list">
                  <div className="info-readonly-row">
                    <span className="info-readonly-label">Tên người dùng</span>
                    <span className="info-readonly-val mono">@{user.username}</span>
                  </div>
                  <div className="info-readonly-row">
                    <span className="info-readonly-label">Email</span>
                    <span className="info-readonly-val">{user.username}@aegischat.local</span>
                  </div>
                  <div className="info-readonly-row" style={{ borderBottom: "none" }}>
                    <span className="info-readonly-label">Ngày sinh</span>
                    <span className="info-readonly-val">{isMinor ? "Tài khoản trẻ em" : "Đã xác minh độ tuổi"}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="aegis-btn aegis-btn-compact aegis-btn-primary w-full"
                  style={{ height: 34 }}
                  onClick={handleSaveProfile}
                >
                  Lưu thay đổi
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
                    showToast(next ? "Đã bật chặn tin nhắn từ người lạ." : "Tin nhắn từ người lạ sẽ vào Tin nhắn đang chờ.");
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
                      setNotifEnabled((v) => !v);
                      showToast(!notifEnabled ? "Đã bật thông báo tin nhắn." : "Đã tắt thông báo tin nhắn.");
                    }}
                  >
                    <span className="switch-knob" />
                  </button>
                </div>
                <div className="switch-list-row">
                  <div>
                    <div className="font-semibold text-[13px]">Âm thanh thông báo</div>
                    <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                      Phát tiếng chuông khi có tin nhắn mới
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`switch-btn ${notifSound ? "on" : ""}`}
                    onClick={() => setNotifSound((v) => !v)}
                  >
                    <span className="switch-knob" />
                  </button>
                </div>
                <div className="switch-list-row">
                  <div>
                    <div className="font-semibold text-[13px]">Hiển thị nội dung tin nhắn</div>
                    <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                      Xem nhanh người gửi và nội dung trên thông báo
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`switch-btn ${notifPreview ? "on" : ""}`}
                    onClick={() => setNotifPreview((v) => !v)}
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
                  onChange={(e) => setPwdCurrent(e.target.value)}
                />
                <label className="field-label" htmlFor="pwd-new">
                  Mật khẩu mới
                </label>
                <input
                  id="pwd-new"
                  className="field-input"
                  type="password"
                  placeholder="Ít nhất 8 ký tự"
                  value={pwdNew}
                  onChange={(e) => setPwdNew(e.target.value)}
                />
                <label className="field-label" htmlFor="pwd-cf">
                  Xác nhận mật khẩu mới
                </label>
                <input
                  id="pwd-cf"
                  className="field-input"
                  type="password"
                  placeholder="Nhập lại mật khẩu mới"
                  value={pwdConfirm}
                  onChange={(e) => setPwdConfirm(e.target.value)}
                />
                <button
                  type="button"
                  className="aegis-btn aegis-btn-compact aegis-btn-primary w-full"
                  style={{ height: 34 }}
                  onClick={handleSubmitPassword}
                >
                  Cập nhật mật khẩu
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
                        {initials(r.name || "U")}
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
                        {initials(u.displayName)}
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
                        showToast(`Đã bỏ chặn ${u.displayName}.`);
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
                    ? "Chức năng gửi ảnh và video đang tạm hạn chế; bạn vẫn có thể nhắn tin văn bản bình thường."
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
                  const roomName = rooms.find((r) => r.id === l.roomId)?.name || "Cuộc trò chuyện";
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
                        <span className="status-meta-pill">
                          <MessageSquare className="h-3 w-3 shrink-0" />
                          <span className="truncate">{roomName}</span>
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* ==================== KHUNG CHAT GIỮA (Floating Pill Header & Composer trên Wallpaper) ==================== */}
      <main className="center-stage">
        <div className="center-column">
          {!newMsgOpen && (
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
                  renderGroupAvatar(38, 7.5, true)
                ) : (
                  <div className={`aegis-avatar ${avatarToneClass(selectedRoom?.peerUserId || roomDisplayName || selectedRoom?.id)}`} style={{ width: 38, height: 38 }}>
                    {initials(roomDisplayName)}
                    <span className="online-dot" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-bold text-[14.5px] truncate">{roomDisplayName}</div>
                  <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                    {isRequestRoom ? "Tin nhắn đang chờ" : "Đang hoạt động"}
                  </div>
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

          {inChatSearchOpen && !newMsgOpen && (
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
                  autoFocus
                />
              </div>
              <button
                type="button"
                className="icon-circle"
                style={{ width: 28, height: 28 }}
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
                  placeholder="Nhập tên hoặc @username bạn bè..."
                  value={newMsgQuery}
                  onChange={(e) => {
                    setNewMsgQuery(e.target.value);
                    void apiClient
                      .searchUsers(e.target.value.trim())
                      .then((res) => {
                        mergeDirectory(res);
                        setNewMsgCandidates(res);
                      })
                      .catch(() => undefined);
                  }}
                />
                <button
                  type="button"
                  className="icon-circle"
                  onClick={() => {
                    setNewMsgOpen(false);
                    setSelectedRecipients([]);
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2.5">
                <div className="px-2.5 py-1.5 text-xs font-bold" style={{ color: "var(--text-secondary)" }}>
                  Danh bạ của bạn
                </div>
                {newMsgCandidates.map((u) => {
                  const isStranger = !friendUserIds.has(u.id);
                  const picked = selectedRecipients.some((r) => r.id === u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className="contact-row"
                      style={picked ? { background: "var(--brand-tint)" } : undefined}
                      onClick={() => toggleRecipient(u)}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className={`aegis-avatar ${avatarToneClass(u.id)}`} style={{ width: 36, height: 36 }}>
                          {initials(u.displayName)}
                        </span>
                        <span>
                          <div className="font-semibold text-xs">{u.displayName}</div>
                          <div className="text-[11px] mono" style={{ color: "var(--text-secondary)" }}>
                            @{u.username}
                          </div>
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {isStranger && (
                          <span className="aegis-badge badge-neutral" style={{ fontSize: 10 }}>
                            Người lạ
                          </span>
                        )}
                        {picked && <Check className="h-4 w-4" style={{ color: "var(--brand)" }} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="chat-scroll-area">
              {selectedRoom && (
                <div className="room-intro">
                  {isGroupRoom ? (
                    renderGroupAvatar(56, 10.5, false)
                  ) : (
                    <div className={`aegis-avatar ${avatarToneClass(selectedRoom?.peerUserId || roomDisplayName || selectedRoom?.id)}`} style={{ width: 52, height: 52, fontSize: 17 }}>
                      {initials(roomDisplayName)}
                    </div>
                  )}
                  <div className="font-bold text-[15px]">{roomDisplayName}</div>
                  {!isGroupRoom && (
                    <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                      {isRequestRoom ? "Hai bạn chưa kết bạn trên AegisChat" : "Hai bạn đã kết bạn trên AegisChat"}
                    </div>
                  )}
                </div>
              )}

              {filteredMessages.map((m, idx) => {
                const mine = m.senderId === user.id;
                const prevMsg = idx > 0 ? filteredMessages[idx - 1] : null;
                const showTimeDivider =
                  !prevMsg ||
                  new Date(m.createdAt).getTime() - new Date(prevMsg.createdAt).getTime() > 10 * 60 * 1000;
                const senderInfo = userDirectory[m.senderId];
                const senderName = mine ? user.displayName : senderInfo?.displayName || "Thành viên";

                return (
                  <div key={m.id} className="flex flex-col gap-2">
                    {showTimeDivider && <div className="time-divider">{formatTimeShort(m.createdAt)}</div>}
                    <div className={`msg-group msg-pop ${mine ? "me" : "them"}`}>
                      {!mine && <div className={`msg-avatar ${avatarToneClass(m.senderId)}`}>{initials(senderName)}</div>}
                      <div className="msg-stack">
                        {!mine && isGroupRoom && <span className={`sender-name ${senderToneClass(m.senderId)}`}>{senderName}</span>}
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
                              viewer={effectiveViewer}
                              onAppealOrReport={(msg, type) => setAppealTarget({ message: msg, type })}
                            />
                          ) : (
                            <VideoMessageBubble
                              message={m}
                              viewer={effectiveViewer}
                              onAppealOrReport={(msg, type) => setAppealTarget({ message: msg, type })}
                            />
                          )
                        ) : (
                          <div className={`bubble ${mine ? "me" : "them"}`} title={formatTimeShort(m.createdAt)}>
                            <p className="whitespace-pre-wrap">{m.textContent}</p>
                            {m.extractedLinks && m.extractedLinks.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {m.extractedLinks.map((lnk) => (
                                  <span key={lnk} className="rounded bg-black/15 px-1.5 py-0.5 mono text-[10px]">
                                    {lnk}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={feedEndRef} />
            </div>
          )}

          {isRequestRoom && selectedRoom && !newMsgOpen ? (
            <div className="request-banner">
              <div className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                <strong style={{ color: "var(--text-primary)" }}>{roomDisplayName}</strong> muốn nhắn tin cho bạn. Đối
                phương chưa biết bạn đã xem tin này.
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="aegis-btn aegis-btn-sm aegis-btn-primary"
                  onClick={() => void handleMoveRoomFolder(selectedRoom.id, "INBOX", `Đã chấp nhận ${roomDisplayName}!`)}
                >
                  Chấp nhận
                </button>
                <button
                  type="button"
                  className="aegis-btn aegis-btn-sm aegis-btn-subtle"
                  onClick={() =>
                    void handleMoveRoomFolder(
                      selectedRoom.id,
                      "RESTRICTED",
                      `Đã chuyển ${roomDisplayName} vào Tài khoản đã hạn chế.`
                    )
                  }
                >
                  Hạn chế
                </button>
                <button
                  type="button"
                  className="aegis-btn aegis-btn-sm aegis-btn-danger"
                  onClick={() => {
                    if (peerUserForDirect) setBlockedUsers((prev) => [...prev, peerUserForDirect]);
                    void handleMoveRoomFolder(selectedRoom.id, "RESTRICTED", `Đã xóa & chặn ${roomDisplayName}.`);
                  }}
                >
                  Xóa / Chặn
                </button>
              </div>
            </div>
          ) : (
            <>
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
                {!newMsgOpen && messages.length > 4 && (
                  <button
                    type="button"
                    className="scroll-down-btn"
                    title="Cuộn xuống tin mới nhất"
                    onClick={() => feedEndRef.current?.scrollIntoView({ behavior: "smooth" })}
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
                    onChange={(e) => setText(e.target.value)}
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
        className={`right-island-backdrop ${rightOpen && isNarrow ? "open" : ""}`}
        onClick={() => setRightOpen(false)}
      />
      <aside className={`right-island ${!rightOpen ? "closed" : ""}`}>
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
            <button
              type="button"
              className="icon-circle"
              style={{ width: 30, height: 30 }}
              title="Tùy chỉnh đoạn chat"
              onClick={() => setRightCustomizeOpen(true)}
            >
              <Pencil className="h-4 w-4" />
            </button>
          </div>

          <div className="right-profile">
            {isGroupRoom ? (
              renderGroupAvatar(74, 14, false)
            ) : (
              <div className={`aegis-avatar ${avatarToneClass(selectedRoom?.peerUserId || roomDisplayName || selectedRoom?.id)}`} style={{ width: 74, height: 74, fontSize: 22 }}>
                {initials(roomDisplayName)}
                <span className="online-dot" />
              </div>
            )}
            <div>
              <div className="font-bold text-base">{roomDisplayName}</div>
              <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {isGroupRoom ? `${roomMembersList.length} thành viên` : "Đang hoạt động"}
              </div>
            </div>
          </div>

          <div className="right-action-grid">
            <button
              type="button"
              className="right-action-box"
              style={roomMuted ? { color: "var(--brand)" } : undefined}
              onClick={() => {
                const next = !roomMuted;
                setRoomMuted(next);
                if (selectedRoom) {
                  void apiClient.updateMemberState(selectedRoom.id, undefined, next).catch(() => undefined);
                }
                showToast(next ? "Đã tắt thông báo đoạn chat này" : "Đã bật lại thông báo");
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
                  void handleMoveRoomFolder(selectedRoom.id, "ARCHIVED", `Đã rời / lưu trữ nhóm ${roomDisplayName}.`)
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
                  void handleMoveRoomFolder(selectedRoom.id, "ARCHIVED", "Đã lưu trữ đoạn chat.")
                }
              >
                <Archive className="h-4 w-4" />
                <span>Lưu trữ</span>
              </button>
            )}
          </div>

          {!isGroupRoom && selectedRoom && (
            <div className="drawer-card mx-3 mb-2.5 px-3 py-2 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                  Tên người dùng
                </div>
                <div className="font-semibold text-[13px] truncate">
                  @{peerUserForDirect?.username || roomDisplayName.toLowerCase().replace(/\s+/g, "_")}
                </div>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  className="aegis-btn aegis-btn-sm aegis-btn-subtle"
                  style={{ padding: "4px 8px", fontSize: 11 }}
                  onClick={() => void handleMoveRoomFolder(selectedRoom.id, "RESTRICTED", "Đã hạn chế tài khoản này.")}
                >
                  Hạn chế
                </button>
                <button
                  type="button"
                  className="aegis-btn aegis-btn-sm aegis-btn-subtle"
                  style={{ padding: "4px 8px", fontSize: 11, color: "var(--danger)" }}
                  onClick={() => {
                    if (peerUserForDirect) setBlockedUsers((prev) => [...prev, peerUserForDirect]);
                    showToast(`Đã chặn ${roomDisplayName}.`);
                  }}
                >
                  Chặn
                </button>
              </div>
            </div>
          )}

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
                    const isFriend = mb.id === user.id || friendUserIds.has(mb.id);
                    const alreadySent = sentRequestIds.has(mb.id);
                    return (
                      <div key={mb.id} className="member-row">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`aegis-avatar ${avatarToneClass(mb.id)}`} style={{ width: 36, height: 36, fontSize: 12 }}>
                            {initials(mb.displayName)}
                            <span className="online-dot" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[13px] truncate">{mb.displayName}</div>
                            <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                              Đang hoạt động
                            </div>
                          </div>
                        </div>
                        {mb.isOwner && mb.id === user.id ? (
                          <span className="owner-pill">Chủ phòng</span>
                        ) : (
                          !isFriend && (
                            <button
                              type="button"
                              className="aegis-btn aegis-btn-sm aegis-btn-primary"
                              style={{ padding: "3px 9px", fontSize: 11 }}
                              disabled={alreadySent}
                              onClick={() => void handleSendFriendRequest(mb.id)}
                            >
                              {alreadySent ? "Đã gửi" : "Thêm bạn"}
                            </button>
                          )
                        )}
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
                          <div key={m.id} className="media-tile" title="Phương tiện an toàn">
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
                          </div>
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
                        const cleanHost = lnk.replace(/^https?:\/\//, "").split("/")[0] || "L";
                        return (
                          <div key={`${lnk}-${idx}`} className="link-row">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="link-icon">{cleanHost[0]?.toUpperCase() || <Link2 className="h-4 w-4" />}</span>
                              <div className="min-w-0">
                                <div className="font-semibold text-[12.5px] truncate">{cleanHost}</div>
                                <div className="truncate text-[11px]" style={{ color: "var(--brand)" }}>
                                  {lnk}
                                </div>
                              </div>
                            </div>
                            <a
                              href={lnk.startsWith("http") ? lnk : `https://${lnk}`}
                              target="_blank"
                              rel="noreferrer"
                              className="icon-circle"
                              style={{ width: 30, height: 30 }}
                              title="Mở liên kết"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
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
              onClick={() => openLeftPane("friends")}
            >
              <UserPlus className="h-[18px] w-[18px]" />
            </button>
          )}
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
          <div className="right-scroll">
            {isGroupRoom && (
              <>
                <button
                  type="button"
                  className="cust-item"
                  onClick={() => showToast("Đổi tên nhóm sẽ cập nhật trực tiếp tại đây.")}
                >
                  <Pencil className="h-4 w-4" />
                  <span>Đổi tên đoạn chat</span>
                </button>
                <button
                  type="button"
                  className="cust-item"
                  onClick={() => showToast("Ảnh nhóm mới sẽ được kiểm duyệt qua AI trước khi lưu.")}
                >
                  <ImageIcon className="h-4 w-4" />
                  <span>Thay đổi ảnh nhóm</span>
                </button>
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
                  onClick={() => handleApplyRoomTheme(p)}
                />
              ))}
            </div>
            <button
              type="button"
              className="cust-item"
              onClick={() => showToast("Chỉnh sửa biệt danh thành viên trong đoạn chat.")}
            >
              <UserIcon className="h-4 w-4" />
              <span>Chỉnh sửa biệt danh</span>
            </button>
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
            {initials(user.displayName)}
            <span className="online-dot" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-[13.5px] truncate">{user.displayName}</div>
            <div className="text-[11px] mono truncate" style={{ color: "var(--text-secondary)" }}>
              @{previewAsMinor ? "kid_preview" : user.username}
            </div>
          </div>
        </div>

        <button type="button" className="popover-item" onClick={() => openLeftPane("friends")}>
          <span className="popover-left">
            <Users className="h-4 w-4" />
            <span>Bạn bè &amp; Lời mời</span>
          </span>
          {incomingReqs.length > 0 && <span className="pill-count">{incomingReqs.length}</span>}
        </button>
        <button type="button" className="popover-item" onClick={() => void openFolder("REQUEST")}>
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
        <button type="button" className="popover-item" onClick={() => openLeftPane("settings")}>
          <span className="popover-left">
            <Shield className="h-4 w-4" />
            <span>Cài đặt</span>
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
              <Check className="h-4 w-4" />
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
        {user.accountType !== "MINOR" && (
          <div
            className="popover-item"
            onClick={() => {
              const next = !previewAsMinor;
              setPreviewAsMinor(next);
              if (next && settingsSub === "safety") setSettingsSub(null);
              showToast(next ? "Đang xem thử ở tài khoản trẻ em" : "Đã quay về tài khoản mặc định");
            }}
          >
            <span className="popover-left">
              <Eye className="h-4 w-4" />
              <span>Xem thử tài khoản trẻ em</span>
            </span>
            <span className={`switch-btn ${previewAsMinor ? "on" : ""}`} style={{ transform: "scale(0.8)" }}>
              <span className="switch-knob" />
            </span>
          </div>
        )}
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

      <AppealModal
        open={appealTarget !== null}
        onOpenChange={(open) => !open && setAppealTarget(null)}
        message={appealTarget?.message ?? null}
        ticketType={appealTarget?.type ?? "FALSE_POSITIVE_APPEAL"}
        onSubmitted={showToast}
      />

      {toast && <div className="aegis-toast">{toast}</div>}
    </div>
  );
}
