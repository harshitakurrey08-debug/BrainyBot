import { useAuth } from "../../hooks/useAuth";
import { TOKEN_STORAGE_KEY } from "../../api/axios";
import { useCallback, useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { useAppearance } from "../../hooks/useAppearance";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell() {
  const { user, token } = useAuth();
  useEffect(() => {
    function syncAccount(event) {
      if ((event.key === TOKEN_STORAGE_KEY || event.key === null) && localStorage.getItem(TOKEN_STORAGE_KEY) !== token) {
        window.location.reload();
      }
    }
    window.addEventListener("storage", syncAccount);
    return () => window.removeEventListener("storage", syncAccount);
  }, [token]);

  const { sidebarCollapsed, toggleSidebar } = useAppearance();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobile = useCallback(() => setMobileMenuOpen(false), []);

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: "var(--bb-bg)", color: "var(--bb-text)" }}
    >
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebar}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={closeMobile}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar mobileOpen={mobileMenuOpen} onOpenMobile={() => setMobileMenuOpen(true)} />
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <Outlet key={user._id ?? user.id ?? token} />
        </main>
      </div>
    </div>
  );
}
