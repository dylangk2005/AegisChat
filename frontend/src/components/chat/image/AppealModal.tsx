/**
 * Hộp thoại cho phép người dùng gửi khiếu nại nhận diện nhầm (FALSE_POSITIVE_APPEAL) hoặc báo cáo vi phạm (FALSE_NEGATIVE_REPORT).
 */
import { useState } from "react";
import { apiClient } from "@/services/apiClient";
import type { ChatMessageView } from "@/types/moderation";
import { Dialog, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface AppealModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: ChatMessageView | null;
  ticketType: "FALSE_POSITIVE_APPEAL" | "FALSE_NEGATIVE_REPORT";
  onSubmitted: (msg: string) => void;
}

export function AppealModal({ open, onOpenChange, message, ticketType, onSubmitted }: AppealModalProps) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!message) return;
    setSubmitting(true);
    setErrMsg(null);
    try {
      await apiClient.submitAppeal(message.id, ticketType, reason.trim());
      setReason("");
      onOpenChange(false);
      onSubmitted(
        ticketType === "FALSE_POSITIVE_APPEAL" ? "Đã gửi yêu cầu khiếu nại tới Admin." : "Đã gửi báo cáo nội dung."
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Gửi yêu cầu thất bại.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>
          {ticketType === "FALSE_POSITIVE_APPEAL" ? "Khiếu nại kiểm duyệt" : "Báo cáo nội dung vi phạm"}
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground">
          {ticketType === "FALSE_POSITIVE_APPEAL"
            ? "Nếu hệ thống nhận diện nhầm, đội ngũ kiểm duyệt sẽ xem xét để gỡ cảnh báo và khôi phục trạng thái tài khoản cho bạn."
            : "Báo cáo giúp đội ngũ kiểm duyệt xử lý kịp thời nội dung không phù hợp."}
        </p>
        <Input
          placeholder="Nhập lý do chi tiết..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {errMsg && <p className="text-xs text-destructive">{errMsg}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button type="button" onClick={() => void handleSubmit()} disabled={submitting}>
            Gửi yêu cầu
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
