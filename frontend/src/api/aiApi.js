import api from "./axios";

const outputs = { ask: "answer", summarize: "summary", notes: "notes", flashcards: "flashcards", quiz: "quiz" };

export function validateOutput(mode, result, count, saved = false) {
  const readable = value => typeof value === "string" && value.trim();
  if (mode !== "quiz" && mode !== "flashcards") return readable(result);
  if (result?.length !== count || count < (saved ? 1 : 3) || count > 15) return false;
  return Array.isArray(result) && result.length && result.every(item =>
    readable(item?.question) && readable(item.answer) &&
    (mode !== "quiz" || (Array.isArray(item.options) && item.options.length === 4 &&
      item.options.every(readable) && new Set(item.options.map(value => value.trim().toLowerCase())).size === 4 &&
      item.options.includes(item.answer) && ((saved && item.explanation == null) || readable(item.explanation))))
  );
}

// Ask history is an optional array of alternating { role, text } pairs.
export async function generateStudy(mode, { text, customPrompt, options, history, files = [] }, signal) {
  const fields = { text: text.trim() };
  if (customPrompt?.trim()) fields.customPrompt = customPrompt.trim();
  if (options) fields.options = options;
  if (mode === "ask" && history?.length) fields.history = history;

  let body = fields;
  if (files.length) {
    body = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      body.append(key, typeof value === "string" ? value : JSON.stringify(value));
    }
    for (const file of files) body.append("files", file);
  }

  const { data } = await api.post("/ai/" + mode, body, { signal });
  const result = data?.[outputs[mode]];
  if (!validateOutput(mode, result, options?.count ?? 5)) throw new Error("The response was incomplete. Please try again.");
  return { result, sessionId: data.sessionId, attachments: data.attachments };
}

export function studyError(error) {
  const { status, data } = error.response || {};
  if (status === 401) return "Your session expired. Please sign in again.";
  if (status === 429) return "Request limit or Gemini quota reached. Please wait before trying again.";
  if (["ECONNABORTED", "ETIMEDOUT"].includes(error.code) || data?.code === "AI_TIMEOUT")
    return "The request timed out. The server may still finish processing it.";
  if (error.isAxiosError && !status) return "Cannot reach BrainyBot. Check your connection and try again.";
  if (typeof data?.error === "string") return data.error;
  return error.isAxiosError ? "Unable to generate a result. Please try again." : error.message;
}
