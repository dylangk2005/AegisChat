/**
 * Component chọn và validate ảnh (JPEG/PNG/WEBP <= 10MB) trước khi đẩy lên API upload media (zone Tâm).
 */
import { useRef, useState, type ChangeEvent } from "react";
import { Image as ImageIcon, Loader2 } from "lucide-react";
import { apiClient } from "@/services/apiClient";
import { Button } from "@/components/ui/button";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface ImageUploaderProps {
  roomId: string;
  disabled?: boolean;
  onUploaded: (messageId: string) => void;
  onError: (message: string) => void;
}

export function ImageUploader({ roomId, disabled, onUploaded, onError }: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      onError("Chỉ hỗ trợ ảnh JPEG, PNG hoặc WEBP.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onError("Kích thước ảnh vượt quá giới hạn 10MB.");
      return;
    }

    setUploading(true);
    try {
      const res = await apiClient.uploadMedia(roomId, "IMAGE", file);
      onUploaded(res.messageId);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Tải ảnh lên thất bại.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handleFileChange(e)}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={disabled || uploading}
        onClick={() => inputRef.current?.click()}
        title="Gửi ảnh"
      >
        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
      </Button>
    </>
  );
}
