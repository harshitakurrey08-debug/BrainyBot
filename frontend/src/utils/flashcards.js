export function deckText(cards) {
  return cards.map(({ question, answer }, index) =>
    (index + 1) + ". " + question + "\nAnswer: " + answer
  ).join("\n\n");
}

function csvField(value) {
  // Quote every field and force formula-like spreadsheet cells to text.
  const unsafe = /^[\t\r\n]|^[\s\p{Cc}\p{Cf}]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/u.test(value);
  return '"' + (unsafe ? "'" : "") + value.replaceAll('"', '""') + '"';
}

export function deckCsv(cards) {
  return ["Question,Answer", ...cards.map(({ question, answer }) =>
    csvField(question) + "," + csvField(answer)
  )].join("\r\n");
}

// Ratings are keyed by original position within a session, independent of display order.
export function deckProgress(total, ratings) {
  const values = Object.values(ratings);
  const known = values.filter(value => value === "known").length;
  const reviewed = values.length;
  return {
    known, learning: reviewed - known, unreviewed: total - reviewed,
    reviewedPercent: Math.round(100 * reviewed / total),
    masteryPercent: Math.round(100 * known / total),
  };
}

export function shuffled(ids) {
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
