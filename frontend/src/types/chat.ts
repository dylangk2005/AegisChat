export type AccountType = "ADULT" | "MINOR";
export type Role = "USER" | "ADMIN" | "SUPER_ADMIN";
export type PersonalShield = "ON" | "OFF" | "LOCKED_STRICT";
export type AccountStatus = "GOOD" | "WARNED" | "MONITORED" | "MEDIA_RESTRICTED" | "TEMP_BANNED" | "BANNED";
export type RoomType = "DIRECT" | "GROUP";
export type FolderStatus = "INBOX" | "REQUEST" | "ARCHIVED" | "RESTRICTED";

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email?: string | null;
  dateOfBirth?: string | null;
  avatarObjectKey?: string | null;
  accountType: AccountType;
  role: Role;
  personalShield: PersonalShield;
  allowStrangerMessages: boolean;
  trustScore: number;
  accountStatus: AccountStatus;
  bannedUntil?: string | null;
  mediaRestrictedUntil?: string | null;
  emailVerified?: boolean;
}

export interface RegisterResponse {
  verificationRequired: boolean;
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  message: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  userProfile: UserProfile;
}

export interface UserSearchItem {
  id: string;
  username: string;
  displayName: string;
  avatarObjectKey?: string | null;
  accountType: AccountType;
  allowStrangerMessages?: boolean;
}

export interface FriendshipItem {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "BLOCKED";
  createdAt: string;
  updatedAt: string;
}

export interface GroupMemberAvatar {
  userId: string;
  displayName: string;
  avatarObjectKey?: string | null;
}

export interface ChatRoom {
  id: string;
  roomType: RoomType;
  name?: string | null;
  avatarObjectKey?: string | null;
  themeColor?: string | null;
  createdBy: string;
  createdAt?: string | null;
  lastMessageAt?: string | null;
  lastMessagePreview?: string | null;
  lastMessageSenderId?: string | null;
  lastMessageSenderName?: string | null;
  lastMessageType?: "TEXT" | "IMAGE" | "VIDEO" | "SYSTEM_NOTICE" | null;
  lastMessageStatus?: string | null;
  peerMaxDeliveredAt?: string | null;
  peerMaxReadAt?: string | null;
  isMuted?: boolean;
  pinnedAt?: string | null;
  unreadCount?: number;
  markedUnread?: boolean;
  memberCount?: number;
  memberPreviews?: GroupMemberAvatar[];
  peerUserId?: string | null;
}

export interface RoomMemberProfile {
  userId: string;
  username: string;
  displayName: string;
  nickname?: string | null;
  avatarObjectKey?: string | null;
  memberRole: "OWNER" | "MEMBER";
  joinedAt?: string | null;
  lastDeliveredAt?: string | null;
  lastReadAt?: string | null;
}

export interface PresenceStatus {
  userId: string;
  online: boolean;
  lastSeenAt?: string | null;
}
