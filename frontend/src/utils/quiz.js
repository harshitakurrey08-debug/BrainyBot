export function clockText(ms) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function finishAttempt(attempt, questions, now) {
  const { sessionId, attemptId, difficulty, mode, ids, answers, started, deadline } = attempt;
  const expired = !!deadline && now >= deadline;
  const end = expired ? deadline : now;
  const outcomes = ids.map(id => {
    const question = questions[id];
    const selected = answers[id] ?? null;
    const correctOption = question.options.indexOf(question.answer);
    const status = selected === null ? "unanswered" : selected === correctOption ? "correct" : "incorrect";
    return { id, selected, correctOption, status, topic: question.topic, flagged: !!attempt.flags[id] };
  });
  const total = ids.length;
  const correct = outcomes.filter(row => row.status === "correct").length;
  const incorrect = outcomes.filter(row => row.status === "incorrect").length;
  const answered = correct + incorrect;
  return {
    sessionId, attemptId, difficulty, mode, total, correct, incorrect, unanswered: total - answered,
    scorePercent: Math.round(100 * correct / total),
    accuracy: answered ? Math.round(100 * correct / answered) : 0,
    durationMs: Math.max(0, end - started), completedAt: new Date(end).toISOString(), expired, outcomes,
  };
}

export const assessmentNotice = "AI-generated practice assessment. This quiz has not been formally validated.";

export function reportText(result, questions, notice = assessmentNotice) {
  const { mode, difficulty, scorePercent, accuracy, correct, total, incorrect, unanswered, durationMs } = result;
  return [
    "BrainyBot Quiz Studio", result._id ? "Saved report" : "Local report · save unconfirmed",
    result.attemptKind === "targeted" ? "Targeted retry" : "Full attempt", notice, mode + " / " + difficulty,
    "Score: " + correct + "/" + total + " (" + scorePercent + "%)",
    "Correct: " + correct + " | Incorrect: " + incorrect + " | Unanswered: " + unanswered,
    "Accuracy among answered questions: " + accuracy + "%", "Time taken: " + clockText(durationMs),
    ...result.outcomes.map(({ id, selected, correctOption, status }) => {
      const q = questions[id];
      return ["", "Q" + (id + 1) + " (" + status + ") " + q.question,
        "Your answer: " + (q.options[selected] ?? "Unanswered"), "Correct answer: " + q.options[correctOption],
        "Explanation: " + (q.explanation || "Unavailable for this question.")].join("\n");
    }),
  ].join("\n");
}
