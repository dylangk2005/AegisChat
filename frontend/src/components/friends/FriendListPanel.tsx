/**
 * Danh sách bạn bè đã kết nối (ACCEPTED) hiển thị trong tab Bạn bè của đảo trái.
 */
import { Users } from "lucide-react";
import type { FriendshipItem } from "@/types/chat";
import { Avatar } from "@/components/ui/avatar";

export function FriendListPanel({ friends, currentUserId }: { friends: FriendshipItem[]; currentUserId: string }) {
  if (friends.length === 0) {
    return <p className="px-2 py-3 text-xs text-muted-foreground">Chưa có bạn bè nào.</p>;
  }

  return (
    <div className="space-y-1.5">
      {friends.map((f) => {
        const peerId = f.requesterId === currentUserId ? f.addresseeId : f.requesterId;
        return (
          <div key={f.id} className="flex items-center gap-2.5 rounded-xl border px-3 py-2">
            <Avatar name={peerId} className="h-8 w-8 text-xs" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-xs font-medium">{peerId}</p>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">Đã kết nối</p>
            </div>
            <Users className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
        );
      })}
    </div>
  );
}
