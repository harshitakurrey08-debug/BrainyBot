import { useEffect, useRef, useState } from "react";
import { cn } from "../../utils/cn";

export function Dropdown({ trigger, children, align = "right", className, menuClassName }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn("relative inline-block", className)}>
      <div onClick={() => setOpen((prev) => !prev)}>{trigger}</div>
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute z-40 mt-2 min-w-[210px] border p-1.5",
            align === "right" ? "right-0" : "left-0",
            menuClassName
          )}
          style={{
            borderRadius: "var(--bb-radius)",
            backgroundColor: "var(--bb-surface)",
            borderColor: "var(--bb-border-strong)",
            boxShadow: "var(--bb-shadow-md)",
          }}
        >
          {typeof children === "function" ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}

export function DropdownItem({ icon: Icon, label, active = false, danger = false, onClick, className }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors",
        className
      )}
      style={{
        borderRadius: "var(--bb-radius-sm)",
        color: danger ? "var(--bb-error)" : active ? "var(--bb-accent-text)" : "var(--bb-text)",
        backgroundColor: active ? "var(--bb-accent-soft)" : "transparent",
      }}
    >
      {Icon && <Icon className="h-4 w-4 shrink-0" />}
      <span className="truncate">{label}</span>
    </button>
  );
}

export function DropdownSeparator() {
  return <div className="my-1 border-t" style={{ borderColor: "var(--bb-border)" }} />;
}
