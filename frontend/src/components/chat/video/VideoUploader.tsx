/**
 * Component chọn video (MP4/WEBM/MOV <= 50MB) và đo trước thời lượng <= 60 giây trên trình duyệt (zone Nam).
 * Chặn sớm video dài quá 60s bằng thẻ <video> ẩn trước khi tốn băng thông tải lên server.
 */
import { useRef, useState, type ChangeEvent } from "react";
import { Loader2, Video } from "lucide-react";
import { apiClient } from "@/services/apiClient";
import { Button } from "@/components/ui/button";

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 60;
const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);

interface VideoUploaderProps {
  roomId: string;
  disabled?: boolean;
  onUploaded: (messageId: string) => void;
  onError: (message: string) => void;
}

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(video.duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Không đọc được thông số thời lượng video."));
    };
    video.src = url;
  });
}

export function VideoUploader({ roomId, disabled, onUploaded, onError }: VideoUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_VIDEO_TYPES.has(file.type)) {
      onError("Chỉ hỗ trợ video MP4, WEBM hoặc MOV.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      onError("Kích thước video vượt quá giới hạn 50MB.");
      return;
    }

    setUploading(true);
    try {
      const duration = await readVideoDuration(file);
      if (Number.isFinite(duration) && duration > MAX_VIDEO_SECONDS) {
        onError(`Video dài ${Math.ceil(duration)} giây, vượt quá giới hạn tối đa 60 giây.`);
        setUploading(false);
        return;
      }
      const res = await apiClient.uploadMedia(roomId, "VIDEO", file);
      onUploaded(res.messageId);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Tải video lên thất bại.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        className="hidden"
        onChange={(e) => void handleFileChange(e)}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={disabled || uploading}
        onClick={() => inputRef.current?.click()}
        title="Gửi video (tối đa 60 giây)"
      >
        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}
      </Button>
    </>
  );
}
