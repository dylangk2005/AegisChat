/**
 * Bubble hiển thị tin nhắn ảnh khớp 1:1 DESIGN_SYSTEM.md mục 4.2 (zone Tâm):
 * - [SECURITY] Tuyệt đối không render <img> khi `mediaUrl === null` hoặc tài khoản MINOR chưa duyệt SAFE.
 * - Nút `Xem ảnh` / `Ẩn lại` cố định tuyệt đối ở góc trên phải (top: 10px, right: 10px) để thao tác tại 1 điểm.
 * - `MINOR`: khung `.minor-locked-box` gọn sạch, icon `ShieldOff`, không nút mở khóa, không nhắc cụm "dưới 18 tuổi".
 */
import { useState } from "react";
import { Ban, Eye, EyeOff, Loader2, Maximize2, ShieldOff } from "lucide-react";
import type { UserProfile } from "@/types/chat";
import type { ChatMessageView } from "@/types/moderation";

interface ImageMessageBubbleProps {
  message: ChatMessageView;
  viewer: UserProfile;
  onAppealOrReport: (msg: ChatMessageView, type: "FALSE_POSITIVE_APPEAL" | "FALSE_NEGATIVE_REPORT") => void;
  onOpenLightbox?: (msg: ChatMessageView) => void;
}

export function ImageMessageBubble({
  message,
  viewer,
  onAppealOrReport,
  onOpenLightbox
}: ImageMessageBubbleProps) {
  const [revealed, setRevealed] = useState(false);

  const status = message.moderationStatus;
  const isMinor = viewer.accountType === "MINOR";
  const isSafe = status === "SAFE" || status === "OVERRIDDEN_SAFE";
  const isBlocked = status === "BLOCKED" || status === "OVERRIDDEN_BLOCKED";
  const isSender = message.senderId === viewer.id;
  const isPremodHold = String(status) === "PREMOD_HOLD";

  if (status === "PENDING" || isPremodHold) {
    return (
      <div className="minor-locked-box">
        {isPremodHold ? (
          <ShieldOff className="h-4 w-4 shrink-0" />
        ) : (
          <Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--brand)" }} />
        )}
        <div>
          <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
            {isPremodHold ? "Đang chờ kiểm duyệt" : "Đang kiểm tra ảnh..."}
          </div>
          <div>
            {isPremodHold
              ? "Ảnh sẽ chỉ hiển thị sau khi được kiểm duyệt."
              : "Hệ thống đang quét độ an toàn của hình ảnh."}
          </div>
        </div>
      </div>
    );
  }

  // [SECURITY] Chặn tuyệt đối render <img> khi media bị BLOCKED
  if (isBlocked) {
    return (
      <div className="blocked-locked-box">
        <div className="flex items-start gap-2.5">
          <Ban className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-semibold">Ảnh này đã bị chặn</div>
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

  // [SECURITY] Tài khoản MINOR hoặc media chưa có presigned URL -> chỉ hiện hộp ẩn an toàn, không thẻ <img>
  if (isMinor && !isSafe) {
    return (
      <div className="minor-locked-box">
        <ShieldOff className="h-4 w-4 shrink-0" />
        <div>
          <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
            Ảnh này đã bị ẩn
          </div>
          <div>{message.friendlyReason || "Bị ẩn vì có thể chứa nội dung bạo lực."}</div>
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
            Ảnh chưa sẵn sàng hiển thị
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
    <div className={`media-box ${shouldBlur ? "is-blurred" : ""}`}>
      <img
        src={message.mediaUrl}
        alt="Hình ảnh được chia sẻ"
        className={`media-box-img ${shouldBlur ? "is-blurred" : "is-viewable"}`}
        onClick={() => {
          if (!shouldBlur) onOpenLightbox?.(message);
        }}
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
              <span>Xem ảnh</span>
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
              <span>Ảnh bị ẩn</span>
            </span>
          </div>

          <div className="x-overlay-center">
            <div className="x-overlay-icon-ring" aria-hidden="true">
              <EyeOff className="h-4 w-4" />
            </div>
            <p className="x-overlay-reason">
              {message.friendlyReason || "Bị ẩn vì có thể chứa nội dung bạo lực."}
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
              Khiếu nại
            </button>
          </div>
        </div>
      )}

      {!shouldBlur && (
        <div className="media-hover-foot">
          {showReportBtn ? (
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
              {status === "BLURRED" ? "Khiếu nại" : "Báo cáo"}
            </button>
          ) : (
            <span />
          )}

          {onOpenLightbox && (
            <button
              type="button"
              className="media-zoom-btn"
              title="Phóng to ảnh"
              aria-label="Phóng to ảnh"
              onClick={(e) => {
                e.stopPropagation();
                onOpenLightbox(message);
              }}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
