import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { useAuth } from "../hooks/useAuth";
import { useLibraryRead, useLibraryWrite } from "../hooks/useLibrary";
import { instructionsByStyle } from "../utils/learningPreferences";

const difficulty = ["easy", "medium", "hard"];
const counts = Array.from({ length: 13 }, (_, i) => i + 3);
const fields = [
  ["learningStyle", "Learning style", ["simple", "detailed", "exam_oriented"]],
  ["summaryLength", "Summary length", ["short", "medium", "detailed"]],
  ["notesStyle", "Notes style", ["concise", "detailed", "exam_prep"]],
  ["quizDifficulty", "Quiz difficulty", difficulty],
  ["quizCount", "Quiz questions", counts],
  ["flashcardDifficulty", "Flashcard difficulty", difficulty],
  ["flashcardCount", "Flashcard count", counts],
];

function useDraftWarning(dirty) {
  useEffect(() => {
    if (!dirty) return;
    function warn(event) {
      if (event.type === "click") {
        if (!event.target.closest("a[href]") || event.ctrlKey || event.metaKey) return;
        if (window.confirm("Leave without saving your changes?")) return;
        event.stopPropagation();
      } else event.returnValue = true;
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", warn, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", warn, true);
    };
  }, [dirty]);
}

function AccountForm({ initial, path, profile }) {
  const { applyProfile } = useAuth();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [notice, setNotice] = useState("");
  const { save, saving, error, clearError } = useLibraryWrite();
  const name = draft.name?.trim();
  const invalid = profile && (!name || name.length < 2 || name.length > 100);
  const changes = profile ? { name } : Object.fromEntries(fields
    .filter(([key]) => saved[key] !== draft[key]).map(([key]) => [key, draft[key]]));
  const dirty = profile ? name !== saved.name : Object.keys(changes).length > 0;
  useDraftWarning(dirty);

  function edit(key, value) {
    setDraft({ ...draft, [key]: value });
    clearError();
    setNotice("");
  }

  function submit(reset) {
    if (saving || (!reset && (!dirty || invalid))) return;
    if (reset && !window.confirm("Reset all seven learning preferences and discard any unsaved edits?")) return;
    setNotice("");
    save("patch", path, reset ? { reset: true } : changes, response => {
      const next = profile ? response.user : response.preferences;
      if (profile) applyProfile(next);
      setSaved(next);
      setDraft(next);
      setNotice(reset ? "Defaults restored." : "Changes saved.");
    });
  }

  return <Card className="p-5 sm:p-7">
    <form className="space-y-6" onSubmit={event => { event.preventDefault(); submit(false); }}>
      <fieldset disabled={saving} className="min-w-0 space-y-5">
        {profile ? <>
          <div className="flex items-center gap-4 flex-wrap">
            <span aria-hidden="true" className="grid place-items-center size-16 rounded-full text-xl font-bold text-accent bg-(--bb-accent-soft)">
              {saved.name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}
            </span>
            <div className="min-w-0">
              <h2 className="font-bold text-xl">{saved.name}</h2>
              <p className="text-muted text-sm">{Number.isFinite(Date.parse(saved.createdAt))
                ? "Member since " + new Date(saved.createdAt).toLocaleDateString(undefined, { dateStyle: "long" })
                : "Membership date unavailable"}</p>
            </div>
          </div>
          <label className="grid gap-2 text-sm">Display name
            <Input required maxLength={100} invalid={invalid} value={draft.name} onChange={e => edit("name", e.target.value)} />
          </label>
          {invalid && <p role="alert">Enter a name with 2 to 100 characters.</p>}
          <label className="grid gap-2 text-sm">Email (read only)
            <Input type="email" readOnly value={saved.email} />
          </label>
        </> : <div className="grid sm:grid-cols-2 gap-5">
          {fields.map(([key, label, choices]) => <label key={key} className={"grid gap-2 min-w-0 text-sm " + (key === "learningStyle" ? "sm:col-span-2" : "")}>
            {label}
            <select name={key} value={draft[key]} className="min-w-0 w-full p-2.5 border rounded-(--bb-radius-sm) bg-(--bb-surface-subtle)"
              onChange={e => edit(key, choices === counts ? Number(e.target.value) : e.target.value)}>
              {choices.map(choice => <option key={choice} value={choice}>
                {choice === "exam_prep" ? "Exam preparation" : String(choice).replace("_", " ").replace(/^./, c => c.toUpperCase())}
              </option>)}
            </select>
            {key === "learningStyle" && <span className="text-muted">Editable starting instruction &middot; {instructionsByStyle[draft[key]]}</span>}
          </label>)}
        </div>}
      </fieldset>
      <div role="status" className="text-sm text-muted">{saving ? "Saving..." : notice || (dirty && "Unsaved changes")}</div>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={saving} disabled={!dirty || invalid}>Save changes</Button>
        {dirty && <Button variant="secondary" disabled={saving} onClick={() => {
          setDraft(saved); clearError(); setNotice("");
        }}>Discard edits</Button>}
        {!profile && <Button variant="outline" disabled={saving} onClick={() => submit(true)}>Reset to defaults</Button>}
      </div>
    </form>
  </Card>;
}

export default function Account({ profile = false }) {
  const path = profile ? "/auth/profile" : "/auth/preferences";
  const request = useLibraryRead(path);
  return <div className="max-w-3xl mx-auto space-y-5 wrap-anywhere">
    <h1 className="text-3xl font-bold">{profile ? "My Profile" : "Learning settings"}</h1>
    <p className="text-muted">{profile ? "Choose how your name appears across BrainyBot." :
      "Set your starting choices for new study materials. You can change them before generating."}</p>
    {request.error ? <div role="alert"><p>{request.error}</p><Button onClick={request.retry}>Retry</Button></div>
      : request.data ? <AccountForm path={path} profile={profile} initial={profile ? request.data.user : request.data.preferences} />
      : <Card className="p-6 h-40 motion-safe:animate-pulse" role="status">Loading account...</Card>}
    <Link to={profile ? "/settings" : "/appearance"} className="underline">{profile ? "Learning settings" : "Appearance Studio"}</Link>
  </div>;
}
