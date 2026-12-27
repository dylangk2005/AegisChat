/**
 * Bubble hiển thị tin nhắn video khớp 1:1 DESIGN_SYSTEM.md mục 4.2 (zone Nam):
 * - [SECURITY] Không render <video> khi `mediaUrl === null` hoặc `MINOR` chưa duyệt SAFE.
 * - Nút `Xem video` / `Ẩn lại` cố định tuyệt đối ở góc trên phải (top: 10px, right: 10px), không đè controls đáy.
 * - `ADULT` mở khóa xong phát video sạch, không gắn thanh mốc thời gian nghi ngờ trong chat người dùng.
 */
import { useState } from "react";
import { Ban, Eye, EyeOff, Loader2, Maximize2, ShieldOff } from "lucide-react";
import type { UserProfile } from "@/types/chat";
import type { ChatMessageView } from "@/types/moderation";

interface VideoMessageBubbleProps {
  message: ChatMessageView;
  viewer: UserProfile;
  onAppealOrReport: (msg: ChatMessageView, type: "FALSE_POSITIVE_APPEAL" | "FALSE_NEGATIVE_REPORT") => void;
  onOpenLightbox?: (msg: ChatMessageView) => void;
}

function formatDuration(seconds?: number): string | null {
  if (!seconds || !Number.isFinite(seconds)) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VideoMessageBubble({
  message,
  viewer,
  onAppealOrReport,
  onOpenLightbox
}: VideoMessageBubbleProps) {
  const [revealed, setRevealed] = useState(false);

  const status = message.moderationStatus;
  const isMinor = viewer.accountType === "MINOR";
  const isSafe = status === "SAFE" || status === "OVERRIDDEN_SAFE";
  const isBlocked = status === "BLOCKED" || status === "OVERRIDDEN_BLOCKED";
  const isSender = message.senderId === viewer.id;
  const durLabel = formatDuration(message.mediaPayload?.duration_seconds);

  if (status === "PENDING") {
    return (
      <div className="minor-locked-box">
        <Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--brand)" }} />
        <div>
          <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
            Đang quét video...
          </div>
          <div>Hệ thống đang kiểm tra khung hình video.</div>
        </div>
      </div>
    );
  }

  if (isBlocked) {
    return (
      <div className="blocked-locked-box">
        <div className="flex items-start gap-2.5">
          <Ban className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-semibold">Video này đã bị chặn</div>
            <div>{message.friendlyReason || "Nội dung vi phạm tiêu chuẩn an toàn của hệ thống."}</div>
          </div>
        </div>
        {message.senderId === viewer.id && (
          <button
            type="button"
            className="aegis-btn aegis-btn-sm self-start"
            onClick={() => onAppealOrReport(message, "FALSE_POSITIVE_APPEAL")}
          >
            Khiếu nại
          </button>
        )}
      </div>
    );
  }

  if (isMinor && !isSafe) {
    return (
      <div className="minor-locked-box">
        <ShieldOff className="h-4 w-4 shrink-0" />
        <div>
          <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
            Video này đã bị ẩn
          </div>
          <div>{message.friendlyReason || "Bị ẩn vì có thể chứa nội dung nhạy cảm."}</div>
        </div>
      </div>
    );
  }

  if (!message.mediaUrl) {
    return (
      <div className="minor-locked-box">
        <ShieldOff className="h-4 w-4 shrink-0" />
        <div>
          <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
            Video chưa sẵn sàng phát
          </div>
          <div>{message.friendlyReason || "Nội dung đang được xử lý bảo vệ."}</div>
        </div>
      </div>
    );
  }

  const canToggleBlur = status === "BLURRED" && viewer.personalShield !== "OFF";
  const shouldBlur = canToggleBlur && !revealed;
  const showReportBtn = status === "BLURRED" || !isSender;

  return (
    <div className={`video-card ${shouldBlur ? "is-blurred" : ""}`}>
      <div className="video-stage">
        <video
          src={message.mediaUrl}
          controls={!shouldBlur}
          preload="metadata"
          className={`video-card-player ${shouldBlur ? "is-blurred" : ""}`}
        />

        {canToggleBlur && (
          <button
            type="button"
            className="media-toggle-pill"
            aria-pressed={revealed}
            onClick={(e) => {
              e.stopPropagation();
              setRevealed((cur) => !cur);
            }}
          >
            {shouldBlur ? (
              <>
                <Eye className="h-3.5 w-3.5" />
                <span>Xem video</span>
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                <span>Ẩn lại</span>
              </>
            )}
          </button>
        )}

        {shouldBlur && (
          <div className="x-overlay">
            <div className="x-overlay-head">
              <span className="x-overlay-badge">
                <EyeOff className="h-3.5 w-3.5 shrink-0" />
                <span>{durLabel ? `Video bị ẩn • ${durLabel}` : "Video bị ẩn"}</span>
              </span>
            </div>

            <div className="x-overlay-center">
              <div className="x-overlay-icon-ring" aria-hidden="true">
                <EyeOff className="h-4 w-4" />
              </div>
              <p className="x-overlay-reason">
                {message.friendlyReason || "Bị ẩn vì có thể chứa nội dung nhạy cảm."}
              </p>
            </div>

            <div className="x-overlay-foot">
              <button
                type="button"
                className="x-overlay-report-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onAppealOrReport(message, "FALSE_POSITIVE_APPEAL");
                }}
              >
                Báo cáo nhầm
              </button>
            </div>
          </div>
        )}

        {!shouldBlur && (onOpenLightbox || showReportBtn) && (
          <div className="media-top-left-bar">
            {onOpenLightbox && (
              <button
                type="button"
                className="media-chip-btn"
                title="Phóng to video"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenLightbox(message);
                }}
              >
                <Maximize2 className="h-3 w-3" />
                <span>Phóng to</span>
              </button>
            )}
            {showReportBtn && (
              <button
                type="button"
                className="media-chip-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onAppealOrReport(
                    message,
                    status === "BLURRED" ? "FALSE_POSITIVE_APPEAL" : "FALSE_NEGATIVE_REPORT"
                  );
                }}
              >
                {status === "BLURRED" ? "Báo cáo nhầm" : "Báo cáo"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
