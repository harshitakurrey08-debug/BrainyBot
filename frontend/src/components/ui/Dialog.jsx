import { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "../../utils/cn";

export function Dialog({ open, onClose, title, description, children, footer, maxWidth = "max-w-lg" }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? "bb-dialog-title" : undefined}
    >
      <div
        className="fixed inset-0 backdrop-blur-[2px]"
        style={{ backgroundColor: "var(--bb-overlay)" }}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn("relative z-10 w-full border overflow-hidden", maxWidth)}
        style={{
          borderRadius: "var(--bb-radius-lg)",
          backgroundColor: "var(--bb-surface)",
          borderColor: "var(--bb-border-strong)",
          boxShadow: "var(--bb-shadow-lg)",
        }}
      >
        {(title || description) && (
          <div
            className="flex items-start justify-between gap-4 px-5 py-4 border-b"
            style={{ borderColor: "var(--bb-border)" }}
          >
            <div className="min-w-0">
              {title && (
                <h2
                  id="bb-dialog-title"
                  className="text-base font-semibold"
                  style={{ fontFamily: "var(--bb-font-heading)", color: "var(--bb-text)" }}
                >
                  {title}
                </h2>
              )}
              {description && (
                <p className="text-sm mt-1" style={{ color: "var(--bb-text-muted)" }}>
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="p-1.5 rounded-lg transition-colors shrink-0"
              style={{ color: "var(--bb-text-muted)" }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="p-5">{children}</div>
        {footer && (
          <div
            className="px-5 py-3.5 border-t flex items-center justify-end gap-2.5"
            style={{ borderColor: "var(--bb-border)", backgroundColor: "var(--bb-surface-subtle)" }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
