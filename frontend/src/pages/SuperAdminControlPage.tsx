/**
 * Route `/super-admin` mở trực tiếp Cổng Quản trị Hệ thống tại tab Mô hình AI.
 */
import { useNavigate } from "react-router-dom";
import type { UserProfile } from "@/types/chat";
import { AdminPortalOverlay } from "@/components/admin/AdminPortalOverlay";

export function SuperAdminControlPage({ user }: { user: UserProfile }) {
  const navigate = useNavigate();
  return <AdminPortalOverlay open user={user} initialTab="models" onClose={() => navigate("/chat")} />;
}
