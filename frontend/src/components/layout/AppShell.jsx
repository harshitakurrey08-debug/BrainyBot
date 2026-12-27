import { useState } from "react";
import { Outlet } from "react-router-dom";
import { useAppearance } from "../../hooks/useAppearance";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell() {
  const { sidebarCollapsed, toggleSidebar } = useAppearance();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: "var(--bb-bg)", color: "var(--bb-text)" }}
    >
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebar}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar onOpenMobile={() => setMobileMenuOpen(true)} />
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
