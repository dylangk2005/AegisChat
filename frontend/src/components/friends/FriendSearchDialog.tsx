/**
 * Hộp thoại tìm kiếm người dùng theo username và gửi lời mời kết bạn.
 */
import { useState } from "react";
import { Search, UserPlus } from "lucide-react";
import { apiClient } from "@/services/apiClient";
import type { UserSearchItem } from "@/types/chat";
import { Dialog, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";

interface FriendSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestSent: () => void;
}

export function FriendSearchDialog({ open, onOpenChange, onRequestSent }: FriendSearchDialogProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<UserSearchItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      const items = await apiClient.searchUsers(query.trim());
      setResults(items);
      if (items.length === 0) {
        setStatusMsg("Không tìm thấy người dùng phù hợp.");
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Tìm kiếm thất bại.");
    } finally {
      setLoading(false);
    }
  };

  const handleAddFriend = async (userId: string) => {
    try {
      await apiClient.sendFriendRequest(userId);
      setStatusMsg("Đã gửi lời mời kết bạn.");
      onRequestSent();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Không thể gửi lời mời.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>Tìm bạn mới</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="flex gap-2">
          <Input
            placeholder="Nhập tên đăng nhập (vd: tam, nam)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleSearch()}
          />
          <Button type="button" onClick={() => void handleSearch()} disabled={loading}>
            <Search className="h-4 w-4" />
          </Button>
        </div>

        {statusMsg && <p className="text-xs text-muted-foreground">{statusMsg}</p>}

        <div className="max-h-60 space-y-2 overflow-y-auto">
          {results.map((u) => (
            <div key={u.id} className="flex items-center justify-between rounded-xl border p-2.5">
              <div className="flex items-center gap-2.5">
                <Avatar name={u.displayName} />
                <div>
                  <p className="text-sm font-medium">{u.displayName}</p>
                  <p className="text-xs text-muted-foreground font-mono">@{u.username}</p>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => void handleAddFriend(u.id)}>
                <UserPlus className="h-3.5 w-3.5" />
                Kết bạn
              </Button>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
