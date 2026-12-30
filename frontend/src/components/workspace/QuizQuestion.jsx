import { Check, Flag } from "lucide-react";
import { Button } from "../ui/Button";
import { RichContent } from "../ui/RichContent";
import { countLabel } from "../../utils/countLabel";

export function AnswerKey({ question }) {
  return (
    <div className="space-y-2">
      <h4 className="font-semibold">Correct answer</h4>
      <RichContent text={question.answer} />
      <h4 className="font-semibold">Explanation</h4>
      <RichContent text={question.explanation || "No explanation was saved for this question."} />
    </div>
  );
}

export function QuizQuestion({ active, questions, change }) {
  const { ids, index, answers, flags, checked, mode, confirming } = active;
  const id = ids[index];
  const question = questions[id];
  const selected = answers[id];
  const locked = checked[id];
  const answered = Object.keys(answers).length;
  const correct = question.options[selected] === question.answer;
  const move = position => change({ index: position, confirming: false });

  return (
    <>
      <div className="space-y-2">
        <p className="text-sm" role="status">{answered} of {ids.length} answered &middot; {ids.length - answered} unanswered</p>
        <progress className="block w-full h-2 accent-(--bb-accent)" value={answered} max={ids.length} aria-label="Answered questions" />
        <nav aria-label="Question navigator" className="flex flex-wrap gap-2">
          {ids.map((key, position) => {
            const current = position === index;
            const done = answers[key] !== undefined;
            const status = [current && "current", done ? "answered" : "unanswered", flags[key] && "flagged"].filter(Boolean);
            return <Button key={key} variant={current ? "primary" : "outline"} size="sm"
              className={current ? "underline" : ""} aria-current={current ? "step" : undefined}
              aria-label={"Question " + (position + 1) + ", " + status.join(", ")} onClick={() => move(position)}>
              {position + 1}{done && <Check size={14} />}{flags[key] && <Flag size={14} />}
            </Button>;
          })}
        </nav>
      </div>
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h3 className="font-bold" aria-live="polite">Question {index + 1} of {ids.length}</h3>
        <Button size="sm" variant="secondary" aria-pressed={!!flags[id]}
          onClick={() => change({ flags: { ...flags, [id]: !flags[id] } })}>
          <Flag size={14} />{flags[id] ? "Remove review flag" : "Mark for review"}
        </Button>
      </div>
      <div key={id} className="space-y-3">
        <div className="text-lg"><RichContent text={question.question} /></div>
        <fieldset className="space-y-2 min-w-0" disabled={!!locked}>
          <legend className="sr-only">Choose one answer for question {index + 1}</legend>
          {question.options.map((option, i) => (
            <div key={i} className="relative flex items-start gap-3 border rounded-(--bb-radius-sm) p-3 focus-within:outline-2 has-checked:bg-(--bb-accent-soft) has-checked:border-(--bb-accent)">
              <input type="radio" id={"quiz-radio-" + i} name="quiz-option" className="relative z-10 mt-1.5 shrink-0 accent-(--bb-accent)"
                checked={selected === i} aria-labelledby={"quiz-option-" + i}
                onChange={() => change({ answers: { ...answers, [id]: i }, confirming: false })} />
              <label htmlFor={"quiz-radio-" + i} className="absolute inset-0 cursor-pointer"><span className="sr-only">Option {i + 1}</span></label>
              <div id={"quiz-option-" + i} className="min-w-0 flex-1 [&_a]:relative [&_pre]:relative [&_.ai-table]:relative">
                <RichContent text={option} />
              </div>
            </div>
          ))}
        </fieldset>
      </div>
      {mode === "practice" && (locked ?
        <div role="status" className="p-4 space-y-2 bg-(--bb-surface-subtle) rounded-(--bb-radius-sm)">
          <p className={correct ? "font-bold text-accent" : "font-bold text-(--bb-error)"}>{correct ? "Correct" : "Incorrect"}</p>
          <AnswerKey question={question} />
        </div> :
        <Button disabled={selected === undefined} onClick={() => change({ checked: { ...checked, [id]: true } })}>Check answer</Button>)}
      <div className="flex gap-2 flex-wrap justify-between">
        <Button variant="secondary" disabled={!index} onClick={() => move(index - 1)}>Previous</Button>
        <Button variant="secondary" disabled={index === ids.length - 1} onClick={() => move(index + 1)}>Next</Button>
      </div>
      {confirming ? <div className="space-y-3 border-t pt-3">
        <p role="alert">Submit {countLabel(answered, "selected answer")}? {ids.length - answered} unanswered. All selections will be scored and locked.</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => change("submit")}>Confirm submission</Button>
          <Button variant="outline" onClick={() => change({ confirming: false })}>Keep working</Button>
        </div>
      </div> : <Button className="w-full" onClick={() => change({ confirming: true })}>Submit quiz</Button>}
    </>
  );
}
