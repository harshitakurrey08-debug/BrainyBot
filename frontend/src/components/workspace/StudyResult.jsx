import { QuizStudio } from "./QuizStudio";
import { FlashcardStudio } from "./FlashcardStudio";
import { RichContent } from "../ui/RichContent";
import { ResultActions } from "./ResultActions";
import { Sparkles } from "lucide-react";
import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";
import { Spinner } from "../ui/Spinner";

export function StudyResult({ mode, revision, difficulty, title, result, pending, sessionId, advanced, onClear, onRegenerate }) {
  const quiz = mode === "quiz";
  const deck = mode === "flashcards";
  return (
    <Card data-session-id={sessionId} data-print-result={advanced && !quiz && !deck && result ? "" : undefined} className="p-5 space-y-5 min-w-0 wrap-anywhere" aria-live={deck || quiz ? undefined : "polite"}>
      <h2 className="flex gap-2 items-center text-lg font-bold"><Sparkles size={18} className="text-accent" />{title}</h2>
      {advanced && !quiz && <ResultActions deck={deck} title={title} result={result} pending={pending}
        onClear={onClear} onRegenerate={onRegenerate} />}
      {pending && <div role="status" className="flex gap-3 items-center text-sm"><Spinner /> Generating your result…</div>}
      {!result ? pending ? null : <EmptyState title="Ready when you are" description="Your generated study material will appear here." />
        : quiz ? <QuizStudio key={revision} questions={result} sessionId={sessionId} difficulty={difficulty}
            pending={pending} onRegenerate={onRegenerate} onClear={onClear} />
        : deck ? <FlashcardStudio key={revision} cards={result} />
        : advanced ? <RichContent text={result} />
        : <div className="whitespace-pre-wrap text-sm leading-7">{result}</div>}
    </Card>
  );
}
