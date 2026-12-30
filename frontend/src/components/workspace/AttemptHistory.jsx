import { useState } from "react";
import { useLibraryRead } from "../../hooks/useLibrary";
import { Button } from "../ui/Button";

export function AttemptHistory({ sessionId, onClose, renderReport }) {
  const [global, setGlobal] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, select] = useState(null);
  const base = global ? "" : "/sessions/" + sessionId;
  const request = useLibraryRead(selected ? "/quiz-attempts/" + selected
    : base + "/quiz-attempts?limit=5&page=" + page);
  const { data, error } = request;
  return <section aria-label="Attempt history" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
      <h3 className="font-bold">Attempt history</h3>
      <Button variant="secondary" size="sm" data-replace-study="" data-return-history="" onClick={() => selected ? select(null) : onClose()}>
        {selected ? "Back to history" : "Back to quiz"}
      </Button>
    </div>
    {!selected && <div className="flex flex-wrap gap-2">
      {["This quiz", "All quizzes"].map((text, i) => <Button key={text} size="sm"
        aria-pressed={global === !!i} variant={global === !!i ? "primary" : "secondary"}
        onClick={() => { setGlobal(!!i); setPage(1); }}>{text}</Button>)}
    </div>}
    {error ? <div role="alert"><p>{error}</p><Button onClick={request.retry}>Retry</Button></div>
      : !data ? <p role="status">Loading attempts…</p>
      : selected ? renderReport(data) : <>
        {!data.attempts.length && <p>No saved attempts yet.</p>}
        {data.attempts.map(row => <div key={row._id} className="border-t pt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="space-y-1">
            <p className="font-semibold">{new Date(row.completedAt).toLocaleString()} · {row.attemptKind === "targeted" ? "Targeted retry" : "Full attempt"}</p>
            <p className="capitalize">{row.mode} · {row.difficulty}</p>
            <p>Score {row.correct}/{row.total} ({row.scorePercent}%) · Accuracy {row.accuracy}%</p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => select(row._id)}>Open report</Button>
        </div>)}
        {(page > 1 || data.pagination.hasMore) && <div className="flex flex-wrap gap-2 items-center">
          <Button size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page} of {data.pagination.totalPages}</span>
          <Button size="sm" disabled={!data.pagination.hasMore} onClick={() => setPage(page + 1)}>Next</Button>
        </div>}
      </>}
  </section>;
}
