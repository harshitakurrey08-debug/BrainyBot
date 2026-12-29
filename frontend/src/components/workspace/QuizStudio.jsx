import { useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { assessmentNotice, clockText, finishAttempt, reportText } from "../../utils/quiz";
import { ResultActions } from "./ResultActions";
import { QuizQuestion } from "./QuizQuestion";
import { QuizReport } from "./QuizReport";

const timestamp = () => Date.now();

function setup(ids) {
  return { ids, mode: "practice", minutes: 0, answers: {}, checked: {}, flags: {}, index: 0 };
}

// All attempt changes pass through the same deadline and identity check.
function transition(state, attemptId, now, patch, questions) {
  const { active } = state;
  if (!active || active.attemptId !== attemptId) return state;
  if (patch === "submit" || (active.deadline && now >= active.deadline)) {
    const result = finishAttempt(active, questions, now);
    return { result, original: state.original ?? result };
  }
  if (patch === "restart") return { original: state.original, active: setup(active.ids) };
  return { ...state, active: { ...active, ...patch, now } };
}

export function QuizStudio({ questions, sessionId, difficulty, pending, onRegenerate, onClear }) {
  const all = questions.map((_, id) => id);
  const [state, setState] = useState(() => ({ active: setup(all) }));
  const { active, result, original } = state;
  const attemptId = active?.attemptId;

  function change(patch) {
    const now = timestamp();
    setState(prev => transition(prev, attemptId, now, patch, questions));
  }

  useEffect(() => {
    if (!attemptId) return;
    function tick() {
      const now = timestamp();
      setState(prev => transition(prev, attemptId, now, {}, questions));
    }
    function warn(event) {
      const link = event.target.closest('a[href], [aria-label="Study mode"] button');
      if (!link || link.target === "_blank" || event.ctrlKey || event.metaKey) return;
      if (!window.confirm("Leave this quiz? Your current attempt will be lost.")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    document.addEventListener("click", warn, true);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
      document.removeEventListener("click", warn, true);
    };
  }, [attemptId, questions]);

  function start() {
    const started = timestamp();
    change({ started, sessionId, difficulty, attemptId: crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-"),
      deadline: active.minutes ? started + active.minutes * 60000 : null });
  }

  function retry(ids) {
    setState({ original, active: setup(ids) });
  }

  return (
    <section className="space-y-4 [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2" aria-label="Quiz Studio">
      <ResultActions quiz title="Quiz report" result={result && reportText(result, questions)} pending={pending}
        onClear={() => { if (!attemptId || window.confirm("Clear this quiz and discard your attempt?")) onClear(); }}
        onRegenerate={onRegenerate} />
      {original && original !== result && <p className="text-sm text-muted">
        Original attempt: {original.correct}/{original.total} ({original.scorePercent}%) &middot; {original.mode} &middot; {clockText(original.durationMs)}
      </p>}
      {result ? <QuizReport result={result} questions={questions} onRetry={retry} />
        : !attemptId ? <div className="space-y-4">
          <h3 className="font-bold text-lg">{active.ids.length} questions &middot; {difficulty}</h3>
          <p className="text-muted text-sm">{assessmentNotice}</p>
          <fieldset className="flex flex-wrap gap-3">
            <legend className="font-semibold mb-2">Attempt mode</legend>
            {["practice", "exam"].map(mode => <label key={mode} className="flex gap-2 items-center capitalize">
              <input type="radio" name="attempt-mode" value={mode} checked={active.mode === mode}
                onChange={() => change({ mode })} />{mode}
            </label>)}
          </fieldset>
          <p className="text-sm text-muted">{active.mode === "practice"
            ? "Check each answer for immediate feedback. Checked answers are locked."
            : "Change answers until submission. Feedback appears only after submission."}</p>
          <label className="grid gap-2 text-sm">Time limit
            <select className="bg-(--bb-surface-subtle) p-2 border rounded-(--bb-radius-sm)"
              value={active.minutes} onChange={e => change({ minutes: Number(e.target.value) })}>
              {[0, 5, 10, 15, 30].map(n => <option key={n} value={n}>{n ? n + " minutes" : "Untimed"}</option>)}
            </select>
          </label>
          <Button disabled={pending} onClick={start}>Start attempt</Button>
        </div> : <>
          <div className="flex flex-wrap gap-2 justify-between font-semibold">
            <span className="capitalize">{active.mode} &middot; {difficulty}</span>
            <span role="timer" className="tabular-nums">{active.deadline
              ? "Remaining " + clockText(Math.max(0, active.deadline - active.now) + 999)
              : "Elapsed " + clockText(Math.max(0, active.now - active.started))}</span>
          </div>
          <QuizQuestion active={active} questions={questions} change={change} />
          <p className="text-xs text-muted">Leaving, refreshing or generating a replacement ends this attempt.</p>
          <Button size="sm" variant="outline" onClick={() => {
            if (window.confirm("Discard your responses and return to attempt settings?")) change("restart");
          }}>Restart or change mode</Button>
        </>}
    </section>
  );
}
