import { useStudyDefaults } from "../hooks/useStudyDefaults";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FileText, Layers, ListChecks, MessageSquare, NotebookPen } from "lucide-react";
import { useStudyRequest } from "../hooks/useStudyRequest";
import { AskChat } from "../components/workspace/AskChat";
import { combinedLength, TEXT_LIMIT } from "../utils/studyFiles";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { ErrorState } from "../components/ui/ErrorState";
import { Attachments } from "../components/workspace/Attachments";
import { ModeSettings, NotePresets, StudyField } from "../components/workspace/StudyFields";
import { GenerateAction } from "../components/workspace/GenerateAction";
import { StudyResult } from "../components/workspace/StudyResult";

const modes = [
  { id: "ask", label: "Ask AI", icon: MessageSquare, title: "Answer", path: "/ask" },
  { id: "summarize", label: "Summarize", icon: FileText, title: "Summary", path: "/tools/summarizer" },
  { id: "notes", label: "AI Notes", icon: NotebookPen, title: "Study notes", path: "/tools/notes" },
  { id: "flashcards", label: "Flashcards", icon: Layers, title: "Flashcards", path: "/tools/flashcards" },
  { id: "quiz", label: "Quiz", icon: ListChecks, title: "Quiz Studio", path: "/tools/quiz" },
];


export default function Workspace() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const selected = new URLSearchParams(search).get("mode");
  const active = modes.find(m => pathname === "/workspace" ? m.id === selected : m.path === pathname) || modes[0];
  const mode = active.id;
  const [material, setMaterial] = useState("");
  const defaults = useStudyDefaults(mode);
  const { instructions, setInstructions, options } = defaults;
  const [attachments, setAttachments] = useState([]);
  const [checking, setChecking] = useState(false);
  const [generation, setGeneration] = useState({ mode });
  const advanced = mode !== "ask";
  const { pending, success, error } = generation;
  const previous = advanced ? success : undefined;
  if (generation.mode !== mode) setGeneration({ mode });
  const { send, cancel } = useStudyRequest(mode);
  const text = material.trim();
  const length = combinedLength(text, attachments);
  const invalid = length > TEXT_LIMIT ? "Shorten the text or remove a TXT file to stay within 25,000 characters."
    : !text && !defaults.hasCustomText && !attachments.length ? "Add study material, an attachment or instructions." : "";

  function generate(event) {
    event.preventDefault();
    if (checking || defaults.loading || invalid) return;
    run({
      text, customPrompt: instructions, options, files: attachments.map(item => item.file),
    });
  }

  function run(input) {
    send(input, {
      start: () => setGeneration({ mode, pending: true, success: previous }),
      success: output => setGeneration({ mode, success: { ...output, input, revision: (previous?.revision ?? 0) + 1 } }),
      failure: error => setGeneration({ mode, success: previous, error }),
    });
  }

  return (
    <div className="space-y-3 sm:space-y-5">
      <header className="bb-ambient-banner py-1 sm:py-3">
        <h1 className="text-2xl sm:text-3xl font-bold">AI Study Workspace</h1>
        <p className="mt-2 text-muted text-sm">Ask a question or turn your material into revision tools.</p>
      </header>
      <div role="group" aria-label="Study mode" className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
        {modes.map(({ id, label, icon: Icon, path }) => (
          <Button key={id} className="first:col-span-2 max-sm:px-2" disabled={pending} variant={id === mode ? "primary" : "secondary"}
            aria-pressed={id === mode} onClick={() => navigate(path)}>
            <Icon size={16} />{label}
          </Button>
        ))}
      </div>
      {defaults.loading && <p role="status">Loading study preferences...</p>}
      {defaults.error && <p role="alert">Using standard defaults. <Button size="sm" variant="outline" onClick={defaults.retry}>Retry preferences</Button></p>}
      {mode === "ask" ? <AskChat send={send} cancel={cancel} defaultPrompt={defaults.instruction} loadingDefaults={defaults.loading} /> : (
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Card className="p-4 sm:p-5 min-w-0">
          <form onSubmit={generate} className="grid gap-4">
            <fieldset disabled={pending} className="grid gap-4 min-w-0">
              <div>
                <StudyField id="material" label="Study material"
                  value={material} rows={6} onChange={setMaterial} placeholder="Paste notes, a passage or a topic…" />
                <p className="text-xs text-muted mt-1">{length.toLocaleString()} / 25,000 characters including TXT files</p>
              </div>
              <Attachments items={attachments} onChange={setAttachments} disabled={pending} checking={checking} setChecking={setChecking} />
              {mode === "notes" && <NotePresets onSelect={setInstructions} />}
              <StudyField id="instructions" label={"Custom instructions (optional) · " + instructions.length + "/1,000"}
                value={instructions} onChange={setInstructions} maxLength={1000} placeholder="Focus on key definitions and give examples…" />
              <ModeSettings mode={mode} settings={options} onChange={defaults.changeOptions} />
            </fieldset>
            {invalid && <p role="status" className="text-sm text-muted">{invalid}</p>}
            {error && <ErrorState title="Generation failed" message={error} />}
            {generation.cancelled && <p role="status" className="text-sm text-muted">Request cancelled here. The server may still finish processing it.</p>}
            <GenerateAction pending={pending} disabled={checking || defaults.loading || !!invalid}
              label="Generate"
              onCancel={() => {
                cancel();
                setGeneration({ mode, success: previous, cancelled: true });
              }} />
          </form>
        </Card>
        <StudyResult mode={mode} revision={success?.revision} title={active.title} result={success?.result} pending={pending}
          difficulty={success?.input.options?.difficulty} sessionId={success?.sessionId} advanced={advanced}
          onRegenerate={() => run(success?.input)} onClear={() => setGeneration({ mode })} />
      </div>)}
    </div>
  );
}
