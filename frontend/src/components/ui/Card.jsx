import { cn } from "../../utils/cn";

export function Card({ className, style, elevated = false, interactive = false, ...props }) {
  return (
    <div
      className={cn(
        "border transition-colors duration-150",
        interactive && "hover:brightness-[1.03]",
        className
      )}
      style={{
        borderRadius: "var(--bb-radius)",
        backgroundColor: elevated ? "var(--bb-surface-elevated)" : "var(--bb-surface)",
        borderColor: "var(--bb-border)",
        boxShadow: elevated ? "var(--bb-shadow-md)" : "var(--bb-shadow-sm)",
        ...style,
      }}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }) {
  return <div className={cn("p-5 pb-3 flex flex-col gap-1", className)} {...props} />;
}

export function CardTitle({ className, style, ...props }) {
  return (
    <h3
      className={cn("text-base font-semibold leading-snug", className)}
      style={{ fontFamily: "var(--bb-font-heading)", color: "var(--bb-text)", ...style }}
      {...props}
    />
  );
}

export function CardDescription({ className, style, ...props }) {
  return (
    <p
      className={cn("text-sm leading-relaxed", className)}
      style={{ color: "var(--bb-text-muted)", ...style }}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }) {
  return <div className={cn("p-5 pt-0", className)} {...props} />;
}

export function CardFooter({ className, style, ...props }) {
  return (
    <div
      className={cn("px-5 py-3.5 border-t flex items-center justify-between gap-3", className)}
      style={{ borderColor: "var(--bb-border)", ...style }}
      {...props}
    />
  );
}
