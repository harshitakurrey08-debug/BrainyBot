import { useEffect, useRef } from "react";
import { generateStudy, studyError } from "../api/aiApi";

// Ignore late responses after cancellation, navigation or account changes.
export function useStudyRequest(mode) {
  const request = useRef(null);

  function cancel() {
    request.current?.abort();
    request.current = null;
  }

  useEffect(() => cancel, [mode]);

  async function send(input, { start, success, failure }) {
    if (!input || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    start();
    try {
      const output = await generateStudy(mode, input, controller.signal);
      if (request.current === controller) success(output);
    } catch (error) {
      if (request.current === controller) failure(studyError(error));
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  return { send, cancel };
}
