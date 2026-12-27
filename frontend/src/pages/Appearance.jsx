import { Check, RotateCcw } from "lucide-react";
import { useAppearance } from "../hooks/useAppearance";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";

export default function Appearance() {
  const prefs = useAppearance();
  const switches = [
    ["Collapse desktop sidebar", prefs.sidebarCollapsed, prefs.setSidebarCollapsed],
    ["Focus mode · hide desktop sidebar", prefs.focusMode, prefs.setFocusMode],
    ["Reduce motion", prefs.reducedMotion, prefs.setReducedMotion],
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Appearance Studio</h1>
          <p className="text-sm text-muted mt-2">Changes apply instantly and save in this browser.</p>
        </div>
        <Button variant="outline" onClick={prefs.resetAppearance}><RotateCcw size={16} /> Reset to defaults</Button>
      </header>
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3" aria-label="Themes">
        {prefs.themes.map(({ id, name, colors, description }) => {
          const selected = prefs.themeId === id;
          return (
            <button key={id} title={description} aria-pressed={selected} onClick={() => prefs.setThemeId(id)}
              className="border rounded-(--bb-radius) bg-surface p-2 text-left hover:border-accent aria-pressed:ring-2 ring-accent">
              <span className="flex h-16 rounded-(--bb-radius-sm) overflow-hidden" style={{ background: colors.bg }}>
                <span className="w-1/5 border-r" style={{ background: colors.sidebar }} />
                <span className="m-2 rounded-md flex-1 flex items-center gap-2 px-2" style={{ background: colors.surface }}>
                  <span className="font-heading font-bold" style={{ color: colors.text }}>Aa</span>
                  <span className="h-3 flex-1 rounded-full" style={{ background: colors.accent }} />
                </span>
              </span>
              <span className="flex justify-between items-center text-sm font-medium px-1 pt-2 pb-1">
                {name}{selected && <Check className="shrink-0" size={16} />}
              </span>
            </button>
          );
        })}
      </section>
      <div className="grid md:grid-cols-2 gap-4 text-sm accent-accent">
        <Card className="p-5 space-y-5">
          <h2 className="font-bold text-lg">Color & typography</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-3">Custom accent
              <input type="color" value={prefs.customAccent || prefs.activeTheme.colors.accent} onChange={e => prefs.setCustomAccent(e.target.value)} />
            </label>
            <Button size="sm" variant="outline" disabled={!prefs.customAccent} onClick={() => prefs.setCustomAccent(null)}>Use preset</Button>
          </div>
          <label className="flex justify-between items-center">Text size
            <select className="border rounded-lg p-2 bg-surface" value={prefs.textSize} onChange={e => prefs.setTextSize(e.target.value)}>
              <option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option>
            </select>
          </label>
          <label className="grid gap-3">Card radius · {prefs.cardRadius}px
            <input type="range" min="6" max="24" value={prefs.cardRadius} onChange={e => prefs.setCardRadius(e.target.value)} />
          </label>
        </Card>
        <Card className="p-5 space-y-5">
          <h2 className="font-bold text-lg">Workspace</h2>
          <label className="flex items-center justify-between">Dashboard layout
            <select className="border rounded-lg p-2 bg-surface" value={prefs.dashboardView} onChange={e => prefs.setDashboardView(e.target.value)}>
              <option value="grid">Grid</option><option value="list">List</option>
            </select>
          </label>
          {switches.map(([label, value, set]) => (
            <label key={label} className="flex justify-between items-center gap-3">{label}
              <input type="checkbox" className="size-4 shrink-0" checked={value} onChange={e => set(e.target.checked)} />
            </label>
          ))}
          {prefs.systemPrefersReducedMotion && <p className="text-muted">Your device also requests reduced motion.</p>}
        </Card>
      </div>
    </div>
  );
}
