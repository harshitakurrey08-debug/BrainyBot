import { Loader2 } from "lucide-react";
import { cn } from "../../utils/cn";

export function Spinner({ size = "md", className }) {
  const sizeClass = {
    sm: "h-4 w-4",
    md: "h-6 w-6",
    lg: "h-8 w-8",
  }[size] || "h-6 w-6";

  return (
    <Loader2
      className={cn("animate-spin", sizeClass, className)}
      style={{ color: "var(--bb-accent)" }}
      aria-label="Loading"
    />
  );
}

export function PageLoader({ label = "Loading BrainyBot..." }) {
  return (
    <div
      className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-6"
      role="status"
      aria-live="polite"
    >
      <Spinner size="lg" />
      <p className="text-sm" style={{ color: "var(--bb-text-muted)" }}>
        {label}
      </p>
    </div>
  );
}
