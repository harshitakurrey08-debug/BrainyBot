import { cn } from "../../utils/cn";

const TONE_MAP = {
  default: { bg: "var(--bb-surface-subtle)", fg: "var(--bb-text-muted)", border: "var(--bb-border)" },
  accent: { bg: "var(--bb-accent-soft)", fg: "var(--bb-accent-text)", border: "var(--bb-accent-border)" },
  success: { bg: "var(--bb-success-soft)", fg: "var(--bb-success)", border: "transparent" },
  warning: { bg: "var(--bb-warning-soft)", fg: "var(--bb-warning)", border: "transparent" },
  error: { bg: "var(--bb-error-soft)", fg: "var(--bb-error)", border: "transparent" },
  info: { bg: "var(--bb-info-soft)", fg: "var(--bb-info)", border: "transparent" },
};

export function Badge({ tone = "default", className, style, children, ...props }) {
  const palette = TONE_MAP[tone] || TONE_MAP.default;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded-full border whitespace-nowrap",
        className
      )}
      style={{
        backgroundColor: palette.bg,
        color: palette.fg,
        borderColor: palette.border,
        ...style,
      }}
      {...props}
    >
      {children}
    </span>
  );
}
