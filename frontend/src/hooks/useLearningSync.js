import { useEffect, useRef, useState } from "react";
import api from "../api/axios";

function failure(error) {
  switch (error.response?.status) {
    case 404: return "The material or parent attempt is unavailable.";
    case 409: return "Conflicting saved data. Your changes were not applied.";
    case 429: return "Request limit reached. Wait before retrying.";
    case 400: return "The server could not validate this practice record.";
    default: return "Save not confirmed. Check your connection and retry.";
  }
}

function useLeaveWarning(dirty) {
  useEffect(() => {
    if (!dirty) return;
    function leave(event) {
      if (event.type === "click") {
        const target = event.target.closest('a[href], [aria-label="Study mode"] button, [data-replace-study]');
        if (!target || target.hasAttribute('download') || target.target === "_blank" || event.metaKey || event.ctrlKey) return;
      }
      if (event.type === "beforeunload") {
        event.preventDefault();
        event.returnValue = true;
      } else if (!window.confirm("Saving is incomplete. Leave and risk losing your latest changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", leave);
    document.addEventListener("click", leave, true);
    document.addEventListener("submit", leave, true);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("click", leave, true);
      document.removeEventListener("submit", leave, true);
    };
  }, [dirty]);
}

// A failed PUT may already have committed. Replay that exact snapshot first,
// then send the most recent edits using the acknowledged revision.
export function useDeckSync(sessionId, initial) {
  const [ratings, setRatings] = useState(() => Object.fromEntries(
    initial.ratings.map(row => [row.cardId, row.state])
  ));
  const queue = useRef({ revision: initial.revision, latest: ratings });
  const [status, setStatus] = useState({ message: initial.revision ? "Saved progress restored" : "Ready to review" });
  useLeaveWarning(status.dirty);
  useEffect(() => {
    const work = queue.current;
    return () => work.request?.abort();
  }, []);

  async function flush() {
    const work = queue.current;
    if (work.request || !sessionId) return;
    const controller = new AbortController();
    work.request = controller;
    setStatus({ dirty: true, message: "Saving progress…" });
    try {
      let done;
      do {
        work.snapshot ??= work.latest;
        const { data } = await api.put("/sessions/" + sessionId + "/flashcard-progress", {
          expectedRevision: work.revision,
          ratings: Object.entries(work.snapshot).map(([id, state]) => ({ cardId: Number(id), state })),
        }, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!Number.isSafeInteger(data?.progress?.revision) || data.progress.revision < work.revision) {
          throw new Error("Unexpected progress confirmation");
        }
        work.revision = data.progress.revision;
        done = work.snapshot === work.latest;
        work.snapshot = null;
      } while (!done);
      setStatus({ message: "Progress saved" });
    } catch (error) {
      if (!controller.signal.aborted) setStatus({
        dirty: true, failed: true, conflict: error.response?.status === 409, message: failure(error),
      });
    } finally {
      work.request = null;
    }
  }

  function update(next) {
    if (status.failed) return;
    queue.current.latest = next;
    setRatings(next);
    flush();
  }
  return { ratings, update, status, retry: flush };
}

export function useAttemptSync(result, onSaved) {
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const pending = !!result?.sessionId && !result._id;
  useLeaveWarning(pending);
  useEffect(() => {
    if (!pending) return;
    const controller = new AbortController();
    const { sessionId, attemptId, mode, expired, durationMs, parentAttempt, outcomes } = result;
    const body = {
      attemptId, mode, expired, durationMs, attemptKind: parentAttempt ? "targeted" : "full",
      ...(parentAttempt && { parentAttempt }),
      answers: outcomes.map(({ id, selected, flagged }) => ({ questionId: id, selectedOption: selected, flagged })),
    };
    api.post("/sessions/" + sessionId + "/quiz-attempts", body, { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        const saved = data?.attempt;
        if (!saved?._id || saved.attemptId !== attemptId || saved.session !== sessionId ||
            !Array.isArray(saved.outcomes) || saved.outcomes.length !== outcomes.length) {
          throw new Error("Unexpected attempt confirmation");
        }
        onSaved(saved);
      }).catch(reason => {
        if (!controller.signal.aborted) setError(failure(reason));
      });
    return () => controller.abort();
  }, [pending, result, retry, onSaved]);
  return { pending, error, retry: () => { setError(""); setRetry(n => n + 1); } };
}
