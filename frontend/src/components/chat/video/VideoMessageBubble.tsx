/**
 * Bubble hiển thị tin nhắn video khớp 1:1 DESIGN_SYSTEM.md mục 4.2 (zone Nam):
 * - [SECURITY] Không render <video> khi `mediaUrl === null` hoặc `MINOR` chưa duyệt SAFE.
 * - `ADULT` mở khóa xong phát video sạch, không gắn thanh mốc thời gian nghi ngờ trong chat người dùng.
 */
import { useState } from "react";
import { Ban, EyeOff, Loader2, ShieldOff } from "lucide-react";
import type { UserProfile } from "@/types/chat";
import type { ChatMessageView } from "@/types/moderation";

interface VideoMessageBubbleProps {
  message: ChatMessageView;
  viewer: UserProfile;
  onAppealOrReport: (msg: ChatMessageView, type: "FALSE_POSITIVE_APPEAL" | "FALSE_NEGATIVE_REPORT") => void;
}

function formatDuration(seconds?: number): string | null {
  if (!seconds || !Number.isFinite(seconds)) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VideoMessageBubble({ message, viewer, onAppealOrReport }: VideoMessageBubbleProps) {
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

  const shouldBlur = status === "BLURRED" && viewer.personalShield !== "OFF" && !revealed;

  return (
    <div className="video-card">
      <div className="relative">
        <video
          src={message.mediaUrl}
          controls={!shouldBlur}
          preload="metadata"
          className={`w-full max-h-64 bg-slate-950 transition duration-300 ${
            shouldBlur ? "blur-xl brightness-50 pointer-events-none" : ""
          }`}
        />

        {status === "BLURRED" && revealed && viewer.personalShield !== "OFF" && (
          <button
            type="button"
            className="pill-show"
            onClick={() => setRevealed(false)}
            style={{
              position: "absolute",
              top: 8,
              right: 8,
              background: "rgba(15, 23, 42, 0.72)",
              backdropFilter: "blur(6px)"
            }}
          >
            Ẩn lại
          </button>
        )}

        {shouldBlur && (
          <div className="x-overlay">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <EyeOff className="h-4 w-4 text-amber-300 shrink-0" />
                <span
                  className="aegis-badge"
                  style={{
                    background: "rgba(217, 119, 6, 0.28)",
                    color: "#FDE68A",
                    borderColor: "rgba(251, 191, 36, 0.4)"
                  }}
                >
                  Video bị ẩn
                </span>
              </span>
              {durLabel && <span className="mono text-[11px] text-slate-300">{durLabel}</span>}
            </div>
            <div className="text-xs leading-relaxed text-slate-200">
              {message.friendlyReason || "Bị ẩn vì có thể chứa nội dung nhạy cảm."}
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                className="pill-show"
                style={{ border: "none", background: "transparent", color: "#CBD5E1", padding: "4px 0", fontWeight: 500 }}
                onClick={() => onAppealOrReport(message, "FALSE_POSITIVE_APPEAL")}
              >
                Báo cáo nhầm
              </button>
              <button type="button" className="pill-show" onClick={() => setRevealed(true)}>
                Xem video
              </button>
            </div>
          </div>
        )}
      </div>

      {!shouldBlur && !(status === "BLURRED" && revealed) && (status === "BLURRED" || !isSender) && (
        <button
          type="button"
          className="pill-show"
          style={{
            position: "absolute",
            top: 8,
            right: 8,
            fontSize: 11,
            padding: "2px 9px",
            background: "rgba(15, 23, 42, 0.65)"
          }}
          onClick={() =>
            onAppealOrReport(message, status === "BLURRED" ? "FALSE_POSITIVE_APPEAL" : "FALSE_NEGATIVE_REPORT")
          }
        >
          {status === "BLURRED" ? "Báo cáo nhầm" : "Báo cáo"}
        </button>
      )}
    </div>
  );
}
