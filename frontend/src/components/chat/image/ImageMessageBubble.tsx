/**
 * Bubble hiển thị tin nhắn ảnh khớp 1:1 DESIGN_SYSTEM.md mục 4.2 (zone Tâm):
 * - [SECURITY] Tuyệt đối không render <img> khi `mediaUrl === null` hoặc tài khoản MINOR chưa duyệt SAFE.
 * - `ADULT` (Shield ON): lớp phủ X-style `bg-slate-900/75 backdrop-blur-md`, badge `Ảnh bị ẩn`, lý do tiếng Việt (không %).
 * - `MINOR`: khung `.minor-locked-box` gọn sạch, icon `ShieldOff`, không nút mở khóa, không nhắc cụm "dưới 18 tuổi".
 */
import { useState } from "react";
import { Ban, EyeOff, Loader2, ShieldOff } from "lucide-react";
import type { UserProfile } from "@/types/chat";
import type { ChatMessageView } from "@/types/moderation";

interface ImageMessageBubbleProps {
  message: ChatMessageView;
  viewer: UserProfile;
  onAppealOrReport: (msg: ChatMessageView, type: "FALSE_POSITIVE_APPEAL" | "FALSE_NEGATIVE_REPORT") => void;
}

export function ImageMessageBubble({ message, viewer, onAppealOrReport }: ImageMessageBubbleProps) {
  const [revealed, setRevealed] = useState(false);

  const status = message.moderationStatus;
  const isMinor = viewer.accountType === "MINOR";
  const isSafe = status === "SAFE" || status === "OVERRIDDEN_SAFE";
  const isBlocked = status === "BLOCKED" || status === "OVERRIDDEN_BLOCKED";
  const isSender = message.senderId === viewer.id;

  if (status === "PENDING") {
    return (
      <div className="minor-locked-box">
        <Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--brand)" }} />
        <div>
          <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
            Đang kiểm tra ảnh...
          </div>
          <div>Hệ thống đang quét độ an toàn của hình ảnh.</div>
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
            Ảnh chưa sẵn sàng hiển thị
          </div>
          <div>{message.friendlyReason || "Nội dung đang được xử lý bảo vệ."}</div>
        </div>
      </div>
    );
  }

  const shouldBlur = status === "BLURRED" && viewer.personalShield !== "OFF" && !revealed;

  return (
    <div className="media-box">
      <img
        src={message.mediaUrl}
        alt="Hình ảnh được chia sẻ"
        className={`w-full max-h-72 object-cover transition duration-300 ${
          shouldBlur ? "blur-xl brightness-75 scale-105 select-none" : ""
        }`}
      />

      {status === "BLURRED" && revealed && viewer.personalShield !== "OFF" && (
        <button
          type="button"
          className="pill-show"
          onClick={() => setRevealed(false)}
          style={{
            position: "absolute",
            top: 10,
            right: 10,
            background: "rgba(15, 23, 42, 0.72)",
            backdropFilter: "blur(6px)"
          }}
        >
          Ẩn lại
        </button>
      )}

      {shouldBlur && (
        <div className="x-overlay">
          <div className="flex items-center gap-1.5">
            <EyeOff className="h-4 w-4 text-amber-300 shrink-0" />
            <span
              className="aegis-badge"
              style={{
                background: "rgba(217, 119, 6, 0.28)",
                color: "#FDE68A",
                borderColor: "rgba(251, 191, 36, 0.4)"
              }}
            >
              Ảnh bị ẩn
            </span>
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
              Xem ảnh
            </button>
          </div>
        </div>
      )}

      {!shouldBlur && !(status === "BLURRED" && revealed) && (status === "BLURRED" || !isSender) && (
        <button
          type="button"
          className="pill-show"
          style={{
            position: "absolute",
            bottom: 8,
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
