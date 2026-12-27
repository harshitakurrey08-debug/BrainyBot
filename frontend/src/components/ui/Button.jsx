import { forwardRef } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../utils/cn";

const VARIANT_STYLES = {
  primary: {
    backgroundColor: "var(--bb-accent)",
    color: "var(--bb-accent-fg)",
    borderColor: "transparent",
  },
  secondary: {
    backgroundColor: "var(--bb-surface)",
    color: "var(--bb-text)",
    borderColor: "var(--bb-border)",
  },
  outline: {
    backgroundColor: "transparent",
    color: "var(--bb-text)",
    borderColor: "var(--bb-border-strong)",
  },
  ghost: {
    backgroundColor: "transparent",
    color: "var(--bb-text-muted)",
    borderColor: "transparent",
  },
  danger: {
    backgroundColor: "var(--bb-error-soft)",
    color: "var(--bb-error)",
    borderColor: "var(--bb-error)",
  },
};

const SIZE_CLASSES = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-sm gap-2",
  icon: "h-9 w-9 p-0",
};

export const Button = forwardRef(function Button(
  {
    variant = "primary",
    size = "md",
    loading = false,
    disabled = false,
    type = "button",
    className,
    style,
    children,
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      className={cn(
        "inline-flex items-center justify-center border font-medium whitespace-nowrap transition-all duration-150 select-none",
        "hover:brightness-105 active:scale-[0.99] disabled:opacity-55 disabled:pointer-events-none",
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className
      )}
      style={{
        borderRadius: "var(--bb-radius-sm)",
        ...(VARIANT_STYLES[variant] || VARIANT_STYLES.primary),
        ...style,
      }}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
});
