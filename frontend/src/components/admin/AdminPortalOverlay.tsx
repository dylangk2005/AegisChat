/**
 * Cổng Quản trị Hệ thống thống nhất Floating Islands với Chat:
 * - Mở/đóng trượt mượt (.portal-overlay.open), đóng bằng Esc, chuyển tab có animation nhẹ
 * - Tab 1: Duyệt nội dung (tự hiểu Safe khi Duyệt an toàn, tự chuyển sang phiếu tiếp theo, timeline + chip mốc video)
 * - Tab 2: Quản lý người dùng (5 chip lọc, bảng 5 cột, drawer ngữ cảnh + preset điểm uy tín)
 * - Tab 3 & 4 (SUPER_ADMIN): 4 KPI đồng chiều cao, xác nhận Retrain/Rollback, thanh phân vùng 3 miền + preset + slider ngưỡng AI
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Cpu,
  FileText,
  Layers,
  ListChecks,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  User as UserIcon,
  UserPlus,
  Users,
  X
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiClient } from "@/services/apiClient";
import type { AccountStatus, ChatRoom, Role, UserProfile, UserSearchItem } from "@/types/chat";
import type { AdminUserItem, AiGlobalConfig, AuditLogItem, ModelVersionItem, ModerationTicketItem, TrainingSampleItem, TrainingSamplesSummary } from "@/types/admin";
import type { ChatMessageView, VideoAnalysisMetadata } from "@/types/moderation";
import { VideoTimelinePanel } from "@/components/chat/video/VideoTimelinePanel";

export type PortalTab = "review" | "users" | "models" | "audit";

interface AdminPortalOverlayProps {
  open: boolean;
  user: UserProfile;
  initialTab?: PortalTab;
  onClose: () => void;
}

interface AdminUserMeta {
  role: Role;
  trustScore: number;
  accountStatus: AccountStatus;
  banLabel?: string;
  banReason?: string;
}

const VI_CLASS_LABEL: Record<string, string> = {
  Safe: "An toàn",
  Blood_Gore: "Máu me / Thương tích",
  Weapon_Threat: "Vũ khí / Đe dọa",
  Fighting_Assault: "Bạo lực / Xô xát"
};

const SAMPLE_LABEL_OPTIONS = [
  { value: "Safe", label: "An toàn", shortLabel: "An toàn", color: "#16A34A" },
  { value: "Blood_Gore", label: "Máu me / Thương tích", shortLabel: "Máu me", color: "#DC2626" },
  { value: "Weapon_Threat", label: "Vũ khí / Đe dọa", shortLabel: "Vũ khí", color: "#D97706" },
  { value: "Fighting_Assault", label: "Bạo lực / Xô xát", shortLabel: "Bạo lực", color: "#EA580C" }
] as const;

const ALLOWED_SAMPLE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_SAMPLE_EXT_RE = /\.(jpe?g|png|webp)$/i;
const MAX_SAMPLE_BYTES = 10 * 1024 * 1024;

interface QueuedSample {
  id: string;
  file: File;
  previewUrl: string;
  label: string;
}

const THRESHOLD_PRESETS = [
  { id: "relaxed", label: "Nới lỏng", blur: 0.55, block: 0.85, desc: "Ít làm mờ hơn, ưu tiên thoải mái" },
  { id: "balanced", label: "Cân bằng (Khuyên dùng)", blur: 0.45, block: 0.8, desc: "Mức chuẩn của hệ thống AegisChat" },
  { id: "strict", label: "Nghiêm ngặt", blur: 0.35, block: 0.7, desc: "Bảo vệ chặt hơn, nhạy với cảnh xô xát" }
] as const;

function formatTicketCode(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (clean.length <= 8) return `#${clean}`;
  return `#${clean.slice(0, 4)}-${clean.slice(-4)}`;
}

function ticketTypeBadge(type: ModerationTicketItem["ticketType"]): { label: string; cls: string } {
  switch (type) {
    case "FALSE_POSITIVE_APPEAL":
      return { label: "Khiếu nại chặn nhầm", cls: "badge-brand" };
    case "PREMOD_HOLD":
      return { label: "Tạm giữ trước khi gửi", cls: "badge-danger" };
    case "MINOR_BLURRED":
      return { label: "Bảo vệ tài khoản trẻ em", cls: "badge-warn" };
    case "FALSE_NEGATIVE_REPORT":
      return { label: "Người dùng báo cáo", cls: "badge-danger" };
    default:
      return { label: "AI cần xác nhận", cls: "badge-warn" };
  }
}

function initials(name?: string | null): string {
  const clean = (name || "AC").trim();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function AdminUserAvatar({
  userId,
  displayName,
  avatarObjectKey
}: {
  userId: string;
  displayName?: string | null;
  avatarObjectKey?: string | null;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarObjectKey]);

  if (avatarObjectKey && !imgFailed) {
    return (
      <div className="user-av shrink-0 overflow-hidden">
        <img
          src={`/api/v1/users/${userId}/avatar?v=${encodeURIComponent(avatarObjectKey)}`}
          alt={displayName || ""}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }
  return <div className="user-av shrink-0">{initials(displayName)}</div>;
}

function relativeTimeVi(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const diffMin = Math.floor((Date.now() - t) / 60000);
  if (diffMin < 1) return "Vừa xong";
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  return new Date(iso).toLocaleDateString("vi-VN");
}

function getPaginationItems(current: number, total: number): Array<number | "..."> {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 3) return [1, 2, 3, "...", total];
  if (current >= total - 2) return [1, "...", total - 2, total - 1, total];
  return [1, "...", current - 1, current, current + 1, "...", total];
}

function formatAuditLogVi(log: AuditLogItem, actorName: string): { badge: string; cls: string; detail: string } {
  const target = log.targetResource || "";
  switch (log.actionType) {
    case "APPROVE_SAFE":
    case "RESOLVE_TICKET":
      return { badge: "Duyệt phiếu", cls: "badge-safe", detail: `${actorName} đã xử lý phiếu ${target}` };
    case "CONFIRM_VIOLATION":
      return { badge: "Xác nhận vi phạm", cls: "badge-danger", detail: `${actorName} đã xác nhận vi phạm trên ${target}` };
    case "CLAIM_TICKET":
      return { badge: "Nhận phiếu", cls: "badge-brand", detail: `${actorName} đã nhận xử lý phiếu ${target}` };
    case "ADJUST_TRUST_SCORE":
      return { badge: "Điều chỉnh điểm", cls: "badge-warn", detail: `${actorName} đã cập nhật độ tin cậy cho ${target}` };
    case "BAN_USER":
      return { badge: "Khóa tài khoản", cls: "badge-danger", detail: `${actorName} đã khóa tài khoản ${target}` };
    case "UNBAN_USER":
      return { badge: "Mở khóa tài khoản", cls: "badge-safe", detail: `${actorName} đã mở khóa tài khoản ${target}` };
    case "RETRAIN_MODEL":
    case "RETRAIN":
      return { badge: "Cập nhật AI", cls: "badge-brand", detail: `${actorName} đã huấn luyện phiên bản mô hình ${target}` };
    case "ROLLBACK_MODEL":
    case "ROLLBACK":
      return { badge: "Khôi phục AI", cls: "badge-warn", detail: `${actorName} đã khôi phục mô hình về ${target}` };
    case "UPDATE_AI_CONFIG":
    case "UPDATE_CONFIG":
      return { badge: "Ngưỡng AI", cls: "badge-brand", detail: `${actorName} đã cập nhật ngưỡng kiểm duyệt tự động` };
    case "CREATE_ADMIN":
    case "ADMIN_MANAGE":
      return { badge: "Phân quyền", cls: "badge-brand", detail: `${actorName} đã tạo kiểm duyệt viên ${target}` };
    default:
      return {
        badge: log.actionType,
        cls: "badge-neutral",
        detail: `${actorName} thao tác trên ${target || "hệ thống"}`
      };
  }
}

function AdminPager({
  page,
  totalPages,
  totalItems,
  perPage,
  unit,
  compact,
  onChange
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  perPage: number;
  unit: string;
  compact?: boolean;
  onChange: (p: number) => void;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const items = getPaginationItems(page, safeTotalPages);
  const from = totalItems === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, totalItems);

  return (
    <div className={`pager-bar ${compact ? "queue-pager" : ""}`}>
      <span>
        {totalItems === 0
          ? `Không có ${unit}`
          : compact
            ? `Trang ${page} / ${safeTotalPages} (${totalItems} ${unit})`
            : `Hiển thị ${from}–${to} / ${totalItems} ${unit}`}
      </span>
      <div className="pager-nav">
        <button
          type="button"
          className="page-btn"
          disabled={page <= 1}
          title="Trang trước"
          onClick={() => onChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        {items.map((it, idx) =>
          it === "..." ? (
            <span key={`el-${idx}`} className="page-ellipsis">
              …
            </span>
          ) : (
            <button
              key={it}
              type="button"
              className={`page-btn ${it === page ? "active" : ""}`}
              onClick={() => onChange(it)}
            >
              {it}
            </button>
          )
        )}
        <button
          type="button"
          className="page-btn"
          disabled={page >= safeTotalPages}
          title="Trang sau"
          onClick={() => onChange(Math.min(safeTotalPages, page + 1))}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function AdminPortalOverlay({ open, user, initialTab = "review", onClose }: AdminPortalOverlayProps) {
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const [tab, setTab] = useState<PortalTab>(initialTab);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Directory caches
  const [userDir, setUserDir] = useState<Record<string, UserSearchItem>>({});
  const [roomDir, setRoomDir] = useState<Record<string, ChatRoom>>({});

  // Tab 1: Review Queue
  const [tickets, setTickets] = useState<ModerationTicketItem[]>([]);
  const [ticketFilter, setTicketFilter] = useState<"all" | "pending" | "appeal" | "premod" | "resolved">("all");
  const [ticketQuery, setTicketQuery] = useState("");
  const [ticketPage, setTicketPage] = useState(1);
  const [selectedTicket, setSelectedTicket] = useState<ModerationTicketItem | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<ChatMessageView | null>(null);
  const [selectedRoomName, setSelectedRoomName] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [groundTruth, setGroundTruth] = useState("Safe");
  const [note, setNote] = useState("");
  const [addToTraining, setAddToTraining] = useState(true);
  const [activeSegmentIdx, setActiveSegmentIdx] = useState<number>(0);
  const detailVideoRef = useRef<HTMLVideoElement | null>(null);

  // Tab 2: Users
  const [userSearch, setUserSearch] = useState("");
  const [userFilter, setUserFilter] = useState<"all" | "low" | "minor" | "mod" | "banned">("all");
  const [userPage, setUserPage] = useState(1);
  const [foundUsers, setFoundUsers] = useState<UserSearchItem[]>([]);
  const [userMetaMap, setUserMetaMap] = useState<Record<string, AdminUserMeta>>({
    [user.id]: { role: user.role, trustScore: user.trustScore, accountStatus: user.accountStatus }
  });
  const [drawerUser, setDrawerUser] = useState<UserSearchItem | null>(null);
  const [userModalTab, setUserModalTab] = useState<"trust" | "ban">("trust");
  const [trustInput, setTrustInput] = useState(80);
  const [liftRestriction, setLiftRestriction] = useState(true);
  const [trustReason, setTrustReason] = useState("");
  const [banReasonInput, setBanReasonInput] = useState("");
  const [banDuration, setBanDuration] = useState<"24" | "168" | "perm">("24");
  const [userActionBusy, setUserActionBusy] = useState(false);
  const [showCreateMod, setShowCreateMod] = useState(false);
  const [newAdminDisplayName, setNewAdminDisplayName] = useState("");
  const [newAdminUsername, setNewAdminUsername] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");

  // Tab 3 & 4: Models, Config & Audit Logs
  const [models, setModels] = useState<ModelVersionItem[]>([]);
  const [config, setConfig] = useState<AiGlobalConfig | null>(null);
  const [savedConfig, setSavedConfig] = useState<AiGlobalConfig | null>(null);
  const [showAdvancedThresholds, setShowAdvancedThresholds] = useState(false);
  const [retrainModalOpen, setRetrainModalOpen] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<ModelVersionItem | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditPage, setAuditPage] = useState(1);
  const [retrainTag, setRetrainTag] = useState("");
  const [sampleSummary, setSampleSummary] = useState<TrainingSamplesSummary | null>(null);
  const [savedSamples, setSavedSamples] = useState<TrainingSampleItem[]>([]);
  const [savedFilter, setSavedFilter] = useState<string>("ALL");
  const [sampleMutatingId, setSampleMutatingId] = useState<string | null>(null);
  const [queuedSamples, setQueuedSamples] = useState<QueuedSample[]>([]);
  const [defaultUploadLabel, setDefaultUploadLabel] = useState<string>("Safe");
  const [isDropDragging, setIsDropDragging] = useState(false);
  const [perfView, setPerfView] = useState<"f1" | "cm">("f1");
  const [uploadingSamples, setUploadingSamples] = useState(false);
  const manualFileInputRef = useRef<HTMLInputElement | null>(null);
  const queuedSamplesRef = useRef<QueuedSample[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    queuedSamplesRef.current = queuedSamples;
  }, [queuedSamples]);

  useEffect(() => {
    return () => {
      queuedSamplesRef.current.forEach((s) => URL.revokeObjectURL(s.previewUrl));
    };
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Esc key closes topmost modal/drawer/portal smoothly
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (lightboxImage) setLightboxImage(null);
      else if (retrainModalOpen) setRetrainModalOpen(false);
      else if (rollbackTarget) setRollbackTarget(null);
      else if (showCreateMod) setShowCreateMod(false);
      else if (drawerUser) setDrawerUser(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, lightboxImage, retrainModalOpen, rollbackTarget, showCreateMod, drawerUser, onClose]);

  const loadTickets = async () => {
    const items = await apiClient.listTickets();
    setTickets(items);
    if (!selectedTicket && items.length > 0) {
      const firstOpen = items.find((x) => x.status === "PENDING" || x.status === "IN_REVIEW") ?? items[0];
      await handleSelectTicket(firstOpen, false);
    }
  };

  const loadSuperAdminData = async () => {
    if (!isSuperAdmin) return;
    const [mdls, cfg, logs, summary, samplesList] = await Promise.all([
      apiClient.listModels(),
      apiClient.getAiConfig(),
      apiClient.listAuditLogs(),
      apiClient.getTrainingSamplesSummary().catch(() => null),
      apiClient.listTrainingSamples().catch(() => [] as TrainingSampleItem[])
    ]);
    setModels(mdls);
    setConfig(cfg);
    setSavedConfig(cfg);
    setAuditLogs(logs);
    if (summary) setSampleSummary(summary);
    setSavedSamples(samplesList);
  };

  const syncMetaFromAdminUsers = (items: AdminUserItem[]) => {
    setUserMetaMap((prev) => {
      const next = { ...prev };
      for (const u of items) {
        next[u.id] = {
          role: u.role,
          trustScore: u.trustScore,
          accountStatus: u.accountStatus,
          banReason: u.banReason || undefined,
          banLabel:
            u.accountStatus === "BANNED"
              ? "Vĩnh viễn"
              : u.accountStatus === "TEMP_BANNED"
                ? "Tạm khóa"
                : undefined
        };
      }
      return next;
    });
  };

  const loadUsersAndRooms = async () => {
    const [usersRes, roomsRes] = await Promise.all([
      apiClient.listAdminUsers("").catch(() => [] as AdminUserItem[]),
      apiClient.listRooms("INBOX").catch(() => [] as ChatRoom[])
    ]);
    syncMetaFromAdminUsers(usersRes);
    const selfEntry: UserSearchItem = {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarObjectKey: user.avatarObjectKey,
      accountType: user.accountType
    };
    const allUsers = usersRes.some((u) => u.id === user.id) ? usersRes : [selfEntry, ...usersRes];
    setFoundUsers(allUsers);
    setUserDir(Object.fromEntries(allUsers.map((u) => [u.id, u])));
    setRoomDir(Object.fromEntries(roomsRes.map((r) => [r.id, r])));
  };

  useEffect(() => {
    if (!open) return;
    void loadTickets().catch(() => undefined);
    void loadSuperAdminData().catch(() => undefined);
    void loadUsersAndRooms().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleSelectTicket = async (t: ModerationTicketItem, openMobile = true) => {
    setSelectedTicket(t);
    setGroundTruth(t.aiOriginalLabel && t.aiOriginalLabel !== "Safe" ? t.aiOriginalLabel : "Fighting_Assault");
    setActiveSegmentIdx(0);
    if (openMobile) setMobileDetailOpen(true);
    try {
      const detail = await apiClient.getTicketDetail(t.id);
      setSelectedTicket(detail.ticket);
      setSelectedMsg(detail.message);
      setSelectedRoomName(detail.roomName ?? null);
    } catch {
      setSelectedMsg(null);
      setSelectedRoomName(null);
    }
  };

  const handleClaim = async () => {
    if (!selectedTicket) return;
    try {
      const updated = await apiClient.claimTicket(selectedTicket.id);
      setSelectedTicket(updated);
      setTickets((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      notify(`Đã nhận xử lý phiếu ${formatTicketCode(updated.id)}. Bạn có thể đưa ra quyết định ngay bây giờ.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể nhận phiếu.");
    }
  };

  const handleUnclaim = async () => {
    if (!selectedTicket) return;
    try {
      const updated = await apiClient.unclaimTicket(selectedTicket.id);
      setSelectedTicket(updated);
      setTickets((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      notify(`Đã đưa phiếu ${formatTicketCode(updated.id)} trở lại hàng chờ.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể hủy nhận phiếu.");
    }
  };

  const handleResolve = async (decision: "APPROVE_SAFE" | "CONFIRM_VIOLATION") => {
    if (!selectedTicket) return;
    const effectiveLabel = decision === "APPROVE_SAFE" ? "Safe" : groundTruth;
    try {
      const updated = await apiClient.resolveTicket(selectedTicket.id, {
        decision,
        groundTruthLabel: effectiveLabel,
        moderatorNote: note.trim(),
        addToTraining
      });
      const updatedList = tickets.map((x) => (x.id === updated.id ? updated : x));
      setTickets(updatedList);
      setNote("");
      notify(decision === "APPROVE_SAFE" ? "Đã duyệt an toàn và hoàn 100% điểm uy tín." : "Đã xác nhận vi phạm.");

      const nextPending = updatedList.find(
        (x) => x.id !== updated.id && (x.status === "PENDING" || (x.status === "IN_REVIEW" && x.assignedAdminId === user.id))
      );
      if (nextPending) {
        await handleSelectTicket(nextPending, false);
      } else {
        setSelectedTicket(updated);
      }
      void loadSuperAdminData().catch(() => undefined);
      void loadUsersAndRooms().catch(() => undefined);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Xử lý phiếu thất bại.");
    }
  };

  const handleSearchUsers = async (e: FormEvent) => {
    e.preventDefault();
    const res = await apiClient.listAdminUsers(userSearch.trim());
    syncMetaFromAdminUsers(res);
    setFoundUsers(res);
    setUserPage(1);
  };

  const getUserMeta = (u: UserSearchItem): AdminUserMeta =>
    userMetaMap[u.id] ?? {
      role:
        u.id === user.id
          ? user.role
          : u.username.includes("super")
            ? "SUPER_ADMIN"
            : u.username.includes("admin") || u.username.startsWith("mod_")
              ? "ADMIN"
              : "USER",
      trustScore: u.id === user.id ? user.trustScore : 100,
      accountStatus: u.id === user.id ? user.accountStatus : "GOOD"
    };

  const openManageDrawer = (u: UserSearchItem) => {
    const meta = getUserMeta(u);
    const isBanned = meta.accountStatus === "TEMP_BANNED" || meta.accountStatus === "BANNED";
    setDrawerUser(u);
    setTrustInput(meta.trustScore);
    setTrustReason("");
    setBanReasonInput("");
    setBanDuration("24");
    setUserModalTab(isBanned && meta.role !== "SUPER_ADMIN" ? "ban" : "trust");
  };

  const handleAdjustTrust = async (overrideScore?: number) => {
    if (!drawerUser) return;
    const targetScore = overrideScore ?? trustInput;
    setTrustInput(targetScore);
    setUserActionBusy(true);
    try {
      const res = await apiClient.adjustUserTrust(drawerUser.id, targetScore, liftRestriction, trustReason);
      setUserMetaMap((prev) => ({
        ...prev,
        [drawerUser.id]: {
          ...getUserMeta(drawerUser),
          trustScore: res.trustScore,
          accountStatus:
            res.trustScore >= 80
              ? "GOOD"
              : res.trustScore >= 50
                ? "WARNED"
                : res.trustScore >= 20
                  ? "MONITORED"
                  : "MEDIA_RESTRICTED"
        }
      }));
      setTrustReason("");
      notify(`Đã cập nhật độ tin cậy @${drawerUser.username} -> ${res.trustScore}/100`);
      void loadSuperAdminData().catch(() => undefined);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể cập nhật độ tin cậy.");
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleBan = async () => {
    if (!drawerUser) return;
    setUserActionBusy(true);
    try {
      const hrs = banDuration === "perm" ? null : Number(banDuration);
      const reason = banReasonInput.trim() || "Vi phạm quy tắc an toàn nội dung";
      const res = await apiClient.banUser(drawerUser.id, hrs, reason);
      const status = (res.accountStatus as AccountStatus) || (hrs === null ? "BANNED" : "TEMP_BANNED");
      setUserMetaMap((prev) => ({
        ...prev,
        [drawerUser.id]: {
          ...getUserMeta(drawerUser),
          trustScore: 0,
          accountStatus: status,
          banLabel: hrs === null ? "Khóa vĩnh viễn" : hrs === 168 ? "Đang bị khóa (7 ngày)" : "Đang bị khóa (24h)",
          banReason: reason
        }
      }));
      setBanReasonInput("");
      notify(`Đã khóa tài khoản @${drawerUser.username}.`);
      void loadSuperAdminData().catch(() => undefined);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Khóa tài khoản thất bại.");
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleUnban = async () => {
    if (!drawerUser) return;
    setUserActionBusy(true);
    try {
      const res = await apiClient.unbanUser(drawerUser.id, banReasonInput.trim() || "Mở khóa bởi Admin");
      setUserMetaMap((prev) => ({
        ...prev,
        [drawerUser.id]: {
          ...getUserMeta(drawerUser),
          trustScore: res.trustScore,
          accountStatus: "MONITORED",
          banLabel: "",
          banReason: ""
        }
      }));
      setBanReasonInput("");
      notify(`Đã mở khóa @${drawerUser.username} về chế độ giám sát (${res.trustScore}/100).`);
      void loadSuperAdminData().catch(() => undefined);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Mở khóa thất bại.");
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleCreateAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setUserActionBusy(true);
    try {
      const res = await apiClient.createAdminAccount({
        username: newAdminUsername.trim(),
        email: newAdminEmail.trim(),
        password: newAdminPassword,
        displayName: newAdminDisplayName.trim() || newAdminUsername.trim()
      });
      setNewAdminDisplayName("");
      setNewAdminUsername("");
      setNewAdminEmail("");
      setNewAdminPassword("");
      setShowCreateMod(false);
      notify(`Đã tạo tài khoản kiểm duyệt viên @${res.username}`);
      await loadUsersAndRooms();
      void loadSuperAdminData().catch(() => undefined);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể tạo kiểm duyệt viên.");
    } finally {
      setUserActionBusy(false);
    }
  };

  const enqueueManualFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    const valid: QueuedSample[] = [];
    let skippedType = 0;
    let skippedSize = 0;

    for (const file of incoming) {
      const okType = ALLOWED_SAMPLE_MIME.has(file.type) || (!file.type && ALLOWED_SAMPLE_EXT_RE.test(file.name));
      if (!okType) {
        skippedType += 1;
        continue;
      }
      if (file.size > MAX_SAMPLE_BYTES) {
        skippedSize += 1;
        continue;
      }
      valid.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        label: defaultUploadLabel
      });
    }

    if (valid.length > 0) {
      setQueuedSamples((prev) => [...prev, ...valid]);
    }
    if (skippedType > 0 || skippedSize > 0) {
      const reasons: string[] = [];
      if (skippedType > 0) reasons.push(`${skippedType} tệp không đúng định dạng ảnh`);
      if (skippedSize > 0) reasons.push(`${skippedSize} ảnh vượt quá 10 MB`);
      notify(`Đã bỏ qua ${reasons.join(", ")}.`);
    }
    if (manualFileInputRef.current) manualFileInputRef.current.value = "";
  };

  const removeQueuedSample = (id: string) => {
    setQueuedSamples((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((s) => s.id !== id);
    });
  };

  const clearQueuedSamples = () => {
    setQueuedSamples((prev) => {
      prev.forEach((s) => URL.revokeObjectURL(s.previewUrl));
      return [];
    });
    if (manualFileInputRef.current) manualFileInputRef.current.value = "";
  };

  const updateQueuedSampleLabel = (id: string, label: string) => {
    setQueuedSamples((prev) => prev.map((s) => (s.id === id ? { ...s, label } : s)));
  };

  const applyLabelToAllQueued = (label: string) => {
    setDefaultUploadLabel(label);
    setQueuedSamples((prev) => prev.map((s) => ({ ...s, label })));
  };

  const handleUploadManualSamples = async () => {
    if (queuedSamples.length === 0) {
      notify("Vui lòng chọn ít nhất một ảnh để bổ sung mẫu.");
      return;
    }
    const grouped = new Map<string, File[]>();
    for (const item of queuedSamples) {
      const bucket = grouped.get(item.label) ?? [];
      bucket.push(item.file);
      grouped.set(item.label, bucket);
    }

    setUploadingSamples(true);
    try {
      let lastSummary: TrainingSamplesSummary | null = null;
      let totalUploaded = 0;
      const groupParts: string[] = [];

      for (const [label, files] of grouped.entries()) {
        const updated = await apiClient.uploadTrainingSamples(files, label, 1.5);
        lastSummary = updated;
        const added = updated.uploadedCount ?? files.length;
        totalUploaded += added;
        groupParts.push(`${VI_CLASS_LABEL[label] || label}: ${added}`);
      }

      if (lastSummary) {
        setSampleSummary(lastSummary);
        notify(
          `Đã thêm ${totalUploaded} ảnh mẫu (${groupParts.join(", ")}) · ${lastSummary.readyCount} mẫu chờ học (tối thiểu ${lastSummary.minRequired}).`
        );
      }
      clearQueuedSamples();
      void apiClient.listTrainingSamples().then(setSavedSamples).catch(() => undefined);
      void apiClient.listAuditLogs().then(setAuditLogs).catch(() => undefined);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Tải ảnh mẫu thất bại.");
    } finally {
      setUploadingSamples(false);
    }
  };

  const formatSampleSourceVi = (src: string) => {
    if (src === "ADMIN_UPLOAD") return "Thủ công";
    if (src === "VIDEO_FRAME") return "Khung video";
    if (src === "UNCERTAINTY_FLAG") return "AI phân vân";
    return "Duyệt phiếu";
  };

  const handleUpdateSavedSampleLabel = async (sampleId: string, newLabel: string) => {
    setSampleMutatingId(sampleId);
    try {
      const updatedSummary = await apiClient.updateTrainingSampleLabel(sampleId, newLabel);
      setSampleSummary(updatedSummary);
      setSavedSamples((prev) =>
        prev.map((item) => (item.id === sampleId ? { ...item, groundTruthLabel: newLabel } : item))
      );
      notify("Đã cập nhật nhãn mẫu huấn luyện.");
      void apiClient.listAuditLogs().then(setAuditLogs).catch(() => undefined);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể cập nhật nhãn mẫu.");
    } finally {
      setSampleMutatingId(null);
    }
  };

  const handleDeleteSavedSample = async (sampleId: string) => {
    setSampleMutatingId(sampleId);
    try {
      const updatedSummary = await apiClient.deleteTrainingSample(sampleId);
      setSampleSummary(updatedSummary);
      setSavedSamples((prev) => prev.filter((item) => item.id !== sampleId));
      notify("Đã gỡ mẫu khỏi hàng chờ huấn luyện.");
      void apiClient.listAuditLogs().then(setAuditLogs).catch(() => undefined);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể gỡ mẫu.");
    } finally {
      setSampleMutatingId(null);
    }
  };

  const handleRetrainConfirm = async () => {
    setBusy(true);
    try {
      const res = await apiClient.triggerRetrain(retrainTag.trim() || undefined);
      setRetrainTag("");
      setRetrainModalOpen(false);
      const statusStr = String(res.status ?? "OK");
      const f1Val = typeof res.macroF1Score === "number" ? ` · F1=${(res.macroF1Score * 100).toFixed(2)}%` : "";
      const warnStr = res.warning ? ` — ${String(res.warning)}` : "";
      notify(
        statusStr === "DEPLOYED"
          ? `Đã triển khai ${String(res.versionTag ?? "")}${f1Val}`
          : `Từ chối triển khai (giữ bản hiện tại)${f1Val}${warnStr}`
      );
      await loadSuperAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Retrain thất bại.");
    } finally {
      setBusy(false);
    }
  };

  const handleRollbackConfirm = async () => {
    if (!rollbackTarget) return;
    setBusy(true);
    try {
      const res = await apiClient.rollbackModel(rollbackTarget.id);
      setRollbackTarget(null);
      notify(`Đã khôi phục phiên bản ${String(res.versionTag ?? rollbackTarget.versionTag)}`);
      await loadSuperAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Khôi phục phiên bản thất bại.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!config) return;
    const saved = await apiClient.updateAiConfig({
      baseThetaBlur: config.baseThetaBlur,
      baseThetaBlock: config.baseThetaBlock,
      uncertaintyEntropyTau: config.uncertaintyEntropyTau,
      uncertaintyMarginTau: config.uncertaintyMarginTau
    });
    setConfig(saved);
    setSavedConfig(saved);
    notify("Đã lưu ngưỡng kiểm duyệt tự động.");
  };

  const updateBlurValue = (val: number) => {
    if (!config) return;
    const maxBlur = Number((config.baseThetaBlock - 0.05).toFixed(2));
    const clamped = Math.min(maxBlur, Math.max(0.15, Number(val.toFixed(2))));
    setConfig({ ...config, baseThetaBlur: clamped });
  };

  const updateBlockValue = (val: number) => {
    if (!config) return;
    const minBlock = Number((config.baseThetaBlur + 0.05).toFixed(2));
    const clamped = Math.max(minBlock, Math.min(0.98, Number(val.toFixed(2))));
    setConfig({ ...config, baseThetaBlock: clamped });
  };

  // Filtered + Sorted (pending first) + Paginated Tickets
  const filteredTickets = tickets
    .filter((t) => {
      const q = ticketQuery.trim().toLowerCase();
      const senderName = userDir[t.senderId]?.displayName || "";
      const code = formatTicketCode(t.id).toLowerCase();
      const matchText =
        !q ||
        t.id.toLowerCase().includes(q) ||
        code.includes(q) ||
        senderName.toLowerCase().includes(q) ||
        (VI_CLASS_LABEL[t.aiOriginalLabel] || t.aiOriginalLabel).toLowerCase().includes(q);
      if (!matchText) return false;
      if (ticketFilter === "pending") return t.status === "PENDING" || t.status === "IN_REVIEW";
      if (ticketFilter === "appeal") {
        return t.ticketType === "FALSE_POSITIVE_APPEAL" || t.ticketType === "FALSE_NEGATIVE_REPORT";
      }
      if (ticketFilter === "premod") return t.ticketType === "PREMOD_HOLD";
      if (ticketFilter === "resolved") return t.status === "APPROVED_SAFE" || t.status === "CONFIRMED_VIOLATION";
      return true;
    })
    .sort((a, b) => {
      const aResolved = a.status === "APPROVED_SAFE" || a.status === "CONFIRMED_VIOLATION" ? 1 : 0;
      const bResolved = b.status === "APPROVED_SAFE" || b.status === "CONFIRMED_VIOLATION" ? 1 : 0;
      if (aResolved !== bResolved) return aResolved - bResolved;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  const TICKETS_PER_PAGE = 6;
  const ticketTotalPages = Math.max(1, Math.ceil(filteredTickets.length / TICKETS_PER_PAGE));
  const pagedTickets = filteredTickets.slice((ticketPage - 1) * TICKETS_PER_PAGE, ticketPage * TICKETS_PER_PAGE);

  // Filtered + Paginated Users
  const filteredUsers = foundUsers.filter((u) => {
    const meta = getUserMeta(u);
    const isBanned = meta.accountStatus === "TEMP_BANNED" || meta.accountStatus === "BANNED";
    const isLow = meta.trustScore < 50 && !isBanned;
    const matchChip =
      userFilter === "all" ||
      (userFilter === "low" && isLow) ||
      (userFilter === "minor" && u.accountType === "MINOR") ||
      (userFilter === "mod" && (meta.role === "ADMIN" || meta.role === "SUPER_ADMIN")) ||
      (userFilter === "banned" && isBanned);
    const kw = userSearch.trim().toLowerCase();
    const matchKw = !kw || `${u.displayName} @${u.username}`.toLowerCase().includes(kw);
    return matchChip && matchKw;
  });
  const USERS_PER_PAGE = 10;
  const userTotalPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const pagedUsers = filteredUsers.slice((userPage - 1) * USERS_PER_PAGE, userPage * USERS_PER_PAGE);

  // Filtered + Paginated Audit Logs
  const filteredLogs = auditLogs.filter((l) => {
    const q = auditSearch.trim().toLowerCase();
    const actorName = userDir[l.actorId]?.displayName || l.actorRole;
    const formatted = formatAuditLogVi(l, actorName);
    return (
      !q ||
      formatted.badge.toLowerCase().includes(q) ||
      formatted.detail.toLowerCase().includes(q) ||
      actorName.toLowerCase().includes(q)
    );
  });
  const AUDIT_PER_PAGE = 8;
  const auditTotalPages = Math.max(1, Math.ceil(filteredLogs.length / AUDIT_PER_PAGE));
  const pagedLogs = filteredLogs.slice((auditPage - 1) * AUDIT_PER_PAGE, auditPage * AUDIT_PER_PAGE);

  const pendingCount = tickets.filter((t) => t.status === "PENDING" || t.status === "IN_REVIEW").length;
  const activeModel = models.find((m) => m.isActive) ?? models[0];
  const aiProbs = (selectedMsg?.aiMetadata?.probabilities as Record<string, number> | undefined) ?? undefined;
  const videoAnalysis = selectedMsg?.aiMetadata?.video_analysis as VideoAnalysisMetadata | undefined;
  const videoSegments = videoAnalysis?.violated_segments ?? [];
  const activeSegment = videoSegments[activeSegmentIdx] ?? videoSegments[0] ?? null;
  const activeGradcamUrl = activeSegment?.gradcam_url || selectedMsg?.gradcamUrl || null;
  const activeEvidenceUrl = activeSegment?.evidence_frame_url || null;

  const isTicketResolved =
    selectedTicket?.status === "APPROVED_SAFE" || selectedTicket?.status === "CONFIRMED_VIOLATION";
  const isClaimedByOther =
    selectedTicket?.status === "IN_REVIEW" &&
    Boolean(selectedTicket.assignedAdminId) &&
    selectedTicket.assignedAdminId !== user.id;
  const isLocked = selectedTicket != null && (selectedTicket.status === "PENDING" || isClaimedByOther || isTicketResolved);

  const chartData = [...models].reverse().map((m) => ({
    version: m.versionTag,
    macroF1: Number(((m.macroF1Score ?? 0) * 100).toFixed(2))
  }));

  const readySampleCount = sampleSummary?.readyCount ?? 0;
  const minRequiredSamples = sampleSummary?.minRequired ?? 10;
  const isReadyToRetrain = readySampleCount >= minRequiredSamples;
  const manualSourceCount = sampleSummary?.bySource?.ADMIN_UPLOAD ?? 0;
  const reviewSourceCount = Math.max(0, readySampleCount - manualSourceCount);

  const activeFpr = activeModel?.falsePositiveRate ?? null;
  const fprSubtitle =
    activeFpr == null
      ? "Chưa có dữ liệu ảnh bẫy"
      : activeFpr < 0.05
        ? "Rất thấp"
        : activeFpr < 0.12
          ? "Kiểm soát tốt trên ảnh bẫy"
          : "Cần bổ sung ảnh bẫy";

  const rawCm = activeModel?.confusionMatrix as { labels?: unknown; matrix?: unknown } | null | undefined;
  const activeConfusionMatrix =
    rawCm && Array.isArray(rawCm.labels) && Array.isArray(rawCm.matrix) && rawCm.matrix.length > 0
      ? {
          labels: rawCm.labels.map((l) => String(l)),
          matrix: (rawCm.matrix as unknown[]).map((row) =>
            Array.isArray(row) ? row.map((v) => Number(v) || 0) : []
          )
        }
      : null;

  const queuedLabelCounts = queuedSamples.reduce<Record<string, number>>((acc, item) => {
    acc[item.label] = (acc[item.label] ?? 0) + 1;
    return acc;
  }, {});
  const defaultOptionObj =
    SAMPLE_LABEL_OPTIONS.find((opt) => opt.value === defaultUploadLabel) ?? SAMPLE_LABEL_OPTIONS[0];

  const hasUnsavedConfig =
    Boolean(config && savedConfig) &&
    (config?.baseThetaBlur !== savedConfig?.baseThetaBlur ||
      config?.baseThetaBlock !== savedConfig?.baseThetaBlock ||
      config?.uncertaintyEntropyTau !== savedConfig?.uncertaintyEntropyTau ||
      config?.uncertaintyMarginTau !== savedConfig?.uncertaintyMarginTau);

  const activePresetId = config
    ? THRESHOLD_PRESETS.find(
        (p) => Math.abs(p.blur - config.baseThetaBlur) < 0.005 && Math.abs(p.block - config.baseThetaBlock) < 0.005
      )?.id ?? null
    : null;

  const tabTitle =
    tab === "review"
      ? "Duyệt nội dung"
      : tab === "users"
        ? "Quản lý người dùng"
        : tab === "models"
          ? "Mô hình AI & Cấu hình lọc"
          : "Nhật ký hoạt động";

  const selectedSenderInfo = selectedTicket ? userDir[selectedTicket.senderId] : undefined;
  const selectedRoomInfo = selectedTicket ? roomDir[selectedTicket.roomId] : undefined;

  const userStatusMeta = (meta: AdminUserMeta) => {
    if (meta.accountStatus === "TEMP_BANNED" || meta.accountStatus === "BANNED") {
      return { label: meta.banLabel || "Đang bị khóa", cls: "badge-danger", color: "var(--danger)" };
    }
    if (meta.accountStatus === "MEDIA_RESTRICTED") {
      return { label: "Hạn chế gửi ảnh", cls: "badge-danger", color: "var(--danger)" };
    }
    if (meta.accountStatus === "MONITORED") {
      return { label: "Đang giám sát", cls: "badge-warn", color: "var(--warn)" };
    }
    if (meta.accountStatus === "WARNED") {
      return { label: "Cảnh báo", cls: "badge-warn", color: "var(--warn)" };
    }
    return { label: "Hoạt động", cls: "badge-safe", color: "var(--safe)" };
  };

  const drawerMeta = drawerUser ? getUserMeta(drawerUser) : null;
  const drawerStatus = drawerMeta ? userStatusMeta(drawerMeta) : null;
  const drawerIsBanned =
    drawerMeta?.accountStatus === "TEMP_BANNED" || drawerMeta?.accountStatus === "BANNED";

  const blurPct = config ? Math.round(config.baseThetaBlur * 100) : 45;
  const blockPct = config ? Math.round(config.baseThetaBlock * 100) : 80;

  // Nút mở lại thanh điều hướng trái trên desktop khi đang thu gọn.
  const sidebarExpandBtn = sidebarCollapsed ? (
    <button
      type="button"
      className="icon-circle admin-sidebar-toggle-desktop"
      title="Mở thanh điều hướng"
      aria-label="Mở thanh điều hướng"
      onClick={() => setSidebarCollapsed(false)}
    >
      <PanelLeftOpen className="h-4 w-4" />
    </button>
  ) : null;

  return (
    <div
      className={`portal-overlay ${open ? "open" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}
      aria-hidden={!open}
    >
      <div
        className={`admin-sidebar-backdrop ${mobileSidebarOpen ? "open" : ""}`}
        onClick={() => setMobileSidebarOpen(false)}
      />

      <aside className={`admin-sidebar ${mobileSidebarOpen ? "open" : ""} ${sidebarCollapsed ? "collapsed" : ""}`}>
        <div>
          <div className="admin-brand justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src="/logo.svg" alt="AegisChat" width={28} height={28} />
              <div className="min-w-0">
                <div className="font-bold text-sm leading-tight">AegisChat</div>
                <div className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
                  Quản trị hệ thống
                </div>
              </div>
            </div>
            <button
              type="button"
              className="icon-circle admin-sidebar-toggle-desktop"
              title="Ẩn thanh điều hướng"
              aria-label="Ẩn thanh điều hướng"
              onClick={() => setSidebarCollapsed(true)}
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          <div className="admin-nav-list">
            <button
              type="button"
              className={`admin-nav-item ${tab === "review" ? "active" : ""}`}
              onClick={() => {
                setTab("review");
                setMobileSidebarOpen(false);
              }}
            >
              <span className="admin-nav-left">
                <ListChecks className="h-4 w-4" />
                <span>Duyệt nội dung</span>
              </span>
              {pendingCount > 0 && <span className="pill-count">{pendingCount}</span>}
            </button>

            <button
              type="button"
              className={`admin-nav-item ${tab === "users" ? "active" : ""}`}
              onClick={() => {
                setTab("users");
                setMobileSidebarOpen(false);
              }}
            >
              <span className="admin-nav-left">
                <Users className="h-4 w-4" />
                <span>Người dùng</span>
              </span>
            </button>

            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  className={`admin-nav-item ${tab === "models" ? "active" : ""}`}
                  onClick={() => {
                    setTab("models");
                    setMobileSidebarOpen(false);
                  }}
                >
                  <span className="admin-nav-left">
                    <BarChart3 className="h-4 w-4" />
                    <span>Mô hình AI</span>
                  </span>
                </button>

                <button
                  type="button"
                  className={`admin-nav-item ${tab === "audit" ? "active" : ""}`}
                  onClick={() => {
                    setTab("audit");
                    setMobileSidebarOpen(false);
                  }}
                >
                  <span className="admin-nav-left">
                    <FileText className="h-4 w-4" />
                    <span>Nhật ký hoạt động</span>
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="admin-sidebar-foot">
          <div
            className="flex items-center gap-2 px-2 py-1 text-xs font-semibold"
            style={{ color: "var(--text-primary)" }}
            title={`@${user.username} · ${user.displayName}`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--brand)" }} />
            <span className="truncate">{isSuperAdmin ? "Quản trị cấp cao" : "Kiểm duyệt viên"}</span>
          </div>
          <button type="button" className="aegis-btn aegis-btn-subtle w-full" onClick={onClose}>
            <ArrowLeft className="h-4 w-4" />
            Quay lại đoạn chat
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <div className="admin-mobile-bar">
          <div className="flex items-center gap-2 min-w-0">
            <button type="button" className="icon-circle" onClick={() => setMobileSidebarOpen(true)}>
              <Menu className="h-4 w-4" />
            </button>
            <span className="truncate font-bold text-sm">{tabTitle}</span>
          </div>
          <button type="button" className="aegis-btn aegis-btn-sm aegis-btn-subtle" onClick={onClose}>
            Quay lại chat
          </button>
        </div>

        {/* TAB 1: DUYỆT NỘI DUNG */}
        {tab === "review" && (
          <div key="review" className="portal-view no-pad">
            <div className={`review-split ${mobileDetailOpen ? "mobile-detail-open" : ""}`}>
              <div className="queue-pane">
                <div className="queue-head">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {sidebarExpandBtn}
                      <span className="font-bold text-[15px]">Hàng chờ duyệt</span>
                      <span className="aegis-badge badge-neutral badge-count">{filteredTickets.length}</span>
                    </div>
                    <button type="button" className="aegis-btn aegis-btn-sm" onClick={() => void loadTickets()}>
                      Làm mới
                    </button>
                  </div>
                  <div className="search-pill">
                    <Search className="h-3.5 w-3.5 shrink-0" />
                    <input
                      type="text"
                      placeholder="Tìm mã phiếu hoặc người gửi..."
                      value={ticketQuery}
                      onChange={(e) => {
                        setTicketQuery(e.target.value);
                        setTicketPage(1);
                      }}
                    />
                  </div>
                  <div className="filter-chips">
                    {(
                      [
                        ["all", "Tất cả"],
                        ["pending", `Chờ duyệt (${pendingCount})`],
                        ["appeal", "Khiếu nại"],
                        ["premod", "Tạm giữ"],
                        ["resolved", "Đã xử lý"]
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        className={`chip-btn ${ticketFilter === k ? "active" : ""}`}
                        onClick={() => {
                          setTicketFilter(k);
                          setTicketPage(1);
                        }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="queue-list">
                  {pagedTickets.length === 0 ? (
                    <p className="py-10 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                      Hàng chờ hiện đang trống.
                    </p>
                  ) : (
                    pagedTickets.map((t) => {
                      const badge = ticketTypeBadge(t.ticketType);
                      const senderName = userDir[t.senderId]?.displayName || "Người gửi";
                      const isResolvedItem = t.status === "APPROVED_SAFE" || t.status === "CONFIRMED_VIOLATION";
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={`ticket-card ${isResolvedItem ? "resolved" : ""} ${selectedTicket?.id === t.id ? "active" : ""}`}
                          onClick={() => void handleSelectTicket(t)}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="mono font-bold text-xs">{formatTicketCode(t.id)}</span>
                            <span className={`aegis-badge badge-role ${badge.cls}`}>{badge.label}</span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span>{senderName}</span>
                            <span style={{ color: "var(--text-secondary)" }}>
                              {t.mediaType === "VIDEO" ? "Video" : "Ảnh"}
                            </span>
                          </div>
                          <div className="text-[11.5px] mt-0.5 flex items-center justify-between" style={{ color: "var(--text-secondary)" }}>
                            <span>AI nghi ngờ: {VI_CLASS_LABEL[t.aiOriginalLabel] || t.aiOriginalLabel}</span>
                            <span title={new Date(t.createdAt).toLocaleString("vi-VN")}>{relativeTimeVi(t.createdAt)}</span>
                          </div>
                          <div className="mt-1.5">
                            {t.status === "APPROVED_SAFE" ? (
                              <span className="aegis-badge badge-safe">Đã duyệt an toàn</span>
                            ) : t.status === "CONFIRMED_VIOLATION" ? (
                              <span className="aegis-badge badge-danger">Đã xác nhận vi phạm</span>
                            ) : t.status === "IN_REVIEW" && (!t.assignedAdminId || t.assignedAdminId === user.id) ? (
                              <span className="aegis-badge badge-safe">Bạn đang xử lý</span>
                            ) : t.status === "IN_REVIEW" ? (
                              <span className="aegis-badge badge-warn">Đang có người xử lý</span>
                            ) : (
                              <span className="aegis-badge badge-neutral">Chờ duyệt</span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                <AdminPager
                  compact
                  page={ticketPage}
                  totalPages={ticketTotalPages}
                  totalItems={filteredTickets.length}
                  perPage={TICKETS_PER_PAGE}
                  unit="phiếu"
                  onChange={setTicketPage}
                />
              </div>

              <div className="detail-pane">
                {!selectedTicket ? (
                  <div className="aegis-card text-center py-12 text-xs" style={{ color: "var(--text-secondary)" }}>
                    Chọn một phiếu từ hàng chờ bên trái để xem chi tiết.
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          id="review-back-btn"
                          className="aegis-btn aegis-btn-sm mobile-only-btn"
                          onClick={() => setMobileDetailOpen(false)}
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          Hàng chờ
                        </button>
                        <h1 className="text-lg font-bold">Phiếu {formatTicketCode(selectedTicket.id)}</h1>
                        <span className={`aegis-badge badge-role ${ticketTypeBadge(selectedTicket.ticketType).cls}`}>
                          {ticketTypeBadge(selectedTicket.ticketType).label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`aegis-badge ${
                            selectedTicket.status === "IN_REVIEW"
                              ? isClaimedByOther
                                ? "badge-warn"
                                : "badge-safe"
                              : selectedTicket.status === "APPROVED_SAFE"
                                ? "badge-safe"
                                : selectedTicket.status === "CONFIRMED_VIOLATION"
                                  ? "badge-danger"
                                  : "badge-neutral"
                          }`}
                        >
                          {selectedTicket.status === "PENDING"
                            ? "Chưa có người nhận"
                            : selectedTicket.status === "IN_REVIEW"
                              ? isClaimedByOther
                                ? "Admin khác đang xử lý"
                                : "Bạn đang xử lý"
                              : selectedTicket.status === "APPROVED_SAFE"
                                ? "Đã duyệt an toàn"
                                : "Đã xác nhận vi phạm"}
                        </span>
                        {selectedTicket.status === "IN_REVIEW" && (!isClaimedByOther || isSuperAdmin) && (
                          <button
                            type="button"
                            className="aegis-btn aegis-btn-sm aegis-btn-subtle"
                            onClick={() => void handleUnclaim()}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {isClaimedByOther ? "Thu hồi phiếu" : "Hủy nhận phiếu"}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="ticket-meta-grid">
                      <div className="ticket-meta-item">
                        <div className="ticket-meta-icon">
                          <UserIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="ticket-meta-label">Người gửi</div>
                          <div className="ticket-meta-val">
                            {selectedSenderInfo?.displayName || "Người dùng"}
                            {selectedSenderInfo && (
                              <span className="ticket-meta-sub">@{selectedSenderInfo.username}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="ticket-meta-item">
                        <div className="ticket-meta-icon">
                          <MessageSquare className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="ticket-meta-label">Đoạn chat</div>
                          <div className="ticket-meta-val">{selectedRoomName || selectedRoomInfo?.name || "Cuộc trò chuyện"}</div>
                        </div>
                      </div>
                      <div className="ticket-meta-item">
                        <div className="ticket-meta-icon">
                          <Clock className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="ticket-meta-label">Thời gian gửi</div>
                          <div className="ticket-meta-val" title={new Date(selectedTicket.createdAt).toLocaleString("vi-VN")}>
                            {relativeTimeVi(selectedTicket.createdAt)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {!isTicketResolved &&
                      Boolean(selectedTicket.moderatorNote?.trim()) &&
                      (selectedTicket.ticketType === "FALSE_POSITIVE_APPEAL" ||
                        selectedTicket.ticketType === "FALSE_NEGATIVE_REPORT") && (
                        <div
                          className="aegis-card flex items-start gap-2.5"
                          style={{
                            background: "rgba(37, 99, 235, 0.05)",
                            borderColor: "rgba(37, 99, 235, 0.22)"
                          }}
                        >
                          <div
                            className="ticket-meta-icon shrink-0"
                            style={{ background: "rgba(37, 99, 235, 0.12)", color: "#2563EB" }}
                          >
                            <MessageSquare className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold mb-0.5" style={{ color: "#1D4ED8" }}>
                              {selectedTicket.ticketType === "FALSE_POSITIVE_APPEAL"
                                ? "Lý do khiếu nại từ người dùng"
                                : "Lý do báo cáo từ người dùng"}
                            </div>
                            <div
                              className="text-sm whitespace-pre-wrap break-words"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {selectedTicket.moderatorNote!.trim()}
                            </div>
                          </div>
                        </div>
                      )}

                    <div className="aegis-card">
                      <div className="font-bold mb-2.5">Đối sánh Nội dung gốc và Vùng AI chú ý</div>
                      <div className="compare-grid grid grid-cols-2 gap-3">
                        <div className="rounded-xl border overflow-hidden">
                          <div className="h-44 flex items-center justify-center bg-slate-950/5">
                            {selectedMsg?.mediaUrl ? (
                              selectedMsg.messageType === "VIDEO" ? (
                                <video ref={detailVideoRef} src={selectedMsg.mediaUrl} controls className="max-h-44 w-full" />
                              ) : (
                                <button
                                  type="button"
                                  className="compare-img-btn"
                                  onClick={() =>
                                    setLightboxImage({
                                      url: selectedMsg.mediaUrl!,
                                      title: `Nội dung gốc · Phiếu ${formatTicketCode(selectedTicket.id)}`
                                    })
                                  }
                                >
                                  <img src={selectedMsg.mediaUrl} alt="Nội dung gốc" className="max-h-44 w-full object-contain" />
                                  <span className="compare-zoom-hint">Phóng to</span>
                                </button>
                              )
                            ) : activeEvidenceUrl ? (
                              <button
                                type="button"
                                className="compare-img-btn"
                                onClick={() =>
                                  setLightboxImage({
                                    url: activeEvidenceUrl,
                                    title: `Khung hình trích xuất · Phiếu ${formatTicketCode(selectedTicket.id)}`
                                  })
                                }
                              >
                                <img src={activeEvidenceUrl} alt="Khung hình trích xuất" className="max-h-44 w-full object-contain" />
                                <span className="compare-zoom-hint">Phóng to</span>
                              </button>
                            ) : (
                              <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                                Không có URL ảnh gốc
                              </span>
                            )}
                          </div>
                          <div className="px-2.5 py-1.5 text-xs font-semibold" style={{ background: "var(--surface)" }}>
                            Nội dung gốc
                          </div>
                        </div>

                        <div className="rounded-xl border overflow-hidden">
                          <div className="h-44 flex items-center justify-center bg-slate-950/5">
                            {activeGradcamUrl ? (
                              <button
                                type="button"
                                className="compare-img-btn"
                                onClick={() =>
                                  setLightboxImage({
                                    url: activeGradcamUrl,
                                    title: `Vùng AI chú ý (Grad-CAM) · Phiếu ${formatTicketCode(selectedTicket.id)}`
                                  })
                                }
                              >
                                <img src={activeGradcamUrl} alt="Grad-CAM++" className="max-h-44 w-full object-contain" />
                                <span className="compare-zoom-hint">Phóng to</span>
                              </button>
                            ) : (
                              <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                                Chưa có bản đồ nhiệt Grad-CAM
                              </span>
                            )}
                          </div>
                          <div
                            className="px-2.5 py-1.5 text-xs font-semibold flex items-center justify-between gap-2"
                            style={{ background: "var(--surface)" }}
                          >
                            <span>Vùng AI chú ý (Grad-CAM)</span>
                            {activeSegment && (
                              <span className="mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                                {Math.floor(activeSegment.start_sec)}s–{Math.floor(activeSegment.end_sec)}s
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11.5px] mt-2" style={{ color: "var(--text-secondary)" }}>
                        Vùng màu đỏ càng đậm là vị trí khiến AI nghi ngờ nhiều nhất.
                      </div>

                      {selectedTicket.mediaType === "VIDEO" && (
                        <div className="mt-3 pt-3 border-t">
                          <VideoTimelinePanel
                            segments={videoSegments}
                            moments={selectedMsg?.mediaPayload?.key_moments}
                            durationSeconds={selectedMsg?.mediaPayload?.duration_seconds}
                            activeIndex={activeSegmentIdx}
                            onSelectSegment={(_seg, idx) => setActiveSegmentIdx(idx)}
                            onSeek={(sec) => {
                              if (detailVideoRef.current) {
                                detailVideoRef.current.currentTime = sec;
                                void detailVideoRef.current.play().catch(() => undefined);
                              }
                            }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="split-2">
                      <div className="aegis-card">
                        <div className="font-bold mb-3">Kết quả phân tích của AI</div>
                        {["Safe", "Blood_Gore", "Weapon_Threat", "Fighting_Assault"].map((cls) => {
                          const pct = Math.round((aiProbs?.[cls] ?? 0) * 100);
                          const fill =
                            cls === "Safe"
                              ? "var(--safe)"
                              : cls === "Blood_Gore"
                                ? "var(--danger)"
                                : cls === "Weapon_Threat"
                                  ? "var(--warn)"
                                  : "var(--brand)";
                          return (
                            <div key={cls} className="bar-row">
                              <span>{VI_CLASS_LABEL[cls]}</span>
                              <div className="bar-bg">
                                <div className="bar-fill" style={{ width: `${pct}%`, background: fill }} />
                              </div>
                              <span className="mono">{pct}%</span>
                            </div>
                          );
                        })}
                      </div>

                      {isTicketResolved ? (
                        <div className="aegis-card resolved-summary-card">
                          <div className="space-y-3">
                            <div className="font-bold">Kết quả kiểm duyệt</div>
                            <div
                              className={`resolved-summary-banner ${
                                selectedTicket.status === "APPROVED_SAFE" ? "safe" : "danger"
                              }`}
                            >
                              {selectedTicket.status === "APPROVED_SAFE" ? (
                                <CheckCircle2 className="h-5 w-5 shrink-0" />
                              ) : (
                                <ShieldAlert className="h-5 w-5 shrink-0" />
                              )}
                              <div>
                                <div className="font-bold text-sm">
                                  {selectedTicket.status === "APPROVED_SAFE"
                                    ? "Đã duyệt an toàn"
                                    : "Đã xác nhận vi phạm"}
                                </div>
                                <div className="text-xs opacity-90">
                                  Nhãn chuẩn:{" "}
                                  <strong>
                                    {VI_CLASS_LABEL[selectedTicket.humanGroundTruthLabel || ""] ||
                                      selectedTicket.humanGroundTruthLabel ||
                                      "—"}
                                  </strong>
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span style={{ color: "var(--text-secondary)" }}>Thời điểm xử lý</span>
                                <span className="font-medium">
                                  {selectedTicket.resolvedAt
                                    ? new Date(selectedTicket.resolvedAt).toLocaleString("vi-VN")
                                    : "—"}
                                </span>
                              </div>
                              <div>
                                <div style={{ color: "var(--text-secondary)" }} className="mb-0.5">
                                  Ghi chú kiểm duyệt viên
                                </div>
                                <div
                                  className="px-2.5 py-2 rounded-lg"
                                  style={{ background: "var(--surface)", color: "var(--text-primary)" }}
                                >
                                  {selectedTicket.moderatorNote?.trim() || "Không có ghi chú"}
                                </div>
                              </div>
                            </div>
                          </div>

                          {isSuperAdmin && (
                            <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                              Nếu đã tích đưa vào học lại, ảnh mẫu đang hiển thị ở tab <strong>Mô hình AI</strong>.
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className={`aegis-card verdict-card ${isLocked ? "locked" : ""}`}>
                          <div className="verdict-gate">
                            <div className="verdict-gate-icon">
                              <ShieldCheck className="h-5 w-5" />
                            </div>
                            <div className="font-bold text-sm">
                              {isClaimedByOther
                                ? "Phiếu đang được kiểm duyệt viên khác xử lý"
                                : "Nhận phiếu để bắt đầu duyệt"}
                            </div>
                            <div className="text-xs max-w-xs" style={{ color: "var(--text-secondary)" }}>
                              Nhận phiếu sẽ khóa xử lý cho bạn, tránh kiểm duyệt viên khác thao tác trùng.
                            </div>
                            {selectedTicket.status === "PENDING" && (
                              <button
                                type="button"
                                className="aegis-btn aegis-btn-primary verdict-gate-btn"
                                onClick={() => void handleClaim()}
                              >
                                Nhận xử lý phiếu này
                              </button>
                            )}
                            {isClaimedByOther && isSuperAdmin && (
                              <button
                                type="button"
                                className="aegis-btn aegis-btn-subtle verdict-gate-btn"
                                onClick={() => void handleUnclaim()}
                              >
                                <RotateCcw className="h-4 w-4" />
                                Thu hồi về hàng chờ
                              </button>
                            )}
                          </div>

                          <div className="verdict-form-wrap">
                            <div>
                              <div className="font-bold mb-2.5">Quyết định của bạn</div>
                              <label className="field-label">
                                <span>Loại vi phạm (khi xác nhận vi phạm)</span>
                              </label>
                              <select
                                className="field-input"
                                value={groundTruth}
                                onChange={(e) => setGroundTruth(e.target.value)}
                                disabled={isLocked}
                              >
                                <option value="Blood_Gore">Máu me / Thương tích</option>
                                <option value="Weapon_Threat">Vũ khí / Đe dọa</option>
                                <option value="Fighting_Assault">Bạo lực / Xô xát</option>
                                <option value="Safe">An toàn (Không vi phạm)</option>
                              </select>
                              <label className="field-label">Ghi chú xử lý (tùy chọn)</label>
                              <input
                                className="field-input"
                                placeholder="Ví dụ: Ảnh sinh hoạt bình thường..."
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                disabled={isLocked}
                              />
                              <label className="flex items-center gap-2 text-xs mt-1">
                                <input
                                  type="checkbox"
                                  checked={addToTraining}
                                  onChange={(e) => setAddToTraining(e.target.checked)}
                                  disabled={isLocked}
                                />
                                <span>Đưa mẫu vào hàng đợi học cải thiện AI</span>
                              </label>
                            </div>

                            <div className="flex gap-2">
                              <button
                                type="button"
                                className="aegis-btn aegis-btn-safe flex-1"
                                disabled={isLocked}
                                title="Tự động ghi nhận An toàn và chuyển sang phiếu kế tiếp"
                                onClick={() => void handleResolve("APPROVE_SAFE")}
                              >
                                Duyệt an toàn (Hoàn điểm)
                              </button>
                              <button
                                type="button"
                                className="aegis-btn aegis-btn-danger flex-1"
                                disabled={isLocked}
                                onClick={() => void handleResolve("CONFIRM_VIOLATION")}
                              >
                                Xác nhận vi phạm
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: NGƯỜI DÙNG */}
        {tab === "users" && (
          <div key="users" className="portal-view users-view">
            <div className="admin-toolbar">
              <div className="flex items-center gap-2.5">
                {sidebarExpandBtn}
                <div>
                  <h1 className="text-xl font-bold">Quản lý người dùng</h1>
                  <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Quản lý tài khoản thành viên, trạng thái tuân thủ và phân quyền kiểm duyệt.
                  </p>
                </div>
              </div>
              <form onSubmit={(e) => void handleSearchUsers(e)} className="flex gap-2 items-center">
                <div
                  className="search-pill"
                  style={{ flex: "0 0 260px", background: "var(--card-bg)", border: "1px solid var(--line-border)" }}
                >
                  <Search className="h-3.5 w-3.5 shrink-0" />
                  <input
                    type="text"
                    placeholder="Tìm theo tên hoặc @username..."
                    value={userSearch}
                    onChange={(e) => {
                      setUserSearch(e.target.value);
                      setUserPage(1);
                    }}
                  />
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-primary"
                    onClick={() => setShowCreateMod(true)}
                  >
                    <UserPlus className="h-4 w-4" />
                    Kiểm duyệt viên
                  </button>
                )}
              </form>
            </div>

            <div className="filter-chips">
              {(
                [
                  ["all", `Tất cả (${foundUsers.length})`],
                  ["low", "Cần chú ý"],
                  ["minor", "Trẻ em"],
                  ["mod", "Kiểm duyệt viên"],
                  ["banned", "Đang bị khóa"]
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`chip-btn ${userFilter === k ? "active" : ""}`}
                  onClick={() => {
                    setUserFilter(k);
                    setUserPage(1);
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="aegis-card users-table-card">
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Người dùng</th>
                      <th>Vai trò</th>
                      <th>Độ tin cậy</th>
                      <th>Trạng thái</th>
                      <th style={{ textAlign: "right" }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-6 text-xs" style={{ color: "var(--text-secondary)" }}>
                          Không tìm thấy người dùng phù hợp.
                        </td>
                      </tr>
                    ) : (
                      pagedUsers.map((u) => {
                        const meta = getUserMeta(u);
                        const sm = userStatusMeta(meta);
                        const roleLabel =
                          meta.role === "SUPER_ADMIN"
                            ? "Quản trị cấp cao"
                            : meta.role === "ADMIN"
                              ? "Kiểm duyệt viên"
                              : "Thành viên";
                        return (
                          <tr key={u.id}>
                            <td>
                              <div className="user-cell">
                                <AdminUserAvatar
                                  userId={u.id}
                                  displayName={u.displayName}
                                  avatarObjectKey={u.avatarObjectKey}
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 font-semibold">
                                    <span>{u.displayName}</span>
                                    {u.accountType === "MINOR" && (
                                      <span
                                        className="aegis-badge badge-minor"
                                        title="Tài khoản dưới 18 tuổi — Tự động bật Khiên bảo vệ chặt"
                                      >
                                        <ShieldCheck className="h-3 w-3 shrink-0" />
                                        Trẻ em
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                                    @{u.username}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td>
                              {meta.role === "USER" ? (
                                <span style={{ color: "var(--text-secondary)" }}>{roleLabel}</span>
                              ) : (
                                <span
                                  className={`aegis-badge badge-role ${meta.role === "SUPER_ADMIN" ? "badge-superadmin" : "badge-brand"}`}
                                >
                                  {roleLabel}
                                </span>
                              )}
                            </td>
                            <td>
                              <div className="trust-meter">
                                <div className="trust-bar-bg">
                                  <div
                                    className="trust-bar-fill"
                                    style={{ width: `${meta.trustScore}%`, background: sm.color }}
                                  />
                                </div>
                                <span className="mono text-xs font-semibold" style={{ color: sm.color }}>
                                  {meta.trustScore}/100
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className={`aegis-badge ${sm.cls}`}>{sm.label}</span>
                            </td>
                            <td style={{ textAlign: "right" }}>
                              {u.id === user.id ? (
                                <span
                                  className="inline-flex items-center justify-center px-2 text-xs font-medium"
                                  style={{ height: 30, color: "var(--text-secondary)" }}
                                >
                                  Bạn
                                </span>
                              ) : (
                                <button type="button" className="aegis-btn aegis-btn-sm" onClick={() => openManageDrawer(u)}>
                                  Quản lý
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <AdminPager
                page={userPage}
                totalPages={userTotalPages}
                totalItems={filteredUsers.length}
                perPage={USERS_PER_PAGE}
                unit="người dùng"
                onChange={setUserPage}
              />
            </div>
          </div>
        )}

        {/* TAB 3: MÔ HÌNH AI */}
        {tab === "models" && isSuperAdmin && (
          <div key="models" className="portal-view">
            <div className="admin-toolbar">
              <div className="flex items-center gap-2.5">
                {sidebarExpandBtn}
                <div>
                  <h1 className="text-xl font-bold">Mô hình AI &amp; Cấu hình lọc</h1>
                  <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Học tăng cường từ các phiếu kiểm duyệt viên đã xác nhận và tinh chỉnh ngưỡng lọc tự động.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="aegis-btn aegis-btn-primary"
                disabled={busy}
                onClick={() => setRetrainModalOpen(true)}
              >
                <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
                <span>{busy ? "Đang huấn luyện..." : "Huấn luyện cập nhật AI"}</span>
                {!busy && isReadyToRetrain && (
                  <span className="retrain-count-pill">
                    {readySampleCount} mẫu
                  </span>
                )}
              </button>
            </div>

            <div className="kpi-grid">
              <div className="aegis-card kpi-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Phiên bản đang dùng
                  </span>
                  <span className="kpi-icon-pill">
                    <Cpu className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="text-2xl font-bold mono">{activeModel?.versionTag ?? "—"}</div>
                <div className="text-xs" style={{ color: "var(--safe)" }}>
                  Đang hoạt động ổn định
                </div>
              </div>

              <div className="aegis-card kpi-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Độ chính xác (Macro-F1)
                  </span>
                  <span className="kpi-icon-pill">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="text-2xl font-bold mono">
                  {activeModel?.macroF1Score != null ? `${(activeModel.macroF1Score * 100).toFixed(2)}%` : "—"}
                </div>
                <div
                  className="text-xs"
                  style={{ color: activeModel?.macroF1Score != null ? "var(--safe)" : "var(--text-secondary)" }}
                >
                  {activeModel?.macroF1Score != null ? "Hiệu năng chuẩn sản phẩm" : "Chưa có dữ liệu"}
                </div>
              </div>

              <div className="aegis-card kpi-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Tỷ lệ chặn nhầm
                  </span>
                  <span className="kpi-icon-pill">
                    <Activity className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="text-2xl font-bold mono">
                  {activeFpr != null ? `${(activeFpr * 100).toFixed(2)}%` : "—"}
                </div>
                <div
                  className="text-xs"
                  style={{
                    color: activeFpr != null && activeFpr >= 0.12 ? "var(--warn)" : "var(--text-secondary)"
                  }}
                >
                  {fprSubtitle}
                </div>
              </div>

              <div className="aegis-card kpi-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Mẫu mới chờ học
                  </span>
                  <span className="kpi-icon-pill">
                    <Layers className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold mono">{readySampleCount}</span>
                  <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                    mẫu
                  </span>
                </div>
                <div
                  className="text-xs"
                  style={{ color: isReadyToRetrain ? "var(--safe)" : "var(--text-secondary)" }}
                >
                  {isReadyToRetrain
                    ? "Sẵn sàng huấn luyện"
                    : `Tối thiểu ${minRequiredSamples} mẫu để huấn luyện`}
                </div>
              </div>
            </div>

            <div className="aegis-card space-y-3">
              <div>
                <div className="font-bold">Bổ sung &amp; gán nhãn mẫu huấn luyện</div>
                <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                  Kéo thả hoặc chọn nhiều ảnh (JPEG/PNG/WEBP, tối đa 10 MB/ảnh). Gán nhãn mặc định bên dưới hoặc chỉnh riêng từng ảnh trước khi tải lên.
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="sample-label-pills">
                  {SAMPLE_LABEL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`sample-label-pill ${defaultUploadLabel === opt.value ? "active" : ""}`}
                      onClick={() => setDefaultUploadLabel(opt.value)}
                    >
                      <span className="sample-dot" style={{ background: opt.color }} />
                      <span>{opt.label}</span>
                      <span className="mono" style={{ opacity: 0.72 }}>
                        {sampleSummary?.byLabel?.[opt.value] ?? 0}
                      </span>
                    </button>
                  ))}
                </div>
                {queuedSamples.length > 0 && (
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-sm aegis-btn-subtle"
                    onClick={() => applyLabelToAllQueued(defaultUploadLabel)}
                  >
                    Áp nhãn “{defaultOptionObj.shortLabel}” cho cả {queuedSamples.length} ảnh
                  </button>
                )}
              </div>

              <input
                ref={manualFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files) enqueueManualFiles(e.target.files);
                }}
              />
              <div
                role="button"
                tabIndex={0}
                className={`sample-dropzone ${isDropDragging ? "dragging" : ""}`}
                onClick={() => manualFileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    manualFileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDropDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDropDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDropDragging(false);
                  if (e.dataTransfer.files) enqueueManualFiles(e.dataTransfer.files);
                }}
              >
                <Upload className="h-5 w-5" style={{ color: "var(--brand)" }} />
                <div className="text-sm font-semibold">
                  Kéo thả ảnh vào đây hoặc nhấn để chọn tệp
                </div>
                <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  Ảnh thêm mới sẽ mặc định gắn nhãn <strong>{defaultOptionObj.label}</strong> (bạn có thể đổi nhãn từng ảnh ngay bên dưới)
                </div>
              </div>

              {queuedSamples.length > 0 && (
                <>
                  <div className="sample-preview-grid">
                    {queuedSamples.map((item) => (
                      <div key={item.id} className="sample-preview-card">
                        <div className="sample-preview-thumb-wrap">
                          <img src={item.previewUrl} alt={item.file.name} className="sample-preview-thumb" />
                          <button
                            type="button"
                            className="sample-remove-btn"
                            aria-label={`Bỏ ảnh ${item.file.name}`}
                            disabled={uploadingSamples}
                            onClick={() => removeQueuedSample(item.id)}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="sample-preview-name" title={item.file.name}>
                          {item.file.name}
                        </div>
                        <select
                          className="sample-label-select"
                          aria-label={`Nhãn cho ảnh ${item.file.name}`}
                          value={item.label}
                          disabled={uploadingSamples}
                          onChange={(e) => updateQueuedSampleLabel(item.id, e.target.value)}
                        >
                          {SAMPLE_LABEL_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="sample-upload-footer">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                      <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                        Sẵn sàng tải {queuedSamples.length} ảnh:
                      </span>
                      {SAMPLE_LABEL_OPTIONS.filter((opt) => (queuedLabelCounts[opt.value] ?? 0) > 0).map((opt) => (
                        <span key={opt.value} className="aegis-badge badge-count badge-neutral">
                          <span className="sample-dot" style={{ background: opt.color }} />
                          {opt.shortLabel}: {queuedLabelCounts[opt.value]}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="aegis-btn aegis-btn-subtle"
                        disabled={uploadingSamples}
                        onClick={clearQueuedSamples}
                      >
                        Xóa hết
                      </button>
                      <button
                        type="button"
                        className="aegis-btn aegis-btn-primary"
                        disabled={uploadingSamples}
                        onClick={() => void handleUploadManualSamples()}
                      >
                        <Upload className={`h-4 w-4 ${uploadingSamples ? "animate-pulse" : ""}`} />
                        {uploadingSamples ? "Đang tải lên..." : `Tải lên ${queuedSamples.length} mẫu`}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div className="saved-samples-divider space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-sm">
                    Kho mẫu đang chờ học ({savedSamples.length})
                  </div>
                  <div className="filter-chips">
                    <button
                      type="button"
                      className={`chip-btn ${savedFilter === "ALL" ? "active" : ""}`}
                      onClick={() => setSavedFilter("ALL")}
                    >
                      Tất cả
                    </button>
                    {SAMPLE_LABEL_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`chip-btn ${savedFilter === opt.value ? "active" : ""}`}
                        onClick={() => setSavedFilter(opt.value)}
                      >
                        {opt.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const visibleSavedSamples =
                    savedFilter === "ALL"
                      ? savedSamples
                      : savedSamples.filter((s) => s.groundTruthLabel === savedFilter);
                  if (savedSamples.length === 0) {
                    return (
                      <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                        Chưa có mẫu nào trong hàng chờ. Hãy duyệt phiếu ở mục Duyệt nội dung hoặc tải ảnh lên ở trên.
                      </div>
                    );
                  }
                  if (visibleSavedSamples.length === 0) {
                    return (
                      <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                        Không có mẫu nào thuộc nhãn đang lọc.
                      </div>
                    );
                  }
                  return (
                    <div className="sample-preview-grid">
                      {visibleSavedSamples.map((s) => (
                        <div key={s.id} className="sample-preview-card">
                          <div className="sample-preview-thumb-wrap">
                            {s.previewUrl ? (
                              <img src={s.previewUrl} alt={s.groundTruthLabel} className="sample-preview-thumb" />
                            ) : (
                              <div
                                className="w-full h-full flex items-center justify-center text-[11px]"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Không có ảnh
                              </div>
                            )}
                            <span className="sample-source-pill">{formatSampleSourceVi(s.sampleSource)}</span>
                            <button
                              type="button"
                              className="sample-remove-btn"
                              aria-label="Gỡ mẫu khỏi hàng chờ"
                              disabled={sampleMutatingId === s.id}
                              onClick={() => void handleDeleteSavedSample(s.id)}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div
                            className="flex items-center justify-between gap-1 text-[11px]"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <span>{relativeTimeVi(s.createdAt)}</span>
                            <span className="mono">×{Number(s.sampleWeight).toFixed(1)}</span>
                          </div>
                          <select
                            className="sample-label-select"
                            aria-label="Đổi nhãn mẫu huấn luyện"
                            value={s.groundTruthLabel}
                            disabled={sampleMutatingId === s.id}
                            onChange={(e) => void handleUpdateSavedSampleLabel(s.id, e.target.value)}
                          >
                            {SAMPLE_LABEL_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="split-2">
              <div className="aegis-card flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                  <div className="font-bold">Hiệu năng mô hình</div>
                  <div className="card-seg-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={perfView === "f1"}
                      className={`card-seg-tab ${perfView === "f1" ? "active" : ""}`}
                      onClick={() => setPerfView("f1")}
                    >
                      Biểu đồ F1
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={perfView === "cm"}
                      className={`card-seg-tab ${perfView === "cm" ? "active" : ""}`}
                      onClick={() => setPerfView("cm")}
                    >
                      Ma trận nhầm lẫn
                    </button>
                  </div>
                </div>

                {perfView === "f1" ? (
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 18, right: 12, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="version" fontSize={12} />
                        <YAxis domain={[0, 100]} fontSize={12} />
                        <Tooltip formatter={(val: number) => [`${val.toFixed(2)}%`, "Macro-F1"]} />
                        <Bar dataKey="macroF1" name="Macro F1 (%)" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={52} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : activeConfusionMatrix ? (
                  <div className="flex flex-col gap-2">
                    <div style={{ overflowX: "auto" }}>
                      <table className="cm-table">
                        <thead>
                          <tr>
                            <th className="cm-row-head">Thật \ Dự đoán</th>
                            {activeConfusionMatrix.labels.map((lbl) => {
                              const opt = SAMPLE_LABEL_OPTIONS.find((o) => o.value === lbl);
                              return <th key={lbl}>{opt?.shortLabel ?? VI_CLASS_LABEL[lbl] ?? lbl}</th>;
                            })}
                          </tr>
                        </thead>
                        <tbody>
                          {activeConfusionMatrix.matrix.map((row, rIdx) => {
                            const rowSum = row.reduce((sum, v) => sum + v, 0) || 1;
                            const rowLabel = activeConfusionMatrix.labels[rIdx] ?? `C${rIdx}`;
                            const rowOpt = SAMPLE_LABEL_OPTIONS.find((o) => o.value === rowLabel);
                            return (
                              <tr key={rowLabel}>
                                <th className="cm-row-head">{rowOpt?.shortLabel ?? VI_CLASS_LABEL[rowLabel] ?? rowLabel}</th>
                                {row.map((val, cIdx) => {
                                  const ratio = val / rowSum;
                                  const isDiag = rIdx === cIdx;
                                  const bg = isDiag
                                    ? `rgba(22, 163, 74, ${Math.min(0.42, Math.max(0.14, ratio * 0.42)).toFixed(2)})`
                                    : val > 0
                                      ? `rgba(220, 38, 38, ${Math.min(0.32, Math.max(0.08, ratio * 1.4)).toFixed(2)})`
                                      : "var(--surface)";
                                  return (
                                    <td
                                      key={`${rIdx}-${cIdx}`}
                                      className="cm-cell mono"
                                      style={{ background: bg }}
                                      title={`${rowLabel} → ${activeConfusionMatrix.labels[cIdx]}: ${val} ảnh (${(ratio * 100).toFixed(1)}%)`}
                                    >
                                      {val}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      Hàng: Nhãn thật · Cột: AI dự đoán (tập Golden Test) · Bản {activeModel?.versionTag ?? "—"}
                    </div>
                  </div>
                ) : (
                  <div
                    className="h-52 flex items-center justify-center text-xs rounded-lg"
                    style={{ background: "var(--surface)", color: "var(--text-secondary)" }}
                  >
                    Chưa có ma trận nhầm lẫn cho phiên bản hiện tại.
                  </div>
                )}
              </div>

              <div className="aegis-card flex flex-col" style={{ padding: 0, overflow: "hidden" }}>
                <div className="px-4 py-3 font-bold border-b">Lịch sử phiên bản</div>
                <div className="table-scroll compact-table flex-1">
                  <table>
                    <thead>
                      <tr>
                        <th>Phiên bản</th>
                        <th>F1</th>
                        <th>Tốc độ</th>
                        <th>Trạng thái</th>
                        <th style={{ textAlign: "right" }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {models.map((m) => (
                        <tr key={m.id}>
                          <td>
                            <div className="mono font-semibold">{m.versionTag}</div>
                            <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                              {relativeTimeVi(m.createdAt)} · +{m.newSampleCount} mẫu
                            </div>
                          </td>
                          <td className="mono">{m.macroF1Score != null ? `${(m.macroF1Score * 100).toFixed(2)}%` : "-"}</td>
                          <td className="mono">{m.avgLatencyMs != null ? `${m.avgLatencyMs}ms` : "-"}</td>
                          <td>
                            <span className={`aegis-badge ${m.isActive ? "badge-safe" : "badge-neutral"}`}>
                              {m.isActive ? "Đang dùng" : m.deployStatus === "ROLLED_BACK" ? "Bản cũ" : m.deployStatus}
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            {m.isActive ? (
                              <span
                                className="inline-flex items-center justify-center px-2 text-xs font-medium"
                                style={{ height: 30, color: "var(--text-secondary)" }}
                              >
                                Mặc định
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="aegis-btn aegis-btn-sm"
                                disabled={busy}
                                onClick={() => setRollbackTarget(m)}
                              >
                                <RotateCcw className="h-3 w-3" />
                                Khôi phục
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {config && (
              <form onSubmit={(e) => void handleSaveConfig(e)} className="aegis-card space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">Ngưỡng kiểm duyệt tự động</span>
                      {hasUnsavedConfig && <span className="aegis-badge badge-warn">Có thay đổi chưa lưu</span>}
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      Chọn mức bảo vệ nhanh hoặc kéo thanh trượt để chia vùng An toàn / Làm mờ / Chặn.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {hasUnsavedConfig && (
                      <button
                        type="button"
                        className="aegis-btn aegis-btn-subtle"
                        onClick={() => savedConfig && setConfig(savedConfig)}
                      >
                        Hoàn tác
                      </button>
                    )}
                    <button type="submit" className="aegis-btn aegis-btn-primary">
                      <Save className="h-4 w-4" />
                      Lưu cấu hình
                    </button>
                  </div>
                </div>

                {/* Presets 1-click */}
                <div className="preset-pills">
                  {THRESHOLD_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`preset-pill ${activePresetId === p.id ? "active" : ""}`}
                      title={p.desc}
                      onClick={() => setConfig({ ...config, baseThetaBlur: p.blur, baseThetaBlock: p.block })}
                    >
                      {p.label} ({p.blur.toFixed(2)} / {p.block.toFixed(2)})
                    </button>
                  ))}
                </div>

                {/* Visual 3-zone bar */}
                <div className="space-y-1.5">
                  <div className="threshold-spectrum">
                    <div className="tz-safe" style={{ width: `${blurPct}%` }} title={`An toàn: 0.00 – ${config.baseThetaBlur.toFixed(2)}`} />
                    <div
                      className="tz-blur"
                      style={{ width: `${Math.max(2, blockPct - blurPct)}%` }}
                      title={`Làm mờ cảnh báo: ${config.baseThetaBlur.toFixed(2)} – ${config.baseThetaBlock.toFixed(2)}`}
                    />
                    <div
                      className="tz-block"
                      style={{ width: `${Math.max(2, 100 - blockPct)}%` }}
                      title={`Tự động chặn: ${config.baseThetaBlock.toFixed(2)} – 1.00`}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    <span>An toàn (0 – {config.baseThetaBlur.toFixed(2)})</span>
                    <span>
                      Làm mờ ({config.baseThetaBlur.toFixed(2)} – {config.baseThetaBlock.toFixed(2)})
                    </span>
                    <span>Tự động chặn ({config.baseThetaBlock.toFixed(2)} – 1.00)</span>
                  </div>
                </div>

                {/* Sliders + compact numeric pills */}
                <div className="threshold-grid grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="threshold-slider-card">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[13px]">Ngưỡng làm mờ cảnh báo</div>
                        <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                          Che mờ ảnh/video đối với người dùng bật bộ lọc
                        </div>
                      </div>
                      <input
                        className="compact-num-input mono"
                        type="number"
                        step="0.01"
                        min="0.15"
                        max={(config.baseThetaBlock - 0.05).toFixed(2)}
                        value={config.baseThetaBlur}
                        onChange={(e) => updateBlurValue(Number(e.target.value))}
                      />
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={Math.max(0.2, Number((config.baseThetaBlock - 0.05).toFixed(2)))}
                      step={0.01}
                      value={config.baseThetaBlur}
                      onChange={(e) => updateBlurValue(Number(e.target.value))}
                      className="aegis-range"
                    />
                  </div>

                  <div className="threshold-slider-card">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[13px]">Ngưỡng tự động chặn</div>
                        <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                          Chặn tuyệt đối ngay khi AI chắc chắn vi phạm
                        </div>
                      </div>
                      <input
                        className="compact-num-input mono"
                        type="number"
                        step="0.01"
                        min={(config.baseThetaBlur + 0.05).toFixed(2)}
                        max="0.98"
                        value={config.baseThetaBlock}
                        onChange={(e) => updateBlockValue(Number(e.target.value))}
                      />
                    </div>
                    <input
                      type="range"
                      min={Math.min(0.95, Number((config.baseThetaBlur + 0.05).toFixed(2)))}
                      max={0.98}
                      step={0.01}
                      value={config.baseThetaBlock}
                      onChange={(e) => updateBlockValue(Number(e.target.value))}
                      className="aegis-range"
                    />
                  </div>
                </div>

                {/* Collapsible Advanced Active Learning Settings */}
                <div className="pt-1">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold"
                    style={{ color: "var(--text-secondary)" }}
                    onClick={() => setShowAdvancedThresholds((v) => !v)}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Tùy chỉnh nâng cao (Độ bất định Active Learning)</span>
                    {showAdvancedThresholds ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                  {showAdvancedThresholds && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2.5">
                      <div className="threshold-slider-card">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-xs">Ngưỡng phân vân Entropy</div>
                            <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                              Gửi Admin duyệt khi AI phân vân (mặc định 0.75)
                            </div>
                          </div>
                          <input
                            className="compact-num-input mono"
                            type="number"
                            step="0.01"
                            value={config.uncertaintyEntropyTau}
                            onChange={(e) => setConfig({ ...config, uncertaintyEntropyTau: Number(e.target.value) })}
                          />
                        </div>
                      </div>
                      <div className="threshold-slider-card">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-xs">Ngưỡng khoảng cách Margin</div>
                            <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                              Chênh lệch tối thiểu An toàn/Vi phạm (mặc định 0.15)
                            </div>
                          </div>
                          <input
                            className="compact-num-input mono"
                            type="number"
                            step="0.01"
                            value={config.uncertaintyMarginTau}
                            onChange={(e) => setConfig({ ...config, uncertaintyMarginTau: Number(e.target.value) })}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {/* TAB 4: NHẬT KÝ HOẠT ĐỘNG */}
        {tab === "audit" && isSuperAdmin && (
          <div key="audit" className="portal-view">
            <div className="admin-toolbar">
              <div className="flex items-center gap-2.5">
                {sidebarExpandBtn}
                <div>
                  <h1 className="text-xl font-bold">Nhật ký hoạt động quản trị</h1>
                  <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Lưu lại toàn bộ thao tác duyệt phiếu, điều chỉnh điểm uy tín và cập nhật mô hình AI.
                  </p>
                </div>
              </div>
              <div
                className="search-pill"
                style={{ flex: "0 0 280px", background: "var(--card-bg)", border: "1px solid var(--line-border)" }}
              >
                <Search className="h-3.5 w-3.5 shrink-0" />
                <input
                  type="text"
                  placeholder="Tìm theo người hoặc hành động..."
                  value={auditSearch}
                  onChange={(e) => {
                    setAuditSearch(e.target.value);
                    setAuditPage(1);
                  }}
                />
              </div>
            </div>

            <div className="aegis-card" style={{ padding: 0, overflow: "hidden" }}>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Người thực hiện</th>
                      <th>Hành động</th>
                      <th>Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center py-6 text-xs" style={{ color: "var(--text-secondary)" }}>
                          Chưa có nhật ký hoạt động nào.
                        </td>
                      </tr>
                    ) : (
                      pagedLogs.map((log) => {
                        const actorName =
                          userDir[log.actorId]?.displayName ||
                          (log.actorRole === "SUPER_ADMIN" ? "Quản trị viên" : "Kiểm duyệt viên");
                        const formatted = formatAuditLogVi(log, actorName);
                        return (
                          <tr key={log.id}>
                            <td
                              className="mono text-xs whitespace-nowrap"
                              title={new Date(log.createdAt).toLocaleString("vi-VN")}
                            >
                              {relativeTimeVi(log.createdAt)}
                            </td>
                            <td className="font-medium">{actorName}</td>
                            <td>
                              <span className={`aegis-badge ${formatted.cls}`}>{formatted.badge}</span>
                            </td>
                            <td className="text-xs">{formatted.detail}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <AdminPager
                page={auditPage}
                totalPages={auditTotalPages}
                totalItems={filteredLogs.length}
                perPage={AUDIT_PER_PAGE}
                unit="bản ghi"
                onChange={setAuditPage}
              />
            </div>
          </div>
        )}
      </div>

      {/* Confirm Modal: Huấn luyện cập nhật AI */}
      {retrainModalOpen && (
        <div className="confirm-modal-backdrop" onClick={() => !busy && setRetrainModalOpen(false)}>
          <div className="confirm-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-header">
              <div className="confirm-header-main">
                <span className="confirm-icon-badge brand">
                  <RefreshCw className={`h-5 w-5 ${busy ? "animate-spin" : ""}`} />
                </span>
                <h3 className="confirm-title">Cập nhật mô hình AI</h3>
              </div>
              <button
                type="button"
                className="icon-circle shrink-0"
                style={{ width: 32, height: 32 }}
                disabled={busy}
                aria-label="Đóng"
                onClick={() => setRetrainModalOpen(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="confirm-body">
              <p className="confirm-desc">
                Hệ thống sẽ dùng{" "}
                <strong>
                  {readySampleCount} mẫu chờ học
                </strong>{" "}
                (từ duyệt phiếu: {reviewSourceCount}, tải thủ công: {manualSourceCount}) kết hợp Experience Replay để
                tinh chỉnh lớp phân loại và kiểm định trên tập Golden Test trước khi phát hành.
              </p>
              {!isReadyToRetrain && (
                <p
                  className="confirm-note"
                  style={{ background: "var(--warn-bg)", color: "var(--warn)", borderColor: "transparent" }}
                >
                  Cần tối thiểu {minRequiredSamples} mẫu chờ học để huấn luyện (còn thiếu{" "}
                  {minRequiredSamples - readySampleCount} mẫu). Hãy duyệt thêm phiếu ở mục Duyệt nội dung hoặc tải thêm
                  ảnh mẫu ở bảng trên.
                </p>
              )}
              <div>
                <label className="field-label">Tên phiên bản mới (tùy chọn)</label>
                <input
                  className="field-input"
                  placeholder="Để trống để tự tăng (vd: v1.1.0)"
                  value={retrainTag}
                  onChange={(e) => setRetrainTag(e.target.value)}
                  style={{ marginBottom: 0 }}
                />
              </div>
            </div>
            <div className="confirm-footer">
              <button
                type="button"
                className="aegis-btn aegis-btn-subtle"
                disabled={busy}
                onClick={() => setRetrainModalOpen(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="aegis-btn aegis-btn-primary"
                disabled={busy || !isReadyToRetrain}
                onClick={() => void handleRetrainConfirm()}
              >
                <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
                {busy ? "Đang huấn luyện & kiểm định..." : "Bắt đầu huấn luyện"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Modal: Khôi phục phiên bản */}
      {rollbackTarget && (
        <div className="confirm-modal-backdrop" onClick={() => !busy && setRollbackTarget(null)}>
          <div className="confirm-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-header">
              <div className="confirm-header-main">
                <span className="confirm-icon-badge brand">
                  <RotateCcw className="h-5 w-5" />
                </span>
                <h3 className="confirm-title">Khôi phục phiên bản mô hình?</h3>
              </div>
              <button
                type="button"
                className="icon-circle shrink-0"
                style={{ width: 32, height: 32 }}
                disabled={busy}
                aria-label="Đóng"
                onClick={() => setRollbackTarget(null)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="confirm-body">
              <p className="confirm-desc">
                Bạn muốn đưa toàn bộ hệ thống kiểm duyệt về phiên bản{" "}
                <strong className="mono">{rollbackTarget.versionTag}</strong>?
              </p>
              <p className="confirm-note">
                Thay đổi sẽ có hiệu lực ngay lập tức đối với mọi ảnh và video gửi mới.
              </p>
            </div>
            <div className="confirm-footer">
              <button
                type="button"
                className="aegis-btn aegis-btn-subtle"
                disabled={busy}
                onClick={() => setRollbackTarget(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="aegis-btn aegis-btn-primary"
                disabled={busy}
                onClick={() => void handleRollbackConfirm()}
              >
                <RotateCcw className="h-4 w-4" />
                {busy ? "Đang khôi phục..." : "Khôi phục phiên bản"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Quản lý người dùng (2 tab gọn, căn giữa màn hình) */}
      {drawerUser && drawerMeta && drawerStatus && (
        <div className="confirm-modal-backdrop" onClick={() => !userActionBusy && setDrawerUser(null)}>
          <div
            className="confirm-modal-card user-modal-card"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="confirm-header">
              <div className="user-cell min-w-0">
                <AdminUserAvatar
                  userId={drawerUser.id}
                  displayName={drawerUser.displayName}
                  avatarObjectKey={drawerUser.avatarObjectKey}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-bold text-[15px]">
                    <span className="truncate">{drawerUser.displayName}</span>
                    {drawerUser.accountType === "MINOR" && (
                      <span
                        className="aegis-badge badge-minor"
                        title="Tài khoản dưới 18 tuổi — Tự động bật Khiên bảo vệ chặt"
                      >
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        Trẻ em
                      </span>
                    )}
                  </div>
                  <div className="mono text-xs" style={{ color: "var(--text-secondary)" }}>
                    @{drawerUser.username}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="icon-circle shrink-0"
                style={{ width: 32, height: 32 }}
                disabled={userActionBusy}
                aria-label="Đóng"
                onClick={() => setDrawerUser(null)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="confirm-body">
              <div className="user-modal-summary">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`aegis-badge badge-role ${
                        drawerMeta.role === "SUPER_ADMIN"
                          ? "badge-superadmin"
                          : drawerMeta.role === "ADMIN"
                            ? "badge-brand"
                            : "badge-neutral"
                      }`}
                    >
                      {drawerMeta.role === "SUPER_ADMIN"
                        ? "Quản trị cấp cao"
                        : drawerMeta.role === "ADMIN"
                          ? "Kiểm duyệt viên"
                          : "Thành viên"}
                    </span>
                    <span className={`aegis-badge ${drawerStatus.cls}`}>{drawerStatus.label}</span>
                  </div>
                  <span className="mono text-xs font-bold" style={{ color: drawerStatus.color }}>
                    {drawerMeta.trustScore} / 100
                  </span>
                </div>
                <div className="trust-bar-bg w-full" style={{ height: 6 }}>
                  <div
                    className="trust-bar-fill"
                    style={{ width: `${drawerMeta.trustScore}%`, background: drawerStatus.color }}
                  />
                </div>
                {drawerUser.accountType === "MINOR" && (
                  <div className="text-[11.5px]" style={{ color: "#0F766E" }}>
                    Tài khoản dưới 18 tuổi — hệ thống luôn bật chế độ bảo vệ tối đa.
                  </div>
                )}
              </div>

              {drawerMeta.role !== "SUPER_ADMIN" && (
                <div className="modal-tab-bar" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={userModalTab === "trust"}
                    className={`modal-tab-btn ${userModalTab === "trust" ? "active" : ""}`}
                    onClick={() => setUserModalTab("trust")}
                  >
                    Độ tin cậy
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={userModalTab === "ban"}
                    className={`modal-tab-btn danger ${userModalTab === "ban" ? "active" : ""}`}
                    onClick={() => setUserModalTab("ban")}
                  >
                    {drawerIsBanned ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                  </button>
                </div>
              )}

              {userModalTab === "trust" || drawerMeta.role === "SUPER_ADMIN" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                      Mức điểm điều chỉnh nhanh
                    </span>
                    <span className="mono text-xs font-bold" style={{ color: "var(--brand)" }}>
                      {trustInput}/100
                    </span>
                  </div>
                  <div className="preset-pills">
                    <button
                      type="button"
                      className={`preset-pill ${trustInput === 80 ? "active" : ""}`}
                      onClick={() => setTrustInput(80)}
                    >
                      Tốt (80)
                    </button>
                    <button
                      type="button"
                      className={`preset-pill ${trustInput === 40 ? "active" : ""}`}
                      onClick={() => setTrustInput(40)}
                    >
                      Giám sát (40)
                    </button>
                    <button
                      type="button"
                      className={`preset-pill ${trustInput === 15 ? "active" : ""}`}
                      onClick={() => setTrustInput(15)}
                    >
                      Hạn chế (15)
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={trustInput}
                    onChange={(e) => setTrustInput(Number(e.target.value))}
                    className="aegis-range"
                  />
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={liftRestriction}
                      onChange={(e) => setLiftRestriction(e.target.checked)}
                    />
                    <span>Gỡ hạn chế &amp; khôi phục gửi ảnh/video</span>
                  </label>
                  <div>
                    <label className="field-label">Lý do điều chỉnh</label>
                    <input
                      className="field-input"
                      placeholder="Nhập lý do (tùy chọn)..."
                      value={trustReason}
                      onChange={(e) => setTrustReason(e.target.value)}
                      style={{ marginBottom: 0 }}
                    />
                  </div>
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-primary w-full"
                    disabled={userActionBusy}
                    onClick={() => void handleAdjustTrust()}
                  >
                    {userActionBusy ? "Đang cập nhật..." : "Cập nhật điểm uy tín"}
                  </button>
                </div>
              ) : drawerIsBanned ? (
                <div className="space-y-3">
                  <div
                    className="p-3 rounded-xl text-xs space-y-1"
                    style={{ background: "var(--danger-bg)", color: "var(--danger)" }}
                  >
                    <div className="font-bold">{drawerStatus.label}</div>
                    <div>Lý do: {drawerMeta.banReason || "Vi phạm quy định an toàn cộng đồng"}</div>
                  </div>
                  <div>
                    <label className="field-label">Ghi chú mở khóa</label>
                    <input
                      className="field-input"
                      placeholder="Ví dụ: Đã xác minh nhầm lẫn..."
                      value={banReasonInput}
                      onChange={(e) => setBanReasonInput(e.target.value)}
                      style={{ marginBottom: 0 }}
                    />
                  </div>
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-safe w-full"
                    disabled={userActionBusy}
                    onClick={() => void handleUnban()}
                  >
                    {userActionBusy ? "Đang xử lý..." : "Mở khóa tài khoản"}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="field-label">Thời hạn khóa</label>
                    <div className="duration-pills">
                      {(
                        [
                          ["24", "24 giờ"],
                          ["168", "7 ngày"],
                          ["perm", "Vĩnh viễn"]
                        ] as const
                      ).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          className={`duration-pill ${banDuration === val ? "active" : ""}`}
                          onClick={() => setBanDuration(val)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="field-label">Lý do khóa</label>
                    <input
                      className="field-input"
                      placeholder="Ví dụ: Cố tình gửi nội dung bạo lực..."
                      value={banReasonInput}
                      onChange={(e) => setBanReasonInput(e.target.value)}
                      style={{ marginBottom: 0 }}
                    />
                  </div>
                  <button
                    type="button"
                    className="aegis-btn aegis-btn-danger w-full"
                    disabled={userActionBusy}
                    onClick={() => void handleBan()}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {userActionBusy ? "Đang xử lý..." : "Khóa tài khoản"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Tạo tài khoản Kiểm duyệt viên (chỉ SUPER_ADMIN) */}
      {isSuperAdmin && showCreateMod && (
        <div className="confirm-modal-backdrop" onClick={() => !userActionBusy && setShowCreateMod(false)}>
          <form
            className="confirm-modal-card user-modal-card"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreateAdmin(e)}
          >
            <div className="confirm-header">
              <div className="confirm-header-main">
                <span className="confirm-icon-badge brand">
                  <UserPlus className="h-5 w-5" />
                </span>
                <h3 className="confirm-title">Tạo tài khoản Kiểm duyệt viên</h3>
              </div>
              <button
                type="button"
                className="icon-circle shrink-0"
                style={{ width: 32, height: 32 }}
                disabled={userActionBusy}
                aria-label="Đóng"
                onClick={() => setShowCreateMod(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="confirm-body">
              <div>
                <label className="field-label">Tên hiển thị (tùy chọn)</label>
                <input
                  className="field-input"
                  placeholder="vd: Nguyễn Văn A"
                  value={newAdminDisplayName}
                  onChange={(e) => setNewAdminDisplayName(e.target.value)}
                  style={{ marginBottom: 0 }}
                />
              </div>
              <div>
                <label className="field-label">Tên đăng nhập (username)</label>
                <input
                  className="field-input"
                  placeholder="vd: mod_02"
                  value={newAdminUsername}
                  onChange={(e) => setNewAdminUsername(e.target.value)}
                  required
                  style={{ marginBottom: 0 }}
                />
              </div>
              <div>
                <label className="field-label">Email</label>
                <input
                  className="field-input"
                  type="email"
                  placeholder="vd: mod02@aegischat.vn"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  required
                  style={{ marginBottom: 0 }}
                />
              </div>
              <div>
                <label className="field-label">Mật khẩu</label>
                <input
                  className="field-input"
                  type="password"
                  placeholder="Tối thiểu 6 ký tự"
                  minLength={6}
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  required
                  style={{ marginBottom: 0 }}
                />
              </div>
              <p className="confirm-note">
                Tài khoản mới có vai trò <strong>Kiểm duyệt viên (ADMIN)</strong>, được phép duyệt phiếu nội dung và
                quản lý thành viên.
              </p>
            </div>
            <div className="confirm-footer">
              <button
                type="button"
                className="aegis-btn aegis-btn-subtle"
                disabled={userActionBusy}
                onClick={() => setShowCreateMod(false)}
              >
                Hủy
              </button>
              <button type="submit" className="aegis-btn aegis-btn-primary" disabled={userActionBusy}>
                <UserPlus className="h-4 w-4" />
                {userActionBusy ? "Đang tạo..." : "Tạo tài khoản"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox phóng to ảnh đối sánh */}
      {lightboxImage && (
        <div
          className="admin-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="flex items-center justify-between gap-4 w-full max-w-5xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-semibold text-sm">{lightboxImage.title}</span>
            <button
              type="button"
              className="icon-circle"
              style={{ background: "rgba(255,255,255,0.16)", color: "#FFFFFF" }}
              aria-label="Đóng ảnh phóng to"
              onClick={() => setLightboxImage(null)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <img
            src={lightboxImage.url}
            alt={lightboxImage.title}
            className="admin-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {toast && <div className="aegis-toast">{toast}</div>}
    </div>
  );
}
