/**
 * Bộ định tuyến trung tâm của AegisChat, khôi phục phiên từ HttpOnly Cookie khi tải trang,
 * giữ Access Token trong RAM và đồng bộ data-mode cho CSS Design System.
 */
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { apiClient, apiStorage } from "@/services/apiClient";
import type { UserProfile } from "@/types/chat";
import { LandingPage } from "@/pages/LandingPage";
import { LoginPage } from "@/pages/LoginPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { ForgotPasswordPage } from "@/pages/ForgotPasswordPage";
import { ChatPage } from "@/pages/ChatPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { AdminDashboardPage } from "@/pages/AdminDashboardPage";
import { SuperAdminControlPage } from "@/pages/SuperAdminControlPage";

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bootstrapping, setBootstrapping] = useState<boolean>(true);
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem("aegis_theme") === "dark");

  useEffect(() => {
    const mode = darkMode ? "dark" : "light";
    document.body.dataset.mode = mode;
    document.documentElement.classList.toggle("dark", darkMode);
    localStorage.setItem("aegis_theme", mode);
  }, [darkMode]);

  useEffect(() => {
    let active = true;
    apiStorage.setOnSessionExpired(() => {
      if (active) setUser(null);
    });
    void apiClient
      .refreshSession()
      .then((auth) => {
        if (!active) return;
        setUser(auth?.userProfile ?? null);
      })
      .finally(() => {
        if (active) setBootstrapping(false);
      });
    return () => {
      active = false;
      apiStorage.setOnSessionExpired(null);
    };
  }, []);

  if (bootstrapping) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-gray-50 text-gray-700 dark:bg-slate-950 dark:text-slate-200">
        <img src="/logo.svg" alt="AegisChat" className="h-10 w-10" />
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          <span>Đang khôi phục phiên đăng nhập...</span>
        </div>
      </div>
    );
  }

  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage user={user} />} />
        <Route
          path="/login"
          element={user ? <Navigate to="/chat" replace /> : <LoginPage onLoggedIn={setUser} />}
        />
        <Route
          path="/register"
          element={user ? <Navigate to="/chat" replace /> : <RegisterPage onLoggedIn={setUser} />}
        />
        <Route
          path="/forgot-password"
          element={user ? <Navigate to="/chat" replace /> : <ForgotPasswordPage />}
        />
        <Route
          path="/chat"
          element={
            user ? (
              <ChatPage
                user={user}
                darkMode={darkMode}
                onToggleDark={() => setDarkMode((v) => !v)}
                onUserUpdated={setUser}
                onLogout={() => setUser(null)}
              />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/settings"
          element={
            user ? (
              <SettingsPage user={user} onUserUpdated={setUser} />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/admin"
          element={
            user && isAdmin ? <AdminDashboardPage user={user} /> : <Navigate to={user ? "/chat" : "/login"} replace />
          }
        />
        <Route
          path="/super-admin"
          element={
            user && user.role === "SUPER_ADMIN" ? (
              <SuperAdminControlPage user={user} />
            ) : (
              <Navigate to={user ? "/chat" : "/login"} replace />
            )
          }
        />
        <Route path="*" element={<Navigate to={user ? "/chat" : "/"} replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
