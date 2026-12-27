/**
 * Lớp giao tiếp HTTP tập trung tới Backend Spring Boot (cổng 8088).
 * Tự động đọc Access JWT từ localStorage, gắn header Authorization và chuẩn hóa lỗi qua {@link ApiError}.
 */
import type { AuthResponse, ChatRoom, FolderStatus, FriendshipItem, RegisterResponse, RoomMemberProfile, UserProfile, UserSearchItem } from "@/types/chat";
import type { ChatMessageView, TrustScoreLogItem } from "@/types/moderation";
import type { AiGlobalConfig, AuditLogItem, ModelVersionItem, ModerationTicketItem } from "@/types/admin";

const ACCESS_TOKEN_KEY = "aegis_access_token";
const REFRESH_TOKEN_KEY = "aegis_refresh_token";
const USER_PROFILE_KEY = "aegis_user_profile";

export const apiStorage = {
  getAccessToken: (): string | null => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: (): string | null => localStorage.getItem(REFRESH_TOKEN_KEY),
  getUser: (): UserProfile | null => {
    const raw = localStorage.getItem(USER_PROFILE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  },
  setSession: (auth: AuthResponse): void => {
    localStorage.setItem(ACCESS_TOKEN_KEY, auth.accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, auth.refreshToken);
    localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(auth.userProfile));
  },
  setUser: (user: UserProfile): void => {
    localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(user));
  },
  clear: (): void => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_PROFILE_KEY);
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
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Wrapper gọi API REST chuẩn hóa header JWT và xử lý lỗi HTTP thành {@link ApiError}.
 * @param path Đường dẫn API tương đối (được Vite proxy sang /api/v1/...)
 */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  // [Bước 1] Nạp Bearer token và giữ nguyên multipart boundary nếu body là FormData
  const token = apiStorage.getAccessToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  // [Bước 2] Thực thi fetch và bóc tách thông điệp lỗi từ JSON backend
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { message?: string; error?: string };
      msg = data.message || data.error || msg;
    } catch {
      // keep status text
    }
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const apiClient = {
  // Auth & Profile
  login: (usernameOrEmail: string, password: string) =>
    request<AuthResponse>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ usernameOrEmail, password })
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
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>("/api/v1/users/me/password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword })
    }),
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
    request<{ ticket: ModerationTicketItem; message: ChatMessageView | null }>(`/api/v1/admin/tickets/${id}`),
  claimTicket: (id: string) =>
    request<ModerationTicketItem>(`/api/v1/admin/tickets/${id}/claim`, { method: "POST" }),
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
