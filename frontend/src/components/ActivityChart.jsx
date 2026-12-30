import { useState } from "react";
import { Card } from "./ui/Card";
import { countLabel } from "../utils/countLabel";

const series = [
  ["sessions", "Materials saved", "var(--bb-accent)"],
  ["fullAttempts", "Full attempts", "var(--bb-info)"],
  ["targetedRetries", "Targeted retries", "var(--bb-warning)"],
];

const formatter = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", timeZone: "UTC",
});
const dayLabel = day => formatter.format(new Date(day.date + "T00:00:00Z"));
const total = day => day.sessions + day.fullAttempts + day.targetedRetries;

export function ActivityChart({ daily }) {
  const [index, setIndex] = useState(daily.length - 1);
  const peak = Math.max(...daily.map(total), 0);
  const selected = daily[index];
  return (
    <Card className="p-4 sm:p-6 min-w-0 space-y-4">
      <h3 className="font-bold text-lg">Daily learning activity</h3>
      {!peak ? <p className="text-muted">No materials saved or quiz attempts completed in this period.</p> : <>
        <div className="flex gap-x-5 gap-y-2 flex-wrap text-sm">
          {series.map(([key, label, color]) => <span key={key} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: color }} />
            {label} <strong>{daily.reduce((n, day) => n + day[key], 0)}</strong>
          </span>)}
        </div>
        <div className="flex gap-2 text-xs text-muted tabular-nums" aria-hidden="true">
          <div className="flex flex-col justify-between"><span>{peak}</span><span>0</span></div>
          <div className="flex-1 min-w-0">
            <div className="relative flex h-40 border-y items-stretch bg-(--bb-surface-subtle)">
              {daily.map((day, i) => <div key={day.date} onPointerDown={() => setIndex(i)} onPointerEnter={event => { if (event.pointerType === "mouse") setIndex(i); }}
                className="flex flex-1 flex-col-reverse items-center cursor-pointer">
                {series.map(([key, , color]) => <div key={key} className="w-4/5 max-w-12"
                  style={{ background: color, height: (day[key] * 100 / peak) + "%" }} />)}
              </div>)}
              <div className="pointer-events-none absolute inset-y-0 border-x border-(--bb-text) opacity-60"
                style={{ width: 100 / daily.length + "%", left: index * 100 / daily.length + "%" }} />
            </div>
            <div className="flex justify-between mt-1">{[daily[0], daily.at(-1)].map(day =>
              <span key={day.date}>{dayLabel(day)}</span>)}</div>
          </div>
        </div>
        <label className="block text-sm font-semibold">
          Explore daily counts (UTC)
          <input type="range" min={0} max={daily.length - 1} value={index} aria-valuetext={selected.date}
            onChange={event => setIndex(Number(event.target.value))} className="block w-full mt-2 accent-(--bb-accent)" />
        </label>
        <p className="text-sm tabular-nums" aria-live="polite">
          <strong>{selected.date}</strong> &middot; {countLabel(selected.sessions, "material")} saved &middot; {countLabel(selected.fullAttempts, "full attempt")} &middot; {countLabel(selected.targetedRetries, "retry", "retries")}
        </p>
      </>}
      <details>
        <summary className="text-sm cursor-pointer font-semibold">Daily counts table</summary>
        <div className="max-h-64 overflow-auto mt-2" tabIndex={0} role="region" aria-label="UTC activity counts">
          <table className="w-full text-xs text-right tabular-nums">
            <thead className="sticky top-0 bg-(--bb-surface)"><tr>
              <th className="text-left">Date (UTC)</th><th>Saved</th><th>Full</th><th>Retries</th>
            </tr></thead>
            <tbody>{daily.map(day => <tr key={day.date} className="border-t">
              <th className="text-left py-2" scope="row">{day.date}</th>
              {series.map(([key]) => <td key={key}>{day[key]}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}
