import type { AccountStatus, Role, UserSearchItem } from "@/types/chat";

export type TicketType =
  | "FALSE_POSITIVE_APPEAL"
  | "FALSE_NEGATIVE_REPORT"
  | "UNCERTAIN_AUTO_FLAG"
  | "PREMOD_HOLD"
  | "MINOR_BLURRED";
export type TicketStatus = "PENDING" | "IN_REVIEW" | "APPROVED_SAFE" | "CONFIRMED_VIOLATION";

export interface ModerationTicketItem {
  id: string;
  mongoMessageId: string;
  roomId: string;
  senderId: string;
  reporterId?: string | null;
  ticketType: TicketType;
  mediaType: "IMAGE" | "VIDEO";
  aiOriginalLabel: string;
  status: TicketStatus;
  assignedAdminId?: string | null;
  humanGroundTruthLabel?: string | null;
  moderatorNote?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface ModelVersionItem {
  id: string;
  versionTag: string;
  onnxObjectKey: string;
  pthObjectKey?: string | null;
  coreSampleCount: number;
  newSampleCount: number;
  macroF1Score?: number | null;
  falsePositiveRate?: number | null;
  avgLatencyMs?: number | null;
  confusionMatrix?:
    | { labels?: string[]; matrix?: number[][] }
    | Record<string, Record<string, number>>
    | null;
  isActive: boolean;
  deployStatus: "TRAINING" | "VALIDATED" | "DEPLOYED" | "REJECTED" | "ROLLED_BACK";
  createdAt: string;
}

export interface AiGlobalConfig {
  id: string;
  baseThetaBlur: number;
  baseThetaBlock: number;
  uncertaintyEntropyTau: number;
  uncertaintyMarginTau: number;
  classSeverityWeights: Record<string, number>;
  updatedAt: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorRole: string;
  actionType: string;
  targetResource?: string | null;
  detailsPayload?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminUserItem extends UserSearchItem {
  email?: string;
  role: Role;
  trustScore: number;
  accountStatus: AccountStatus;
  bannedUntil?: string | null;
  banReason?: string | null;
}

export interface TrainingSamplesSummary {
  readyCount: number;
  minRequired: number;
  byLabel: Record<string, number>;
  bySource: Record<string, number>;
  uploadedCount?: number;
}

export interface TrainingSampleItem {
  id: string;
  ticketId?: string | null;
  mongoMessageId: string;
  mediaObjectKey: string;
  previewUrl?: string | null;
  groundTruthLabel: string;
  sampleSource: "APPEAL" | "UNCERTAINTY_FLAG" | "VIDEO_FRAME" | "ADMIN_UPLOAD" | string;
  sampleWeight: number;
  status: string;
  createdAt: string;
}
