import { useState } from "react";
import { assessmentNotice, clockText } from "../../utils/quiz";
import { Button } from "../ui/Button";
import { RichContent } from "../ui/RichContent";
import { AnswerKey } from "./QuizQuestion";
import { countLabel } from "../../utils/countLabel";

export function QuizReport({ notice = assessmentNotice, result, questions, onRetry, saving, actions }) {
  const [filter, setFilter] = useState("all");
  const { mode, difficulty, total, correct, incorrect, unanswered, accuracy, scorePercent, durationMs, outcomes } = result;
  const missed = outcomes.filter(row => row.status !== "correct");
  const wrong = outcomes.filter(row => row.status === "incorrect");

  return (
    <section data-print-result="" className="space-y-5">
      <p className="text-sm text-muted">{result._id ? "Saved report" : "Local report · save unconfirmed"} · {result.attemptKind === "targeted" ? "Targeted retry" : "Full attempt"} · {new Date(result.completedAt).toLocaleString()}</p>
      <div className="p-4 rounded-(--bb-radius) bg-(--bb-accent-soft) print:bg-transparent space-y-3">
        <h3 className="text-lg font-bold" role="status">{result.expired ? "Time expired. Quiz submitted." : "Quiz complete"}</h3>
        <p className="capitalize text-sm">{mode} &middot; {difficulty} &middot; {countLabel(total, "question")}</p>
        <p className="text-2xl font-bold">Score: {correct}/{total} ({scorePercent}%)</p>
        <div className="h-2 bg-(--bb-surface) rounded-full overflow-hidden print:hidden">
          <div className="h-full bg-accent" style={{ width: scorePercent + "%" }} />
        </div>
        <div className="flex gap-x-4 gap-y-2 flex-wrap font-semibold">
          <span>{correct} correct</span><span>{incorrect} incorrect</span><span>{unanswered} unanswered</span>
        </div>
        <p>Accuracy among answered questions: {accuracy}%{unanswered === total && " (none answered)"}</p>
        <p>Time taken: {clockText(durationMs)}</p>
        <p className="text-sm text-muted">{notice}</p>
      </div>
      {actions}
      {wrong.length ? <div className="space-y-2">
        <h3 className="font-bold">{wrong.length === 1 ? "Revisit this question" : "Revisit these questions"}</h3>
        {wrong.map(({ id, topic }) => <div key={id} className="border-l-2 pl-3">
          <RichContent text={typeof topic === "string" && topic.trim() ? topic : questions[id].question} />
        </div>)}
      </div> : <p>{unanswered ? "Try the unanswered questions to finish your review." : "You answered every question correctly."}</p>}
      <div className="flex flex-wrap gap-2 print:hidden">
        {!!missed.length && result._id && <Button size="sm" onClick={() => onRetry(missed.map(row => row.id), result._id)}>
          Retry missed ({missed.length})
        </Button>}
        <Button disabled={saving} variant="secondary" size="sm" onClick={() => onRetry(questions.map((_, i) => i))}>Retake full quiz</Button>
      </div>
      <h3 className="text-lg font-bold">Answer review</h3>
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 print:hidden" role="group" aria-label="Filter review">
        {["all", "correct", "incorrect", "unanswered"].map(value => (
          <Button size="sm" key={value} className="max-sm:px-1 max-sm:min-h-9" variant={value === filter ? "primary" : "secondary"}
            aria-pressed={value === filter} onClick={() => setFilter(value)}>{value[0].toUpperCase() + value.slice(1)}</Button>
        ))}
      </div>
      {filter !== "all" && !result[filter] && <p className="print:hidden">No {filter} questions.</p>}
      {outcomes.map(({ id, selected, correctOption, status, flagged }) => (
        <section key={id} className={"border-t pt-4 space-y-3 " + (filter !== "all" && status !== filter ? "hidden print:block" : "")}>
          <h4 className="font-bold capitalize">Q{id + 1} &middot; {status}{flagged && " (flagged)"}</h4>
          <RichContent text={questions[id].question} />
          <p className="font-semibold">Your answer</p>
          <RichContent text={questions[id].options[selected] ?? "Unanswered"} />
          <AnswerKey question={{ ...questions[id], answer: questions[id].options[correctOption] }} />
        </section>
      ))}
    </section>
  );
}
