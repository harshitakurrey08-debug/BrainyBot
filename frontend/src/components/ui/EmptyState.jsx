import { Inbox } from "lucide-react";
import { cn } from "../../utils/cn";

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center p-8 sm:p-10 border border-dashed",
        className
      )}
      style={{
        borderRadius: "var(--bb-radius)",
        backgroundColor: "var(--bb-surface-subtle)",
        borderColor: "var(--bb-border-strong)",
      }}
    >
      <div
        className="h-12 w-12 rounded-2xl flex items-center justify-center mb-4"
        style={{
          backgroundColor: "var(--bb-accent-soft)",
          color: "var(--bb-accent)",
        }}
      >
        <Icon className="h-6 w-6" />
      </div>
      <h3
        className="text-base font-semibold mb-1.5"
        style={{ fontFamily: "var(--bb-font-heading)", color: "var(--bb-text)" }}
      >
        {title}
      </h3>
      {description && (
        <p
          className="text-sm max-w-md mb-5 leading-relaxed"
          style={{ color: "var(--bb-text-muted)" }}
        >
          {description}
        </p>
      )}
      {action}
    </div>
  );
}
