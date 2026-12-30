import { useAttemptSync } from "../../hooks/useLearningSync";
import { AttemptHistory } from "./AttemptHistory";
import { useCallback, useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { assessmentNotice, clockText, finishAttempt, reportText } from "../../utils/quiz";
import { ResultActions } from "./ResultActions";
import { countLabel } from "../../utils/countLabel";
import { QuizQuestion } from "./QuizQuestion";
import { QuizReport } from "./QuizReport";

const timestamp = () => Date.now();

function setup(ids, parentAttempt) {
  return { ids, parentAttempt, mode: "practice", minutes: 0, answers: {}, checked: {}, flags: {}, index: 0 };
}

// All attempt changes pass through the same deadline and identity check.
function transition(state, attemptId, now, patch, questions) {
  const { active } = state;
  if (!active || active.attemptId !== attemptId) return state;
  if (patch === "submit" || (active.deadline && now >= active.deadline)) {
    const result = {
      ...finishAttempt(active, questions, now), parentAttempt: active.parentAttempt,
      attemptKind: active.parentAttempt ? "targeted" : "full",
    };
    return { result, original: state.original ?? result };
  }
  if (patch === "restart") return { original: state.original, active: setup(active.ids, active.parentAttempt) };
  return { ...state, active: { ...active, ...patch, now } };
}

function savedResult(attempt) {
  return {
    ...attempt, sessionId: attempt.session,
    outcomes: attempt.outcomes.map(row => ({ ...row, id: row.questionId, selected: row.selectedOption })),
  };
}

export function QuizStudio({ saved, previous, notice = assessmentNotice, questions, sessionId, difficulty, pending, onRegenerate, onClear }) {
  const all = questions.map((_, id) => id);
  const [history, setHistory] = useState(false);
  const [state, setState] = useState(() => {
    if (!previous) return { active: setup(all) };
    const report = savedResult(previous);
    return { original: report, result: report };
  });
  const accept = useCallback(attempt => {
    setState(prev => {
      if (prev.result?.attemptId !== attempt.attemptId) return prev;
      const report = savedResult(attempt);
      return { result: report, original: prev.original === prev.result ? report : prev.original };
    });
  }, []);
  const sync = useAttemptSync(state.result, accept);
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
      const link = event.target.closest('a[href], [aria-label="Study mode"] button, [data-return-history]');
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

  function retry(ids, parentAttempt) {
    setState({ original, active: setup(ids, parentAttempt) });
  }

  if (history) return <AttemptHistory sessionId={sessionId} onClose={() => setHistory(false)}
    renderReport={({ attempt, quiz }) => <>
      <h3 className="font-semibold">{quiz.title || "Saved quiz"}</h3>
      <QuizStudio key={attempt._id} previous={attempt} questions={quiz.output} sessionId={attempt.session}
        difficulty={attempt.difficulty} notice={quiz.source === "ai" ? assessmentNotice : "Saved practice assessment. This quiz has not been formally validated."} />
    </>} />;

  const actions = <ResultActions quiz title="Quiz report" result={result && reportText(result, questions, notice)} pending={pending}
    onClear={onClear && (() => { if (!attemptId || window.confirm("Clear this quiz and discard your attempt?")) onClear(); })}
    onRegenerate={onRegenerate} />;

  return (
    <section className="space-y-4 [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2" aria-label="Quiz Studio">
      {saved && !attemptId && !sync.pending && <Button size="sm" variant="secondary" className="print:hidden"
        onClick={() => setHistory(true)}>Attempt history</Button>}
      {sync.pending && <div className="flex flex-wrap items-center gap-2 print:hidden">
        <p role={sync.error ? "alert" : "status"}>{sync.error || "Saving attempt…"}</p>
        {sync.error && <Button size="sm" onClick={sync.retry}>Retry save</Button>}
      </div>}
      {!sessionId && <p>Local practice only. No saved quiz ID.</p>}
      {!result && actions}
      {original && original !== result && <p className="text-sm text-muted">
        Original attempt: {original.correct}/{original.total} ({original.scorePercent}%) &middot; {original.mode} &middot; {clockText(original.durationMs)}
      </p>}
      {result ? <QuizReport notice={notice} result={result} questions={questions} onRetry={retry} saving={sync.pending} actions={actions} />
        : !attemptId ? <div className="space-y-4">
          <h3 className="font-bold text-lg">{countLabel(active.ids.length, "question")} &middot; {difficulty}</h3>
          {active.parentAttempt && <p className="font-semibold">Targeted retry</p>}
          <p className="text-muted text-sm">{notice}</p>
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
