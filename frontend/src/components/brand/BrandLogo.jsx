import defaultLogo from "../../assets/brainybot-logo.png";
import { cn } from "../../utils/cn";

/**
 * Reusable BrainyBot brand mark component.
 * Uses the approved logo asset when provided, or falls back to a clean text wordmark.
 */
export function BrandLogo({
  logoSrc = defaultLogo,
  size = "md",
  showWordmark = true,
  showTagline = false,
  tagline = "AI Study Buddy",
  className,
}) {
  const sizeMap = {
    sm: { box: "h-8 w-8 p-1", text: "text-base", sub: "text-[11px]" },
    md: { box: "h-10 w-10 p-1.5", text: "text-lg", sub: "text-xs" },
    lg: { box: "h-12 w-12 p-1.5", text: "text-xl", sub: "text-xs" },
  };
  const cfg = sizeMap[size] || sizeMap.md;

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      {logoSrc ? (
        <span
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-xl transition-colors",
            cfg.box
          )}
          style={{
            backgroundColor: "var(--bb-logo-bg)",
            boxShadow: "0 0 0 1px var(--bb-logo-ring)",
          }}
        >
          <img
            src={logoSrc}
            alt="BrainyBot logo"
            className="h-full w-full object-contain"
          />
        </span>
      ) : (
        <span
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-xl font-bold",
            cfg.box
          )}
          style={{
            backgroundColor: "var(--bb-accent)",
            color: "var(--bb-accent-fg)",
            fontFamily: "var(--bb-font-heading)",
          }}
        >
          B
        </span>
      )}

      {showWordmark && (
        <div className="flex flex-col leading-tight min-w-0">
          <span
            className={cn("font-bold tracking-tight truncate", cfg.text)}
            style={{
              fontFamily: "var(--bb-font-heading)",
              color: "var(--bb-text)",
            }}
          >
            BrainyBot
          </span>
          {showTagline && (
            <span
              className={cn("truncate", cfg.sub)}
              style={{ color: "var(--bb-text-muted)" }}
            >
              {tagline}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
