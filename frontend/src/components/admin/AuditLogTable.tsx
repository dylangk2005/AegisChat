/**
 * Bảng hiển thị nhật ký kiểm toán thao tác của Admin và Super Admin.
 */
import type { AuditLogItem } from "@/types/admin";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function AuditLogTable({ logs }: { logs: AuditLogItem[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Thời gian</TableHead>
          <TableHead>Vai trò</TableHead>
          <TableHead>Hành động</TableHead>
          <TableHead>Tài nguyên</TableHead>
          <TableHead>Chi tiết</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {logs.map((log) => (
          <TableRow key={log.id}>
            <TableCell className="font-mono text-xs whitespace-nowrap">
              {new Date(log.createdAt).toLocaleString("vi-VN")}
            </TableCell>
            <TableCell>
              <Badge variant="outline">{log.actorRole}</Badge>
            </TableCell>
            <TableCell className="font-mono text-xs font-semibold">{log.actionType}</TableCell>
            <TableCell className="font-mono text-xs">{log.targetResource ?? "-"}</TableCell>
            <TableCell className="max-w-xs truncate font-mono text-xs text-muted-foreground">
              {log.detailsPayload ? JSON.stringify(log.detailsPayload) : "-"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
