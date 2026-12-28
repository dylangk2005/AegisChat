/**
 * Route `/settings` giữ tương thích ngược bằng Floating Island Cài đặt toàn trang trên nền Aegis Wallpaper.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Shield, ShieldCheck } from "lucide-react";
import { apiClient, apiStorage } from "@/services/apiClient";
import type { UserProfile } from "@/types/chat";
import type { TrustScoreLogItem } from "@/types/moderation";

interface SettingsPageProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}

export function SettingsPage({ user, onUserUpdated }: SettingsPageProps) {
  const [logs, setLogs] = useState<TrustScoreLogItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void apiClient.trustHistory().then(setLogs).catch(() => undefined);
  }, []);

  const isMinor = user.accountType === "MINOR";
  const shieldChecked = user.personalShield !== "OFF";

  const handleToggleShield = async () => {
    if (isMinor || busy) return;
    setBusy(true);
    try {
      const updated = await apiClient.updateShield(shieldChecked ? "OFF" : "ON");
      apiStorage.setUser(updated);
      onUserUpdated(updated);
      setStatusMsg(updated.personalShield === "ON" ? "Đã bật lọc nội dung nhạy cảm." : "Đã tắt làm mờ nội dung.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Cập nhật thất bại.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-stage">
      <div className="auth-island" style={{ maxWidth: 680 }}>
        <div className="flex items-center justify-between mb-4">
          <Link to="/chat" className="aegis-btn aegis-btn-sm aegis-btn-subtle">
            <ArrowLeft className="h-4 w-4" />
            Quay lại đoạn chat
          </Link>
          <span
            className={`aegis-badge ${
              user.trustScore >= 80 && user.accountStatus === "GOOD" ? "badge-safe" : "badge-warn"
            }`}
          >
            Trạng thái tài khoản: {user.trustScore >= 80 && user.accountStatus === "GOOD" ? "Tốt" : "Lưu ý"}
          </span>
        </div>

        {!isMinor && (
          <div className="drawer-card">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Shield className="h-5 w-5" style={{ color: "var(--brand)" }} />
                <div>
                  <div className="font-bold text-sm">Lọc nội dung nhạy cảm</div>
                  <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Tự động làm mờ ảnh và video nhạy cảm trước khi bạn chọn xem.
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={`switch-btn ${shieldChecked ? "on" : ""}`}
                onClick={() => void handleToggleShield()}
              >
                <span className="switch-knob" />
              </button>
            </div>
            {statusMsg && <p className="text-xs mt-2 font-medium" style={{ color: "var(--brand)" }}>{statusMsg}</p>}
          </div>
        )}

        <div className="aegis-card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="flex items-center gap-2 px-4 py-3 font-bold border-b text-sm">
            <ShieldCheck className="h-4 w-4" style={{ color: "var(--brand)" }} />
            <span>Lịch sử gần đây</span>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Lý do</th>
                  <th>Biến động</th>
                  <th>Điểm sau</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center text-xs py-6" style={{ color: "var(--text-secondary)" }}>
                      Không có hạn chế hay biến động điểm nào.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id}>
                      <td className="mono text-xs">{new Date(l.createdAt).toLocaleString("vi-VN")}</td>
                      <td className="text-xs">{l.reasonType}</td>
                      <td className="mono font-semibold" style={{ color: l.deltaScore < 0 ? "var(--danger)" : "var(--safe)" }}>
                        {l.deltaScore > 0 ? `+${l.deltaScore}` : l.deltaScore}
                      </td>
                      <td className="mono">{l.scoreAfter}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
