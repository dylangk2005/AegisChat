/**
 * Lớp giao tiếp HTTP tập trung tới Backend Spring Boot (cổng 8088).
 * Tự động đọc Access JWT từ localStorage, gắn header Authorization và chuẩn hóa lỗi qua {@link ApiError}.
 */
import type { AuthResponse, ChatRoom, FolderStatus, FriendshipItem, PresenceStatus, RegisterResponse, RoomMemberProfile, UserProfile, UserSearchItem } from "@/types/chat";
import type { ChatMessageView, TrustScoreLogItem } from "@/types/moderation";
import type { AdminUserItem, AiGlobalConfig, AuditLogItem, ModelVersionItem, ModerationTicketItem, TrainingSampleItem, TrainingSamplesSummary } from "@/types/admin";

const LEGACY_ACCESS_TOKEN_KEY = "aegis_access_token";
const LEGACY_REFRESH_TOKEN_KEY = "aegis_refresh_token";
const LEGACY_USER_PROFILE_KEY = "aegis_user_profile";

// [SECURITY] Dọn sạch token cũ từng lưu trong localStorage; từ nay Access Token chỉ nằm trong RAM
// và Refresh Token nằm trong HttpOnly Cookie do Backend quản lý.
try {
  localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
  localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY);
  localStorage.removeItem(LEGACY_USER_PROFILE_KEY);
} catch {
  // ignore storage errors in restricted environments
}

let inMemoryAccessToken: string | null = null;
let inMemoryUser: UserProfile | null = null;
let sessionExpiredHandler: (() => void) | null = null;
let inFlightRefresh: Promise<AuthResponse | null> | null = null;

export const apiStorage = {
  getAccessToken: (): string | null => inMemoryAccessToken,
  getRefreshToken: (): string | null => null,
  getUser: (): UserProfile | null => inMemoryUser,
  setSession: (auth: AuthResponse): void => {
    inMemoryAccessToken = auth.accessToken || null;
    inMemoryUser = auth.userProfile;
  },
  setUser: (user: UserProfile): void => {
    inMemoryUser = user;
  },
  setOnSessionExpired: (cb: (() => void) | null): void => {
    sessionExpiredHandler = cb;
  },
  clear: (): void => {
    inMemoryAccessToken = null;
    inMemoryUser = null;
  }
};

export function getUserAvatarUrl(userId?: string | null, avatarObjectKey?: string | null): string | null {
  if (!userId || !avatarObjectKey) return null;
  return `/api/v1/users/${userId}/avatar?v=${encodeURIComponent(avatarObjectKey)}`;
}

export function getRoomAvatarUrl(roomId?: string | null, avatarObjectKey?: string | null): string | null {
  if (!roomId || !avatarObjectKey) return null;
  return `/api/v1/rooms/${roomId}/avatar?v=${encodeURIComponent(avatarObjectKey)}`;
}

export class ApiError extends Error {
  status: number;
  code: string;
  numericCode?: number;
  traceId?: string;
  details?: Record<string, unknown>;
  constructor(
    status: number,
    message: string,
    code = "SYSTEM_INTERNAL_ERROR",
    numericCode?: number,
    traceId?: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.numericCode = numericCode;
    this.traceId = traceId;
    this.details = details;
  }
}

/**
 * Gọi single-flight `/api/v1/auth/refresh` dựa trên HttpOnly Cookie để khôi phục/xoay vòng Access Token trong RAM.
 */
async function performRefresh(): Promise<AuthResponse | null> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = (async () => {
    try {
      const res = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        credentials: "include"
      });
      if (!res.ok) {
        apiStorage.clear();
        return null;
      }
      const auth = (await res.json()) as AuthResponse;
      apiStorage.setSession(auth);
      return auth;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();
  return inFlightRefresh;
}

/**
 * Wrapper gọi API REST chuẩn hóa header JWT, HttpOnly Cookie (`credentials: "include"`),
 * tự động làm mới Access Token 1 lần khi gặp 401 và bóc tách lỗi qua {@link ApiError}.
 */
async function request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const token = apiStorage.getAccessToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, { ...init, headers, credentials: "include" });

  // Tự động xoay vòng Access Token 1 lần nếu hết hạn (bỏ qua nhóm auth public)
  if (res.status === 401 && !retried && !path.startsWith("/api/v1/auth/")) {
    const refreshed = await performRefresh();
    if (refreshed) {
      return request<T>(path, init, true);
    }
    sessionExpiredHandler?.();
  }

  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    let code = "SYSTEM_INTERNAL_ERROR";
    let numericCode: number | undefined;
    let traceId: string | undefined;
    let details: Record<string, unknown> | undefined;
    try {
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        code?: string;
        numericCode?: number;
        traceId?: string;
        details?: Record<string, unknown>;
      };
      msg = data.message || data.error || msg;
      if (data.code) code = data.code;
      if (typeof data.numericCode === "number") numericCode = data.numericCode;
      if (data.traceId) traceId = data.traceId;
      if (data.details && typeof data.details === "object") details = data.details;
    } catch {
      // keep status text
    }
    throw new ApiError(res.status, msg, code, numericCode, traceId, details);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const apiClient = {
  // Auth & Profile
  login: (usernameOrEmail: string, password: string, rememberMe = false) =>
    request<AuthResponse>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ usernameOrEmail, password, rememberMe })
    }),
  getGoogleAuthConfig: () =>
    request<{ enabled: boolean; clientId: string }>("/api/v1/auth/google/config"),
  googleAuth: (payload: {
    idToken: string;
    rememberMe?: boolean;
    dateOfBirth?: string;
    username?: string;
    displayName?: string;
  }) =>
    request<{
      status: "AUTHENTICATED" | "NEEDS_ONBOARDING";
      accessToken?: string | null;
      userProfile?: UserProfile | null;
      onboarding?: { email: string; displayName: string; suggestedUsername: string } | null;
    }>("/api/v1/auth/google", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  refreshSession: performRefresh,
  logout: async (): Promise<void> => {
    try {
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "include"
      });
    } finally {
      apiStorage.clear();
    }
  },
  forgotPassword: (email: string) =>
    request<{ email: string; expiresInSeconds: number; resendCooldownSeconds: number; message: string }>(
      "/api/v1/auth/forgot-password",
      {
        method: "POST",
        body: JSON.stringify({ email })
      }
    ),
  verifyResetOtp: (email: string, code: string) =>
    request<{ resetToken: string; expiresInSeconds: number; message: string }>(
      "/api/v1/auth/verify-reset-otp",
      {
        method: "POST",
        body: JSON.stringify({ email, code })
      }
    ),
  resetPassword: (email: string, resetToken: string, newPassword: string) =>
    request<void>("/api/v1/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ email, resetToken, newPassword })
    }),
  register: (payload: { username: string; email: string; password: string; dateOfBirth: string; displayName?: string }) =>
    request<RegisterResponse>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  verifyEmail: (email: string, code: string) =>
    request<AuthResponse>("/api/v1/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ email, code })
    }),
  resendVerification: (email: string) =>
    request<RegisterResponse>("/api/v1/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email })
    }),
  me: () => request<UserProfile>("/api/v1/users/me"),
  updateProfile: (displayName: string) =>
    request<UserProfile>("/api/v1/users/me/profile", {
      method: "PATCH",
      body: JSON.stringify({ displayName })
    }),
  changePassword: async (currentPassword: string, newPassword: string): Promise<AuthResponse> => {
    const rotated = await request<AuthResponse>("/api/v1/users/me/password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword })
    });
    apiStorage.setSession(rotated);
    return rotated;
  },
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<UserProfile>("/api/v1/users/me/avatar", {
      method: "POST",
      body: form
    });
  },
  deleteAvatar: () =>
    request<UserProfile>("/api/v1/users/me/avatar", {
      method: "DELETE"
    }),
  updateShield: (personalShield: "ON" | "OFF") =>
    request<UserProfile>("/api/v1/users/me/shield", {
      method: "PATCH",
      body: JSON.stringify({ personalShield })
    }),
  trustHistory: () => request<TrustScoreLogItem[]>("/api/v1/users/me/trust-history"),
  searchUsers: (q: string) => request<UserSearchItem[]>(`/api/v1/users/search?q=${encodeURIComponent(q)}`),
  queryPresence: (userIds: string[]) =>
    request<Record<string, PresenceStatus>>("/api/v1/presence/query", {
      method: "POST",
      body: JSON.stringify({ userIds })
    }),

  // Friends
  listFriends: () => request<FriendshipItem[]>("/api/v1/friends"),
  listFriendRequests: (direction: "INCOMING" | "OUTGOING" = "INCOMING") =>
    request<FriendshipItem[]>(`/api/v1/friends/requests?direction=${direction}`),
  sendFriendRequest: (addresseeId: string) =>
    request<FriendshipItem>("/api/v1/friends/requests", {
      method: "POST",
      body: JSON.stringify({ addresseeId })
    }),
  acceptFriendRequest: (id: string) =>
    request<FriendshipItem>(`/api/v1/friends/requests/${id}/accept`, { method: "POST" }),
  rejectFriendRequest: (id: string) =>
    request<void>(`/api/v1/friends/requests/${id}/reject`, { method: "POST" }),
  unfriend: (friendUserId: string) =>
    request<void>(`/api/v1/friends/${friendUserId}`, { method: "DELETE" }),

  // Rooms & Media
  listRooms: (folder: FolderStatus = "INBOX") => request<ChatRoom[]>(`/api/v1/rooms?folder=${folder}`),
  searchRooms: (q: string) => request<ChatRoom[]>(`/api/v1/rooms/search?q=${encodeURIComponent(q)}`),
  listMutualGroups: (targetUserId: string) => request<ChatRoom[]>(`/api/v1/rooms/mutual/${targetUserId}`),
  createRoom: (roomType: "DIRECT" | "GROUP", name: string | null, memberIds: string[]) =>
    request<ChatRoom>("/api/v1/rooms", {
      method: "POST",
      body: JSON.stringify({ roomType, name, memberIds })
    }),
  createGroupRoom: (name: string, memberIds: string[]) =>
    request<ChatRoom>("/api/v1/rooms", {
      method: "POST",
      body: JSON.stringify({ roomType: "GROUP", name, memberIds })
    }),
  listMessages: (roomId: string, size = 50) =>
    request<ChatMessageView[]>(`/api/v1/rooms/${roomId}/messages?size=${size}`),
  getMessageDownloadUrl: (roomId: string, messageId: string) =>
    request<{ downloadUrl: string; fileName: string }>(
      `/api/v1/rooms/${roomId}/messages/${messageId}/download-url`
    ),
  updateMemberState: (
    roomId: string,
    folderStatus?: FolderStatus,
    isMuted?: boolean,
    isPinned?: boolean,
    markedUnread?: boolean
  ) =>
    request<Record<string, unknown>>(`/api/v1/rooms/${roomId}/member-state`, {
      method: "PATCH",
      body: JSON.stringify({ folderStatus, isMuted, isPinned, markedUnread })
    }),
  clearRoomHistory: (roomId: string) =>
    request<void>(`/api/v1/rooms/${roomId}/clear`, {
      method: "POST"
    }),
  reopenRoom: (roomId: string) =>
    request<ChatRoom>(`/api/v1/rooms/${roomId}/reopen`, {
      method: "POST"
    }),
  listRoomMembers: (roomId: string) =>
    request<RoomMemberProfile[]>(`/api/v1/rooms/${roomId}/members`),
  addRoomMembers: (roomId: string, memberIds: string[]) =>
    request<RoomMemberProfile[]>(`/api/v1/rooms/${roomId}/members`, {
      method: "POST",
      body: JSON.stringify({ memberIds })
    }),
  removeRoomMember: (roomId: string, targetUserId: string) =>
    request<RoomMemberProfile[]>(`/api/v1/rooms/${roomId}/members/${targetUserId}`, {
      method: "DELETE"
    }),
  transferRoomOwner: (roomId: string, newOwnerId: string) =>
    request<RoomMemberProfile[]>(`/api/v1/rooms/${roomId}/transfer-owner`, {
      method: "POST",
      body: JSON.stringify({ newOwnerId })
    }),
  leaveGroupRoom: (roomId: string) =>
    request<void>(`/api/v1/rooms/${roomId}/leave`, {
      method: "POST"
    }),
  updateRoom: (roomId: string, payload: { name?: string; themeColor?: string }) =>
    request<ChatRoom>(`/api/v1/rooms/${roomId}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    }),
  uploadRoomAvatar: (roomId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<ChatRoom>(`/api/v1/rooms/${roomId}/avatar`, {
      method: "POST",
      body: form
    });
  },
  deleteRoomAvatar: (roomId: string) =>
    request<ChatRoom>(`/api/v1/rooms/${roomId}/avatar`, {
      method: "DELETE"
    }),
  markRoomRead: (roomId: string) =>
    request<void>(`/api/v1/rooms/${roomId}/read`, {
      method: "POST"
    }),
  ackDeliveredAll: () =>
    request<void>("/api/v1/rooms/ack-delivered", {
      method: "POST"
    }),
  updateMemberNickname: (roomId: string, targetUserId: string, nickname: string) =>
    request<RoomMemberProfile[]>(`/api/v1/rooms/${roomId}/members/${targetUserId}/nickname`, {
      method: "PATCH",
      body: JSON.stringify({ nickname })
    }),
  uploadMedia: (roomId: string, mediaType: "IMAGE" | "VIDEO", file: File) => {
    const form = new FormData();
    form.append("roomId", roomId);
    form.append("mediaType", mediaType);
    form.append("file", file);
    return request<{ messageId: string; moderationStatus: string }>("/api/v1/messages/media", {
      method: "POST",
      body: form
    });
  },
  submitAppeal: (msgId: string, ticketType: "FALSE_POSITIVE_APPEAL" | "FALSE_NEGATIVE_REPORT", reason: string) =>
    request<{ ticketId: string; status: string }>(`/api/v1/messages/${msgId}/appeal`, {
      method: "POST",
      body: JSON.stringify({ ticketType, reason })
    }),

  // Admin & Super Admin
  listTickets: (status?: string) =>
    request<ModerationTicketItem[]>(status ? `/api/v1/admin/tickets?status=${status}` : "/api/v1/admin/tickets"),
  getTicketDetail: (id: string) =>
    request<{ ticket: ModerationTicketItem; message: ChatMessageView | null; roomName?: string | null }>(`/api/v1/admin/tickets/${id}`),
  claimTicket: (id: string) =>
    request<ModerationTicketItem>(`/api/v1/admin/tickets/${id}/claim`, { method: "POST" }),
  unclaimTicket: (id: string) =>
    request<ModerationTicketItem>(`/api/v1/admin/tickets/${id}/unclaim`, { method: "POST" }),
  resolveTicket: (
    id: string,
    payload: {
      decision: "APPROVE_SAFE" | "CONFIRM_VIOLATION" | "SAFE" | "VIOLATION" | "REJECT";
      groundTruthLabel: string;
      moderatorNote: string;
      addToTraining: boolean;
    }
  ) =>
    request<ModerationTicketItem>(`/api/v1/admin/tickets/${id}/resolve`, {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  listAdminUsers: (q = "") =>
    request<AdminUserItem[]>(`/api/v1/admin/users?q=${encodeURIComponent(q)}`),
  adjustUserTrust: (userId: string, newTrustScore: number, liftMediaRestriction: boolean, reason: string) =>
    request<{ userId: string; trustScore: number }>(`/api/v1/admin/users/${userId}/trust-score`, {
      method: "PATCH",
      body: JSON.stringify({ newTrustScore, liftMediaRestriction, reason })
    }),
  banUser: (userId: string, durationHours: number | null, reason: string) =>
    request<{ userId: string; accountStatus: string }>(`/api/v1/admin/users/${userId}/ban`, {
      method: "POST",
      body: JSON.stringify({ durationHours, reason })
    }),
  unbanUser: (userId: string, reason: string) =>
    request<{ userId: string; trustScore: number; accountStatus: string }>(`/api/v1/admin/users/${userId}/unban`, {
      method: "POST",
      body: JSON.stringify({ reason })
    }),
  getAiConfig: () => request<AiGlobalConfig>("/api/v1/super-admin/ai/config"),
  updateAiConfig: (payload: Partial<AiGlobalConfig>) =>
    request<AiGlobalConfig>("/api/v1/super-admin/ai/config", {
      method: "PUT",
      body: JSON.stringify(payload)
    }),
  listModels: () => request<ModelVersionItem[]>("/api/v1/super-admin/ai/models"),
  listTrainingSamples: () => request<TrainingSampleItem[]>("/api/v1/super-admin/ai/samples"),
  getTrainingSamplesSummary: () => request<TrainingSamplesSummary>("/api/v1/super-admin/ai/samples/summary"),
  updateTrainingSampleLabel: (sampleId: string, groundTruthLabel: string) =>
    request<TrainingSamplesSummary>(`/api/v1/super-admin/ai/samples/${sampleId}`, {
      method: "PATCH",
      body: JSON.stringify({ groundTruthLabel })
    }),
  deleteTrainingSample: (sampleId: string) =>
    request<TrainingSamplesSummary>(`/api/v1/super-admin/ai/samples/${sampleId}`, {
      method: "DELETE"
    }),
  uploadTrainingSamples: (files: File[], groundTruthLabel: string, sampleWeight = 1.5) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    form.append("groundTruthLabel", groundTruthLabel);
    form.append("sampleWeight", String(sampleWeight));
    return request<TrainingSamplesSummary>("/api/v1/super-admin/ai/samples", {
      method: "POST",
      body: form
    });
  },
  triggerRetrain: (targetVersionTag?: string) =>
    request<Record<string, unknown>>("/api/v1/super-admin/ai/retrain", {
      method: "POST",
      body: JSON.stringify({ targetVersionTag: targetVersionTag || null })
    }),
  rollbackModel: (versionId: string) =>
    request<Record<string, unknown>>(`/api/v1/super-admin/ai/rollback/${versionId}`, { method: "POST" }),
  listAuditLogs: () => request<AuditLogItem[]>("/api/v1/super-admin/audit-logs"),
  createAdminAccount: (payload: { username: string; email: string; password: string; displayName: string }) =>
    request<{ id: string; username: string; role: string }>("/api/v1/super-admin/admins", {
      method: "POST",
      body: JSON.stringify(payload)
    })
};
