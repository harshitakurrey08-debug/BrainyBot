import { useNavigate } from "react-router-dom";
import {
  ChevronDown,
  LogOut,
  Menu,
  Minimize2,
  Palette,
  Settings,
  UserCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../hooks/useAuth";
import { useAppearance } from "../../hooks/useAppearance";
import { Dropdown, DropdownItem, DropdownSeparator } from "../ui/Dropdown";
import { Tooltip } from "../ui/Tooltip";

export function Topbar({ onOpenMobile, mobileOpen }) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const {
    themes,
    activeTheme,
    setThemeId,
    focusMode,
    setFocusMode,
  } = useAppearance();

  const displayName = user?.name || "Learner";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "B";

  const quickThemes = themes.slice(0, 6);

  const handleLogout = () => {
    logout();
    toast.success("Signed out safely.");
    navigate("/login", { replace: true });
  };

  return (
    <header
      className="sticky top-0 z-30 h-[var(--bb-topbar-height)] px-4 sm:px-6 border-b flex items-center justify-between gap-3 backdrop-blur-md"
      style={{
        backgroundColor: "var(--bb-topbar-bg)",
        borderColor: "var(--bb-border)",
      }}
    >
      {/* Left: mobile menu + workspace label */}
      <div className="flex items-center gap-3 flex-1 min-w-0 max-w-xl">
        <button
          type="button"
          onClick={event => {
            event.currentTarget.focus({ preventScroll: true });
            onOpenMobile();
          }}
          aria-haspopup="dialog"
          aria-expanded={mobileOpen}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg border shrink-0"
          style={{
            color: "var(--bb-text)",
            borderColor: "var(--bb-border)",
            backgroundColor: "var(--bb-surface)",
          }}
        >
          <Menu className="h-5 w-5" />
        </button>

        {focusMode && (
          <button
            type="button"
            aria-label="Exit focus mode" onClick={() => setFocusMode(false)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border shrink-0"
            style={{
              borderRadius: "var(--bb-radius-sm)",
              backgroundColor: "var(--bb-accent-soft)",
              color: "var(--bb-accent-text)",
              borderColor: "var(--bb-accent-border)",
            }}
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exit Focus</span>
          </button>
        )}

        {!focusMode && <span className="hidden sm:block text-sm font-semibold text-muted">Study workspace</span>}
      </div>

      {/* Right: theme switcher, profile menu */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Quick Theme Switcher */}
        <Dropdown
          align="right"
          menuClassName="w-60 max-sm:fixed! max-sm:right-3! max-sm:top-[60px] max-h-[70dvh] overflow-y-auto"
          trigger={
            <Tooltip content="Switch theme" side="bottom">
              <button
                type="button"
                aria-label="Switch theme"
                className="inline-flex items-center gap-2 h-9 px-2.5 border transition-colors"
                style={{
                  borderRadius: "var(--bb-radius-sm)",
                  backgroundColor: "var(--bb-surface)",
                  borderColor: "var(--bb-border)",
                  color: "var(--bb-text)",
                }}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border shrink-0"
                  style={{
                    backgroundColor: "var(--bb-accent)",
                    borderColor: "var(--bb-border-strong)",
                  }}
                />
                <span className="hidden md:inline text-xs font-medium truncate max-w-[110px]">
                  {activeTheme.name}
                </span>
              </button>
            </Tooltip>
          }
        >
          {(close) => (
            <div>
              <div
                className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]"
                style={{ color: "var(--bb-text-subtle)" }}
              >
                Quick Themes
              </div>
              {quickThemes.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setThemeId(preset.id);
                    close();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-left transition-colors"
                  style={{
                    borderRadius: "var(--bb-radius-sm)",
                    backgroundColor:
                      preset.id === activeTheme.id ? "var(--bb-accent-soft)" : "transparent",
                    color:
                      preset.id === activeTheme.id ? "var(--bb-accent-text)" : "var(--bb-text)",
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-4 w-4 rounded-full border shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${preset.colors.bg} 50%, ${preset.colors.accent} 50%)`,
                        borderColor: "var(--bb-border-strong)",
                      }}
                    />
                    <span className="truncate">{preset.name}</span>
                  </span>
                  <span
                    className="text-[10px] capitalize"
                    style={{ color: preset.id === activeTheme.id ? "inherit" : "var(--bb-text-subtle)" }}
                  >
                    {preset.mode}
                  </span>
                </button>
              ))}
              <DropdownSeparator />
              <DropdownItem
                icon={Palette}
                label="All 16 Themes (Studio)"
                onClick={() => {
                  close();
                  navigate("/appearance");
                }}
              />
            </div>
          )}
        </Dropdown>

        {/* Profile dropdown */}
        <Dropdown
          align="right"
          trigger={
            <button
              type="button"
              aria-label="Open profile menu"
              className="inline-flex items-center gap-2.5 h-9 pl-1.5 pr-2.5 border transition-colors"
              style={{
                borderRadius: "var(--bb-radius-sm)",
                backgroundColor: "var(--bb-surface)",
                borderColor: "var(--bb-border)",
                color: "var(--bb-text)",
              }}
            >
              <span
                className="h-6 w-6 rounded-full inline-flex items-center justify-center text-[11px] font-semibold shrink-0"
                style={{
                  backgroundColor: "var(--bb-accent)",
                  color: "var(--bb-accent-fg)",
                }}
              >
                {initials}
              </span>
              <span className="hidden sm:inline text-xs font-medium truncate max-w-[120px]">
                {displayName}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--bb-text-muted)" }} />
            </button>
          }
        >
          {(close) => (
            <div>
              <div className="px-3 py-2">
                <p className="text-sm font-medium truncate" style={{ color: "var(--bb-text)" }}>
                  {displayName}
                </p>
                {user?.email && (
                  <p className="text-xs truncate" style={{ color: "var(--bb-text-muted)" }}>
                    {user.email}
                  </p>
                )}
              </div>
              <DropdownSeparator />
              <DropdownItem
                icon={UserCircle2}
                label="My Profile"
                onClick={() => {
                  close();
                  navigate("/profile");
                }}
              />
              <DropdownItem
                icon={Palette}
                label="Appearance Studio"
                onClick={() => {
                  close();
                  navigate("/appearance");
                }}
              />
              <DropdownItem
                icon={Settings}
                label="Settings"
                onClick={() => {
                  close();
                  navigate("/settings");
                }}
              />
              <DropdownSeparator />
              <DropdownItem
                icon={LogOut}
                label="Log out"
                danger
                onClick={() => {
                  close();
                  handleLogout();
                }}
              />
            </div>
          )}
        </Dropdown>
      </div>
    </header>
  );
}
