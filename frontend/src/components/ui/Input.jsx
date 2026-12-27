import { forwardRef } from "react";
import { cn } from "../../utils/cn";

export const Label = forwardRef(function Label({ className, style, ...props }, ref) {
  return (
    <label
      ref={ref}
      className={cn("block text-xs font-medium tracking-wide", className)}
      style={{ color: "var(--bb-text)", ...style }}
      {...props}
    />
  );
});

export const Input = forwardRef(function Input({ className, style, invalid = false, ...props }, ref) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        "w-full h-10 px-3.5 text-sm border transition-colors placeholder:opacity-60 disabled:opacity-50",
        className
      )}
      style={{
        borderRadius: "var(--bb-radius-sm)",
        backgroundColor: "var(--bb-surface-subtle)",
        color: "var(--bb-text)",
        borderColor: invalid ? "var(--bb-error)" : "var(--bb-border)",
        ...style,
      }}
      {...props}
    />
  );
});

export const Textarea = forwardRef(function Textarea({ className, style, invalid = false, rows = 4, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(
        "w-full px-3.5 py-2.5 text-sm border transition-colors resize-y placeholder:opacity-60 disabled:opacity-50",
        className
      )}
      style={{
        borderRadius: "var(--bb-radius-sm)",
        backgroundColor: "var(--bb-surface-subtle)",
        color: "var(--bb-text)",
        borderColor: invalid ? "var(--bb-error)" : "var(--bb-border)",
        ...style,
      }}
      {...props}
    />
  );
});

export function FormField({ label, htmlFor, error, hint, className, children }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && <Label htmlFor={htmlFor}>{label}</Label>}
      {children}
      {error ? (
        <p className="text-xs" style={{ color: "var(--bb-error)" }} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs" style={{ color: "var(--bb-text-muted)" }}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
