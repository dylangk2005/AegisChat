import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Video,
  X,
  ZoomIn,
  ZoomOut
} from "lucide-react";

export interface LightboxMediaItem {
  id: string;
  kind: "IMAGE" | "VIDEO";
  url: string;
  senderName: string;
  timestampLabel: string;
}

interface MediaLightboxProps {
  items: LightboxMediaItem[];
  activeIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
  onDownload?: (item: LightboxMediaItem) => Promise<void> | void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 3;
const SCALE_STEP = 0.25;

export function MediaLightbox({
  items,
  activeIndex,
  onChangeIndex,
  onClose,
  onDownload
}: MediaLightboxProps) {
  const safeIndex =
    items.length === 0 ? 0 : Math.max(0, Math.min(activeIndex, items.length - 1));
  const active = items[safeIndex];

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const activeThumbRef = useRef<HTMLButtonElement | null>(null);

  const hasMultiple = items.length > 1;
  const isImage = active?.kind === "IMAGE";

  const clampScale = (next: number) =>
    Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(next * 100) / 100));

  const applyScale = (next: number) => {
    const clamped = clampScale(next);
    setScale(clamped);
    if (clamped <= 1) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const resetZoom = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const goPrev = () => {
    if (!hasMultiple) return;
    onChangeIndex((safeIndex - 1 + items.length) % items.length);
  };

  const goNext = () => {
    if (!hasMultiple) return;
    onChangeIndex((safeIndex + 1) % items.length);
  };

  // Reset zoom and pan when switching items
  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragging(false);
    dragStartRef.current = null;
  }, [safeIndex, active?.id]);

  // Keep active thumbnail visible in strip
  useEffect(() => {
    activeThumbRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest"
    });
  }, [safeIndex]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowLeft" && items.length > 1) {
        e.preventDefault();
        onChangeIndex((safeIndex - 1 + items.length) % items.length);
        return;
      }
      if (e.key === "ArrowRight" && items.length > 1) {
        e.preventDefault();
        onChangeIndex((safeIndex + 1) % items.length);
        return;
      }
      if (active?.kind === "IMAGE") {
        if (e.key === "+" || e.key === "=") {
          e.preventDefault();
          setScale((s) => clampScale(s + SCALE_STEP));
        } else if (e.key === "-") {
          e.preventDefault();
          setScale((s) => {
            const next = clampScale(s - SCALE_STEP);
            if (next <= 1) setOffset({ x: 0, y: 0 });
            return next;
          });
        } else if (e.key === "0") {
          e.preventDefault();
          setScale(1);
          setOffset({ x: 0, y: 0 });
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active?.kind, items.length, onChangeIndex, onClose, safeIndex]);

  if (!active) return null;

  const handleWheel = (e: React.WheelEvent) => {
    if (!isImage) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? SCALE_STEP : -SCALE_STEP;
    applyScale(scale + delta);
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (!isImage) return;
    e.stopPropagation();
    if (scale > 1) {
      resetZoom();
    } else {
      setScale(2);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!isImage || scale <= 1) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!dragging || !dragStartRef.current) return;
    e.stopPropagation();
    setOffset({
      x: dragStartRef.current.origX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.origY + (e.clientY - dragStartRef.current.y)
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleDownload = async () => {
    if (!active || downloading) return;
    if (onDownload) {
      setDownloading(true);
      try {
        await onDownload(active);
      } finally {
        setDownloading(false);
      }
      return;
    }
    const link = document.createElement("a");
    link.href = active.url;
    link.download = "";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div
      className="media-lb-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Trình xem phương tiện"
      onClick={onClose}
    >
      {/* Top toolbar */}
      <div className="media-lb-topbar" onClick={(e) => e.stopPropagation()}>
        <div className="media-lb-meta">
          <span className="media-lb-sender truncate">{active.senderName}</span>
          <span className="media-lb-sub">
            {active.timestampLabel}
            {hasMultiple && ` • ${safeIndex + 1} / ${items.length}`}
          </span>
        </div>

        <div className="media-lb-actions">
          {isImage && (
            <>
              <button
                type="button"
                className="media-lb-btn"
                title="Thu nhỏ (-)"
                disabled={scale <= MIN_SCALE}
                onClick={() => applyScale(scale - SCALE_STEP)}
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="media-lb-scale-pill"
                title="Đặt lại 100% (0)"
                onClick={resetZoom}
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                className="media-lb-btn"
                title="Phóng to (+)"
                disabled={scale >= MAX_SCALE}
                onClick={() => applyScale(scale + SCALE_STEP)}
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </>
          )}

          <button
            type="button"
            className="media-lb-btn"
            title="Tải xuống"
            disabled={downloading}
            onClick={() => void handleDownload()}
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            className="media-lb-btn"
            title="Đóng (Esc)"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main stage */}
      <div className="media-lb-stage" onWheel={handleWheel}>
        {hasMultiple && (
          <button
            type="button"
            className="media-lb-nav prev"
            title="Trước (←)"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div
          className="media-lb-content"
          onClick={(e) => e.stopPropagation()}
        >
          {isImage ? (
            <img
              key={active.id}
              src={active.url}
              alt="Ảnh phóng to"
              draggable={false}
              className={`media-lb-img ${scale > 1 ? (dragging ? "is-dragging" : "is-zoomed") : ""}`}
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                transition: dragging ? "none" : "transform 160ms ease-out"
              }}
              onDoubleClick={handleDoubleClick}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />
          ) : (
            <video
              key={active.id}
              src={active.url}
              controls
              autoPlay
              playsInline
              className="media-lb-video"
            />
          )}
        </div>

        {hasMultiple && (
          <button
            type="button"
            className="media-lb-nav next"
            title="Tiếp (→)"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Bottom thumbnail strip */}
      {hasMultiple && (
        <div className="media-lb-thumbs" onClick={(e) => e.stopPropagation()}>
          {items.map((item, idx) => {
            const isActive = idx === safeIndex;
            return (
              <button
                key={item.id}
                ref={isActive ? activeThumbRef : null}
                type="button"
                className={`media-lb-thumb ${isActive ? "active" : ""}`}
                title={`${item.senderName} • ${item.timestampLabel}`}
                onClick={() => onChangeIndex(idx)}
              >
                {item.kind === "IMAGE" ? (
                  <img src={item.url} alt="" draggable={false} />
                ) : (
                  <span className="media-lb-thumb-video">
                    <Video className="h-4 w-4" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
