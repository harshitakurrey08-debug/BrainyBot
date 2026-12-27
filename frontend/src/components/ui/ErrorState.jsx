import { AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "../../utils/cn";
import { Button } from "./Button";

export function ErrorState({ title = "Something went wrong", message, onRetry, className }) {
  return (
    <div
      role="alert"
      className={cn("flex flex-col sm:flex-row sm:items-center gap-4 p-4 border", className)}
      style={{
        borderRadius: "var(--bb-radius)",
        backgroundColor: "var(--bb-error-soft)",
        borderColor: "var(--bb-error)",
      }}
    >
      <AlertCircle className="h-5 w-5 shrink-0" style={{ color: "var(--bb-error)" }} />
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-semibold" style={{ color: "var(--bb-text)" }}>
          {title}
        </h4>
        {message && (
          <p className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--bb-text-muted)" }}>
            {message}
          </p>
        )}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      )}
    </div>
  );
}
