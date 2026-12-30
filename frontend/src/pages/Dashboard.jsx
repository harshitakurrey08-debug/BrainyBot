import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, FileText, Palette, Sparkles } from "lucide-react";
import UploadMaterial from "../components/UploadMaterial";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Textarea } from "../components/ui/Input";
import { BrandLogo } from "../components/brand/BrandLogo";
import { useAuth } from "../hooks/useAuth";
import { useAppearance } from "../hooks/useAppearance";
import { NAV_GROUPS } from "../config/navigation";
import { useStudyRequest } from "../hooks/useStudyRequest";
import { useStudyDefaults } from "../hooks/useStudyDefaults";
import { ModeSettings, StudyField } from "../components/workspace/StudyFields";
import { DashboardProgress } from "../components/DashboardProgress";

export default function Dashboard() {
  const { user } = useAuth();
  const { dashboardView, activeTheme } = useAppearance();
  const { pathname } = useLocation();
  const grid = dashboardView === "grid";
  const [text, setText] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const defaults = useStudyDefaults("summarize");
  const { send } = useStudyRequest("summarize");
  const [refresh, setRefresh] = useState(0);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";

  function changeText(value) {
    setText(value);
    setSummary("");
    setError("");
  }

  function summarize() {
    if (loading || uploading || defaults.loading || !text.trim()) return;
    send({ text, options: defaults.options, customPrompt: defaults.instructions.trim() }, {
      start: () => { setLoading(true); setError(""); setSummary(""); },
      success: response => {
        setSummary(response.result);
        setLoading(false);
        setRefresh(value => value + 1);
      },
      failure: message => { setError(message); setLoading(false); },
    });
  }

  return (
    <div className="space-y-6">
      <header className="bb-ambient-banner relative isolate overflow-hidden py-6 px-2 rounded-(--bb-radius)">
        <svg aria-hidden="true" className="absolute right-0 top-0 h-full w-2/3 -z-10 text-accent opacity-40" viewBox="0 0 600 120" preserveAspectRatio="none">
          <defs><linearGradient id="sage"><stop stopColor="currentColor" stopOpacity="0"/><stop offset="1" stopColor="currentColor"/></linearGradient></defs>
          <path fill="url(#sage)" d="M0 120 Q180 -38 320 52 T600 5 V30 Q452 155 318 66 T0 120"/>
          <path fill="url(#sage)" d="M80 120 C350 0 400 208 600 -65 V0 Q510 140 80 120"/>
        </svg>
        <h1 className="text-2xl sm:text-3xl font-extrabold wrap-anywhere">
          {pathname === "/dashboard" ? <>Good {greeting}, <span className="text-accent">{user.name?.trim().split(/\s+/)[0] || "Learner"}!</span></> : "Summarizer"}
        </h1>
        <p className="mt-2 text-muted">Your knowledge. Your workspace. Your way.</p>
      </header>
      <div className={grid ? "grid gap-4 xl:grid-cols-[2fr_1fr]" : "grid gap-5"}>
        <Card className="min-w-0 p-4 sm:p-5 space-y-3">
          <h2 className="flex items-center gap-2 font-bold text-lg"><FileText size={21} className="text-accent" /> Summarize notes</h2>
          <Textarea aria-label="Study material" rows={5} placeholder="Paste your study notes here or upload a PDF or TXT file…" value={text}
            disabled={loading || uploading} onChange={e => changeText(e.target.value)} />
          <fieldset className="grid gap-3 min-w-0 sm:grid-cols-[1fr_2fr] sm:items-start" disabled={loading}>
            <ModeSettings mode="summarize" settings={defaults.options} onChange={defaults.changeOptions} />
            <StudyField id="dashboard-instructions" label="Custom instructions (optional)" maxLength={1000}
              value={defaults.instructions} onChange={defaults.setInstructions} />
          </fieldset>
          {defaults.loading && <p role="status">Loading study preferences...</p>}
          {defaults.error && <p role="alert">Using standard defaults. <Button variant="secondary" size="sm" onClick={defaults.retry}>Retry preferences</Button></p>}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
            <UploadMaterial onUploadSuccess={changeText} loading={uploading} setLoading={setUploading} disabled={loading} />
            <Button loading={loading} disabled={uploading || defaults.loading || !text.trim()} onClick={summarize}>
              <Sparkles size={16} /> Generate summary
            </Button>
          </div>
          <Link className="inline-block text-sm underline" to="/workspace?mode=summarize">Summarize images or multiple files</Link>
          {error && <p role="alert" className="text-(--bb-error)">{error}</p>}
          {summary && <section aria-live="polite" className="border-t pt-4">
            <h2 className="font-bold mb-3">Your summary</h2>
            <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-7">{summary}</p>
          </section>}
        </Card>
        <div className="grid min-w-0 gap-4 content-start sm:grid-cols-2 xl:grid-cols-1">
          <Card className="p-4 sm:p-5 space-y-3 bg-linear-to-br from-transparent to-(--bb-accent-soft)">
            <BrandLogo size="lg" showTagline />
            <p className="text-sm leading-6 text-muted">Turn your study material into a concise summary. Review the extracted text before generating.</p>
          </Card>
          <Link to="/appearance">
            <Card interactive className="p-4 sm:p-5 flex items-center gap-3">
              <Palette className="text-accent" />
              <div className="flex-1"><h2 className="font-bold">Appearance Studio</h2><p className="text-sm text-muted">{activeTheme.name} · 16 themes</p></div>
              <ArrowUpRight size={18} />
            </Card>
          </Link>
        </div>
      </div>
      <section>
        <h2 className="text-xl font-bold mb-4">Learning tools</h2>
        <div className={grid ? "grid sm:grid-cols-2 xl:grid-cols-4 gap-4" : "grid gap-3"}>
          {NAV_GROUPS[1].items.map(({ icon: Icon, label, path }, index) => (
            <Link key={path} to={path} className="rounded-(--bb-radius) border p-5 flex items-center gap-3 hover:brightness-110"
              style={{ "--tone": "var(--bb-tool-" + ["summary", "notes", "flashcards", "quiz"][index] + ")",
                background: "linear-gradient(125deg, color-mix(in srgb, var(--tone) 17%, var(--bb-bg)), var(--bb-sidebar))",
                borderColor: "color-mix(in srgb, var(--tone) 40%, var(--bb-border))" }}>
              <div className={grid ? "grid gap-3" : "flex items-center flex-wrap gap-3"}>
                <Icon className="text-(--tone)" />
                <h3 className="font-bold">{label}</h3>
                <p className="text-xs text-muted">{["Condense your notes", "Organize key ideas", "Build a review deck", "Create practice questions"][index]}</p>
              </div>
              <ArrowUpRight size={16} className="ml-auto shrink-0" />
            </Link>
          ))}
        </div>
      </section>
      <DashboardProgress key={refresh} grid={grid} />
    </div>
  );
}
