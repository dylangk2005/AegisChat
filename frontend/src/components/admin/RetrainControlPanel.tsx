/**
 * Bảng điều khiển Live Head-Retrain (.pth + ONNX FP32), biểu đồ Macro F1 và Rollback phiên bản mô hình AI.
 */
import { useState } from "react";
import { RefreshCw, RotateCcw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiClient } from "@/services/apiClient";
import type { ModelVersionItem } from "@/types/admin";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface RetrainControlPanelProps {
  models: ModelVersionItem[];
  onRefresh: () => void;
}

export function RetrainControlPanel({ models, onRefresh }: RetrainControlPanelProps) {
  const [tag, setTag] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleRetrain = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await apiClient.triggerRetrain(tag.trim() || undefined);
      setFeedback(`Kết quả retrain: ${String(res.status ?? "OK")} (${String(res.versionTag ?? "")})`);
      setTag("");
      onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Retrain thất bại.");
    } finally {
      setLoading(false);
    }
  };

  const handleRollback = async (versionId: string) => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await apiClient.rollbackModel(versionId);
      setFeedback(`Đã rollback sang phiên bản ${String(res.versionTag ?? versionId)}.`);
      onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Rollback thất bại.");
    } finally {
      setLoading(false);
    }
  };

  const chartData = models.map((m) => ({
    version: m.versionTag,
    macroF1: Number(((m.macroF1Score ?? 0) * 100).toFixed(1)),
    fpr: Number(((m.falsePositiveRate ?? 0) * 100).toFixed(2))
  }));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Huấn luyện lại & Triển khai mô hình</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Human-in-the-Loop Active Learning kết hợp .pth checkpoint & ONNX FP32.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-40"
              placeholder="vd: v1.1.0"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            />
            <Button type="button" onClick={() => void handleRetrain()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Chạy Retrain
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {feedback && <p className="mb-3 text-xs font-medium text-primary">{feedback}</p>}
          <div className="h-56 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 18, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="version" fontSize={12} />
                <YAxis domain={[0, 100]} fontSize={12} />
                <Tooltip />
                <Bar dataKey="macroF1" name="Macro F1 (%)" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Lịch sử phiên bản mô hình</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Phiên bản</TableHead>
                <TableHead>Macro F1</TableHead>
                <TableHead>FPR</TableHead>
                <TableHead>Latency</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {models.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-mono font-semibold">{m.versionTag}</TableCell>
                  <TableCell className="font-mono">{m.macroF1Score ?? "-"}</TableCell>
                  <TableCell className="font-mono">{m.falsePositiveRate ?? "-"}</TableCell>
                  <TableCell className="font-mono">{m.avgLatencyMs ? `${m.avgLatencyMs}ms` : "-"}</TableCell>
                  <TableCell>
                    <Badge variant={m.isActive ? "success" : "secondary"}>
                      {m.isActive ? "ĐANG HOẠT ĐỘNG" : m.deployStatus}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {!m.isActive && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={loading}
                        onClick={() => void handleRollback(m.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Rollback
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
