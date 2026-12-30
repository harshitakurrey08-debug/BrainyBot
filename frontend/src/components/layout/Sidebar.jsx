import { useAuth } from "../../hooks/useAuth";
import { useLayoutEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import { ChevronsLeft, ChevronsRight, X } from "lucide-react";
import { NAV_GROUPS } from "../../config/navigation";
import { BrandLogo } from "../brand/BrandLogo";
import { Tooltip } from "../ui/Tooltip";
import { cn } from "../../utils/cn";

function SidebarNavContent({ collapsed, onNavigate, isMobile, onCloseMobile, onToggleCollapse }) {
  const { user } = useAuth();
  return (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div
        className={cn(
          "flex items-center h-[var(--bb-topbar-height)] px-4 shrink-0 border-b",
          collapsed && !isMobile ? "justify-center px-2" : "justify-between"
        )}
        style={{ borderColor: "var(--bb-border)" }}
      >
        <NavLink
          to="/dashboard"
          onClick={onNavigate}
          className="rounded-xl min-w-0"
          aria-label="BrainyBot Dashboard"
        >
          <BrandLogo
            size="sm"
            showWordmark={!collapsed || isMobile}
            showTagline={!collapsed || isMobile}
          />
        </NavLink>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg transition-colors"
            style={{ color: "var(--bb-text-muted)" }}
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          !collapsed && (
            <Tooltip content="Collapse sidebar" side="right">
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                className="p-1.5 rounded-lg border transition-colors"
                style={{
                  color: "var(--bb-text-muted)",
                  borderColor: "var(--bb-border)",
                  backgroundColor: "var(--bb-sidebar-hover)",
                }}
              >
                <ChevronsLeft className="h-4 w-4" />
              </button>
            </Tooltip>
          )
        )}
      </div>

      {/* Expand button when collapsed on desktop */}
      {collapsed && !isMobile && (
        <div className="flex justify-center pt-3">
          <Tooltip content="Expand sidebar" side="right">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="p-1.5 rounded-lg border transition-colors"
              style={{
                color: "var(--bb-text-muted)",
                borderColor: "var(--bb-border)",
                backgroundColor: "var(--bb-sidebar-hover)",
              }}
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
      )}

      {/* Navigation groups */}
      <nav
        aria-label="Main navigation"
        className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-5"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="flex flex-col gap-1">
            {(!collapsed || isMobile) && (
              <span
                className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em]"
                style={{ color: "var(--bb-text-subtle)" }}
              >
                {group.label}
              </span>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const linkEl = (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={onNavigate}
                  className={cn(
                    "group flex items-center gap-3 px-2.5 py-2 text-sm font-medium transition-colors",
                    collapsed && !isMobile && "justify-center px-0 h-10 w-10 mx-auto"
                  )}
                  style={({ isActive }) => ({
                    borderRadius: "var(--bb-radius-sm)",
                    backgroundColor: isActive ? "var(--bb-accent-soft)" : "transparent",
                    color: isActive ? "var(--bb-accent-text)" : "var(--bb-text-muted)",
                    border: isActive
                      ? "1px solid var(--bb-accent-border)"
                      : "1px solid transparent",
                  })}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {(!collapsed || isMobile) && (
                    <span className="min-w-0 truncate">
                      {item.label}
                      {item.path === "/profile" && <span className="block truncate text-xs text-muted">{user?.name}</span>}
                    </span>
                  )}
                </NavLink>
              );

              if (collapsed && !isMobile) {
                return (
                  <Tooltip key={item.path} content={item.label} side="right" className="w-full justify-center">
                    {linkEl}
                  </Tooltip>
                );
              }
              return linkEl;
            })}
          </div>
        ))}
      </nav>
    </div>
  );
}

function containTab(event) {
  if (event.key !== "Tab") return;
  const controls = event.currentTarget.querySelectorAll("a[href], button:enabled");
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (event.target === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) {
  const drawer = useRef(null);
  useLayoutEffect(() => {
    if (!mobileOpen) return undefined;
    const dialog = drawer.current;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const trigger = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    dialog.querySelector("button").focus();
    desktop.addEventListener("change", onCloseMobile);
    return () => {
      desktop.removeEventListener("change", onCloseMobile);
      dialog.close();
      document.body.style.overflow = prevOverflow;
      if (trigger.isConnected && !desktop.matches) trigger.focus({ preventScroll: true });
    };
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className="hidden lg:flex flex-col shrink-0 border-r sticky top-0 h-screen transition-[width] duration-200 bb-focus-hide"
        style={{
          width: collapsed
            ? "var(--bb-sidebar-collapsed-width)"
            : "var(--bb-sidebar-width)",
          backgroundColor: "var(--bb-sidebar)",
          borderColor: "var(--bb-border)",
        }}
      >
        <SidebarNavContent
          collapsed={collapsed}
          isMobile={false}
          onToggleCollapse={onToggleCollapse}
        />
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <dialog ref={drawer} aria-modal="true" aria-label="Navigation menu"
          className="fixed inset-0 m-0 h-dvh w-full max-w-none max-h-none bg-transparent text-inherit p-0 border-0 backdrop:bg-transparent"
          onKeyDown={containTab}
          onCancel={event => { event.preventDefault(); onCloseMobile(); }}>
          <div
            className="fixed inset-0 backdrop-blur-[2px]"
            style={{ backgroundColor: "var(--bb-overlay)" }}
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            className="relative z-10 w-[272px] max-w-[85vw] h-full border-r flex flex-col"
            style={{
              backgroundColor: "var(--bb-sidebar)",
              borderColor: "var(--bb-border-strong)",
              boxShadow: "var(--bb-shadow-lg)",
            }}
          >
            <SidebarNavContent
              collapsed={false}
              isMobile={true}
              onNavigate={onCloseMobile}
              onCloseMobile={onCloseMobile}
            />
          </aside>
        </dialog>
      )}
    </>
  );
}
