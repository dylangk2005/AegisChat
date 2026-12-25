/**
 * Thanh hiển thị tất cả các đoạn/mốc giây nghi ngờ trong Video (chấm đỏ trên .track) để Admin tua nhanh và đổi Grad-CAM tương ứng.
 */
import type { VideoKeyMoment, ViolatedSegment } from "@/types/moderation";

interface VideoTimelinePanelProps {
  segments?: ViolatedSegment[];
  moments?: VideoKeyMoment[];
  durationSeconds?: number;
  activeIndex?: number | null;
  onSelectSegment?: (segment: ViolatedSegment, index: number) => void;
  onSeek?: (seconds: number) => void;
}

const VI_LABEL: Record<string, string> = {
  Safe: "An toàn",
  Blood_Gore: "Máu me",
  Weapon_Threat: "Vũ khí",
  Fighting_Assault: "Bạo lực"
};

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function VideoTimelinePanel({
  segments,
  moments,
  durationSeconds,
  activeIndex = 0,
  onSelectSegment,
  onSeek
}: VideoTimelinePanelProps) {
  const normalized: ViolatedSegment[] =
    segments && segments.length > 0
      ? segments
      : (moments ?? []).map((m) => ({
          start_sec: m.timestampSec,
          end_sec: m.timestampSec + 1,
          max_score: 0.6,
          predicted_class: m.label
        }));

  if (normalized.length === 0) return null;

  const maxSec = Math.max(
    durationSeconds && durationSeconds > 0 ? durationSeconds : 15,
    ...normalized.map((s) => s.end_sec + 1)
  );

  const activeSeg =
    activeIndex !== null && activeIndex >= 0 && activeIndex < normalized.length ? normalized[activeIndex] : null;

  const activeLabel = activeSeg
    ? `Đang xem: ${formatSec(activeSeg.start_sec)}–${formatSec(activeSeg.end_sec)} (${
        VI_LABEL[activeSeg.predicted_class] || activeSeg.predicted_class
      } ${Math.round(activeSeg.max_score * 100)}%)`
    : "Chưa chọn mốc";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold flex-wrap">
        <span>Mốc giây nghi ngờ trong Video (bấm chấm đỏ để xem nhanh)</span>
        <span className="mono text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
          {activeLabel}
        </span>
      </div>
      <div className="track" style={{ margin: "10px 0 4px" }}>
        {normalized.map((seg, idx) => {
          const leftPct = Math.min(94, Math.max(1, (seg.start_sec / maxSec) * 100));
          const spanSec = Math.max(1, seg.end_sec - seg.start_sec);
          const widthPct = Math.min(98 - leftPct, Math.max(4, (spanSec / maxSec) * 100));
          const isSelected = activeIndex === idx;
          const label = `${formatSec(seg.start_sec)}–${formatSec(seg.end_sec)} (${
            VI_LABEL[seg.predicted_class] || seg.predicted_class
          } ${Math.round(seg.max_score * 100)}%)`;

          const handleClick = () => {
            onSelectSegment?.(seg, idx);
            onSeek?.(seg.start_sec);
          };

          return (
            <div key={`${seg.start_sec}-${idx}`}>
              <div
                className="seg-red"
                style={{ left: `${leftPct}%`, width: `${widthPct}%`, opacity: isSelected ? 1 : 0.72 }}
                title={label}
                onClick={handleClick}
              />
              <button
                type="button"
                className="seg-dot"
                style={{
                  left: `${leftPct}%`,
                  transform: isSelected ? "scale(1.2)" : undefined,
                  boxShadow: isSelected ? "0 0 0 2px var(--brand)" : undefined
                }}
                title={label}
                aria-label={label}
                onClick={handleClick}
              />
            </div>
          );
        })}
      </div>
      <div className="seg-chip-list">
        {normalized.map((seg, idx) => {
          const isSelected = activeIndex === idx;
          const chipText = `${formatSec(seg.start_sec)}–${formatSec(seg.end_sec)} · ${
            VI_LABEL[seg.predicted_class] || seg.predicted_class
          } ${Math.round(seg.max_score * 100)}%`;
          return (
            <button
              key={`chip-${seg.start_sec}-${idx}`}
              type="button"
              className={`seg-chip ${isSelected ? "active" : ""}`}
              onClick={() => {
                onSelectSegment?.(seg, idx);
                onSeek?.(seg.start_sec);
              }}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ background: isSelected ? "var(--danger)" : "var(--text-secondary)" }}
              />
              <span className="mono">{chipText}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
