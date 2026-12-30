import { useLibraryRead } from "../../hooks/useLibrary";
import { useDeckSync } from "../../hooks/useLearningSync";
import { useId, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw, Shuffle } from "lucide-react";
import { Button } from "../ui/Button";
import { RichContent } from "../ui/RichContent";
import { deckProgress, shuffled } from "../../utils/flashcards";
import "./FlashcardStudio.css";

const labels = { known: "Got it", learning: "Still learning" };

function Progress({ total, ratings }) {
  const { known, learning, unreviewed, reviewedPercent, masteryPercent } = deckProgress(total, ratings);
  return (
    <div className="space-y-2 text-sm" role="status">
      <div className="flex flex-wrap justify-between gap-2 font-semibold">
        <span>Deck progress</span><span>{reviewedPercent}% reviewed</span>
      </div>
      <div className="h-2 rounded-full bg-(--bb-surface-subtle) overflow-hidden flex" aria-hidden="true">
        <div className="bg-accent" style={{ width: known / total * 100 + "%" }} />
        <div className="bg-accent opacity-45" style={{ width: learning / total * 100 + "%" }} />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <span>{known} known</span><span>{learning} still learning</span><span>{unreviewed} unreviewed</span>
      </div>
      {!unreviewed && <div className="rounded-(--bb-radius-sm) p-3 bg-(--bb-accent-soft)">
        <h3 className="font-bold">Deck complete</h3>
        <p>Self-assessed mastery: {masteryPercent}% ({known} of {total} known). Based on your ratings, not a quiz score.</p>
      </div>}
    </div>
  );
}

export function FlashcardStudio({ cards, sessionId }) {
  const request = useLibraryRead(sessionId ? "/sessions/" + sessionId + "/flashcard-progress" : null);
  if (request.error) return <div role="alert" className="space-y-2">
    <p>Could not load ratings. {request.error}</p>
    <Button onClick={request.retry}>Retry loading</Button>
  </div>;
  if (sessionId && !request.data) return <p role="status">Loading saved progress…</p>;
  return <Deck cards={cards} sessionId={sessionId} initial={request.data?.progress ?? { ratings: [], revision: 0 }}
    reload={request.retry} />;
}

function Deck({ cards, sessionId, initial, reload }) {
  const faceId = useId();
  const [order, setOrder] = useState(() => cards.map((_, i) => i));
  const { ratings, update: setRatings, status, retry } = useDeckSync(sessionId, initial);
  const [review, setReview] = useState(false);
  const [browse, setBrowse] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const learning = order.filter(id => ratings[id] === "learning");
  const visible = review ? learning : order;
  const current = visible[index];
  const card = cards[current];

  function move(next) {
    if (next < 0 || next >= visible.length) return;
    setIndex(next);
    setRevealed(false);
  }

  function practice(filtered) {
    setBrowse(false);
    setReview(filtered);
    move(0);
  }

  function rate(value) {
    setRatings({ ...ratings, [current]: value });
    if (review && value === "known") {
      if (learning.length === 1) practice(false);
      else move(Math.min(index, learning.length - 2));
    }
  }

  function navigate(event) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(index + (event.key === "ArrowLeft" ? -1 : 1));
    }
  }

  return (
    <section aria-label="Flashcard studio" className="flash-studio space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <p role={status.failed ? "alert" : "status"}>{sessionId ? status.message : "Local practice only. No saved deck ID."}</p>
        {status.failed && !status.conflict && <Button size="sm" onClick={retry}>Retry save</Button>}
        {status.failed && <Button size="sm" variant="secondary" onClick={() => {
          if (window.confirm("Discard local edits and reload the latest saved ratings?")) reload();
        }}>Reload saved ratings</Button>}
      </div>
      <Progress total={cards.length} ratings={ratings} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={browse ? "secondary" : "primary"} aria-pressed={!browse}
          onClick={() => { setBrowse(false); setRevealed(false); }}>Study</Button>
        <Button size="sm" variant={browse ? "primary" : "secondary"} aria-pressed={browse}
          onClick={() => { setBrowse(true); setReview(false); setRevealed(false); }}>Browse all</Button>
        <Button size="sm" variant="outline" onClick={() => { setOrder(shuffled(order)); move(0); }}>
          <Shuffle size={14} />Shuffle
        </Button>
      </div>
      {browse ? order.map((id, position) => (
        <section key={id} className="border-t pt-4 space-y-3">
          <h3 className="font-semibold text-sm">Card {position + 1} &middot; {labels[ratings[id]] || "Unreviewed"}</h3>
          <RichContent text={cards[id].question} />
          <div className="p-3 bg-(--bb-surface-subtle) rounded-(--bb-radius-sm)">
            <h4 className="font-semibold text-sm mb-2">Answer</h4>
            <RichContent text={cards[id].answer} />
          </div>
        </section>
      )) : <>
        <div className="rounded-(--bb-radius) border bg-(--bb-surface-subtle) p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap justify-between gap-2 text-sm text-muted" role="status">
            <span>{review ? "Review" : "Card"} {index + 1} of {visible.length}</span>
            <span>{labels[ratings[current]] || "Unreviewed"}</span>
          </div>
          <div id={faceId} aria-live="polite" aria-atomic="true">
            <div className="flash-face min-h-36 space-y-3" key={current + "-" + revealed}>
              <h3 className="text-accent text-sm font-bold">{revealed ? "Answer" : "Question"}</h3>
              <RichContent text={revealed ? card.answer : card.question} />
            </div>
          </div>
          <Button className="w-full" aria-expanded={revealed} aria-controls={faceId}
            aria-keyshortcuts="ArrowLeft ArrowRight" onKeyDown={navigate}
            onClick={() => setRevealed(!revealed)}>{revealed ? "Show question" : "Reveal answer"}</Button>
          <p className="text-xs text-muted text-center">With this button focused, use left and right arrows to move between cards.</p>
        </div>
        {revealed && <div className="flex flex-wrap gap-2" role="group" aria-label="Rate your recall">
          {Object.entries(labels).map(([value, label]) => (
            <Button key={value} disabled={status.failed} className="flex-1" aria-pressed={ratings[current] === value}
              variant={ratings[current] === value ? "primary" : "outline"} onClick={() => rate(value)}>{label}</Button>
          ))}
        </div>}
        <div className="flex flex-wrap gap-2 justify-between">
          <Button variant="secondary" disabled={!index} onClick={() => move(index - 1)}>
            <ArrowLeft size={16} />Previous
          </Button>
          <Button variant="secondary" disabled={index === visible.length - 1} onClick={() => move(index + 1)}>
            Next<ArrowRight size={16} />
          </Button>
        </div>
      </>}
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button size="sm" variant="secondary" disabled={!learning.length} onClick={() => practice(!review)}>
          {review ? "Return to full deck" : "Review still learning (" + learning.length + ")"}
        </Button>
        <Button size="sm" variant="outline" disabled={status.failed} onClick={() => {
          if (!window.confirm("Reset all ratings for this deck and restart practice?")) return;
          setRatings({});
          setOrder(cards.map((_, i) => i));
          practice(false);
        }}><RotateCcw size={14} />Restart practice</Button>
      </div>
    </section>
  );
}
