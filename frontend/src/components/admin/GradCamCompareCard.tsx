/**
 * Thẻ đối sánh ảnh/video gốc với bản đồ nhiệt Grad-CAM++ và phân phối xác suất cho Admin khi duyệt phiếu.
 */
import type { ChatMessageView } from "@/types/moderation";
import { Badge } from "@/components/ui/badge";

interface GradCamCompareCardProps {
  message: ChatMessageView | null;
}

export function GradCamCompareCard({ message }: GradCamCompareCardProps) {
  if (!message) {
    return (
      <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
        Chưa có dữ liệu media để đối sánh.
      </div>
    );
  }

  const aiMeta = message.aiMetadata as Record<string, unknown> | null;
  const probs = (aiMeta?.probabilities as Record<string, number> | undefined) ?? undefined;
  const score = typeof aiMeta?.violation_score === "number" ? aiMeta.violation_score : undefined;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1.5 rounded-xl border p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Ảnh / Video gốc</span>
            <Badge variant="outline">{message.moderationStatus}</Badge>
          </div>
          {message.mediaUrl ? (
            message.messageType === "VIDEO" ? (
              <video src={message.mediaUrl} controls className="max-h-60 w-full rounded-lg bg-slate-950" />
            ) : (
              <img src={message.mediaUrl} alt="Ảnh gốc" className="max-h-60 w-full rounded-lg object-contain bg-slate-950/5" />
            )
          ) : (
            <div className="flex h-40 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">
              Không có URL hiển thị
            </div>
          )}
        </div>

        <div className="space-y-1.5 rounded-xl border p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Grad-CAM++ Heatmap</span>
            {score !== undefined && (
              <span className="font-mono text-xs text-muted-foreground">
                Score: {(score * 100).toFixed(1)}%
              </span>
            )}
          </div>
          {message.gradcamUrl ? (
            <img
              src={message.gradcamUrl}
              alt="Grad-CAM Heatmap"
              className="max-h-60 w-full rounded-lg object-contain bg-slate-950/5"
            />
          ) : (
            <div className="flex h-40 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">
              Chưa sinh bản đồ nhiệt cho mẫu này
            </div>
          )}
        </div>
      </div>

      {probs && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(probs).map(([label, val]) => (
            <div key={label} className="rounded-lg border bg-muted/30 p-2">
              <p className="truncate font-mono text-[11px] text-muted-foreground">{label}</p>
              <p className="font-mono text-sm font-semibold">{(val * 100).toFixed(1)}%</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
