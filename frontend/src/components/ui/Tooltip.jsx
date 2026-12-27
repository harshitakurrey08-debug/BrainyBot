import { useState } from "react";
import { cn } from "../../utils/cn";

export function Tooltip({ content, side = "right", children, className }) {
  const [visible, setVisible] = useState(false);

  if (!content) return children;

  const positionClass = {
    top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
    bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
    left: "right-full top-1/2 -translate-y-1/2 mr-2",
    right: "left-full top-1/2 -translate-y-1/2 ml-2",
  }[side] || "left-full top-1/2 -translate-y-1/2 ml-2";

  return (
    <span
      className={cn("relative inline-flex", className)}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className={cn(
            "pointer-events-none absolute z-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap border",
            positionClass
          )}
          style={{
            borderRadius: "var(--bb-radius-sm)",
            backgroundColor: "var(--bb-surface-elevated)",
            color: "var(--bb-text)",
            borderColor: "var(--bb-border-strong)",
            boxShadow: "var(--bb-shadow-md)",
          }}
        >
          {content}
        </span>
      )}
    </span>
  );
}
