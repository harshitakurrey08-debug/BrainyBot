import { cn } from "../../utils/cn";

export function PageHeader({ title, subtitle, badge, actions, className }) {
  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6",
        className
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1
            className="text-2xl sm:text-[26px] font-bold tracking-tight"
            style={{ fontFamily: "var(--bb-font-heading)", color: "var(--bb-text)" }}
          >
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="text-sm mt-1 leading-relaxed" style={{ color: "var(--bb-text-muted)" }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2.5 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}
