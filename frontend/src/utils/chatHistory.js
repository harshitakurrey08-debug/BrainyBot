// The Ask endpoint accepts at most three complete exchanges (UTF-16 lengths).
function shorten(text, limit) {
  if (text.length <= limit) return text;
  // Avoid splitting a surrogate pair at the boundary.
  return text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + "\u2026";
}

export function chatHistory(turns) {
  const history = [];
  const seen = new Set();
  let remaining = 8000;
  let shortened = false;
  for (let i = turns.length - 1; i >= 0 && history.length < 6; i--) {
    const turn = turns[i];
    if (turn.model?.status !== "success") continue;
    const user = userText(turn.user).trim();
    const model = turn.model.text.trim();
    if (!user || !model) continue;
    // Keep the newest copy of an identical exchange, including after a manual resend.
    const pair = JSON.stringify([user, model]);
    if (seen.has(pair)) continue;
    seen.add(pair);
    // Never split a pair. Prefer full recent exchanges to fragments of older ones.
    const question = shorten(user, 2000);
    const answer = shorten(model, 2000);
    const size = question.length + answer.length;
    if (size > remaining) break;
    remaining -= size;
    shortened ||= user !== question || model !== answer;
    history.unshift({ role: "user", text: question }, { role: "model", text: answer });
  }
  return { history, shortened, omitted: turns.length > history.length / 2 };
}

export function chatMessage(role, text, status, metadata = {}) {
  return {
    id: crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-"),
    role, text, timestamp: new Date().toISOString(), status, ...metadata,
  };
}

function userText(user) {
  return [
    user.text,
    user.customPrompt && "Instructions: " + user.customPrompt,
    user.attachments.length && "Attached: " + user.attachments.map(file => file.name).join(", "),
  ].filter(Boolean).join("\n\n");
}

export function conversationText(turns, markdown = false) {
  const heading = markdown ? "## " : "";
  return turns.map(({ user, model }) => [
    heading + "You", userText(user), heading + "BrainyBot", model.text,
  ].join("\n\n")).join("\n\n");
}
