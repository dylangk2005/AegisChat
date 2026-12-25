/**
 * Danh sách lời mời kết bạn đang chờ duyệt (INCOMING) kèm nút chấp nhận / từ chối.
 */
import { Check, X } from "lucide-react";
import { apiClient } from "@/services/apiClient";
import type { FriendshipItem } from "@/types/chat";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface FriendRequestListProps {
  requests: FriendshipItem[];
  onRefresh: () => void;
}

export function FriendRequestList({ requests, onRefresh }: FriendRequestListProps) {
  const handleAccept = async (id: string) => {
    await apiClient.acceptFriendRequest(id);
    onRefresh();
  };

  const handleReject = async (id: string) => {
    await apiClient.rejectFriendRequest(id);
    onRefresh();
  };

  if (requests.length === 0) {
    return <p className="px-2 py-3 text-xs text-muted-foreground">Không có lời mời kết bạn nào.</p>;
  }

  return (
    <div className="space-y-2">
      {requests.map((req) => (
        <div key={req.id} className="flex items-center justify-between rounded-xl border bg-muted/40 p-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium">Yêu cầu từ</p>
            <p className="truncate font-mono text-[11px] text-muted-foreground">{req.requesterId.slice(0, 8)}...</p>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge variant="outline">Chờ duyệt</Badge>
            <Button size="icon" variant="default" className="h-7 w-7" onClick={() => void handleAccept(req.id)}>
              <Check className="h-3.5 w-3.5" />
            </Button>
            <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => void handleReject(req.id)}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
