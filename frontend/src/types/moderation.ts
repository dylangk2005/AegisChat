export type MessageType = "TEXT" | "IMAGE" | "VIDEO" | "SYSTEM_NOTICE";
export type ModerationStatus =
  | "PENDING"
  | "SAFE"
  | "BLURRED"
  | "BLOCKED"
  | "OVERRIDDEN_SAFE"
  | "OVERRIDDEN_BLOCKED";

export interface VideoKeyMoment {
  timestampSec: number;
  label: string;
  severity: "SAFE" | "BLURRED" | "BLOCKED";
  thumbnailObjectKey?: string;
}

export interface ViolatedSegment {
  start_sec: number;
  end_sec: number;
  max_score: number;
  predicted_class: string;
  evidence_frame_key?: string | null;
  gradcam_key?: string | null;
  evidence_frame_url?: string | null;
  gradcam_url?: string | null;
}

export interface VideoAnalysisMetadata {
  total_extracted_frames?: number;
  unique_frames_after_filter?: number;
  dedup_saved_ratio?: number;
  zoomed_regions_count?: number;
  early_stopped?: boolean;
  peak_timestamp_sec?: number | null;
  violated_segments?: ViolatedSegment[];
}

export interface ChatMessageView {
  id: string;
  roomId: string;
  senderId: string;
  messageType: MessageType;
  moderationStatus: ModerationStatus;
  textContent?: string | null;
  extractedLinks?: string[];
  mediaUrl?: string | null;
  gradcamUrl?: string | null;
  friendlyReason?: string | null;
  mediaPayload?: {
    raw_object_key?: string;
    mime_type?: string;
    file_size_bytes?: number;
    duration_seconds?: number;
    width?: number;
    height?: number;
    key_moments?: VideoKeyMoment[];
    [key: string]: unknown;
  } | null;
  aiMetadata?: Record<string, unknown> | null;
  createdAt: string;
}

export type TrustReasonType =
  | "AUTO_BLOCKED"
  | "ADMIN_CONFIRMED_VIOLATION"
  | "APPEAL_APPROVED"
  | "APPEAL_REJECTED"
  | "WEEKLY_RECOVERY"
  | "ADMIN_ADJUST"
  | "BAN_RECOVERED";

export interface TrustScoreLogItem {
  id: string;
  userId: string;
  roomId?: string | null;
  mongoMessageId?: string | null;
  reasonType: TrustReasonType;
  predictedLabel?: string | null;
  deltaScore: number;
  scoreBefore?: number;
  scoreAfter: number;
  logStatus: "APPLIED" | "REFUNDED";
  createdAt: string;
}
