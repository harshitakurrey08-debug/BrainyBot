const { fields, identifier, invalid, LibraryError } = require("./library");

const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
function validId(id) {
    if (typeof id !== "string" || id.length > 43) return false;
    if (uuid.test(id)) return true;
    const parts = id.split("-");
    return parts.length === 4 && parts.every(part =>
        /^(0|[1-9]\d{0,9})$/.test(part) && Number(part) <= 0xffffffff);
}

function submission(body) {
    fields(body, ["attemptId", "mode", "attemptKind", "parentAttempt", "durationMs", "expired", "answers"]);
    const { attemptId, mode, attemptKind, durationMs, expired, answers } = body;
    if (!validId(attemptId)) invalid("Invalid attempt identifier.");
    if (!["practice", "exam"].includes(mode) || !["full", "targeted"].includes(attemptKind)) {
        invalid("Invalid attempt mode or kind.");
    }
    if (!Number.isSafeInteger(durationMs) || durationMs < 0 || durationMs > 86400000 || typeof expired !== "boolean") {
        invalid("Invalid timing information.");
    }
    if (attemptKind === "full" && Object.hasOwn(body, "parentAttempt")) invalid("Full attempts have no parent.");
    const parentAttempt = attemptKind === "targeted" ? identifier(body.parentAttempt, "attempt") : null;
    if (!Array.isArray(answers) || !answers.length || answers.length > 15) invalid("Expected 1-15 answers.");
    const seen = new Set();
    for (const answer of answers) {
        fields(answer, ["questionId", "selectedOption", "flagged"]);
        const { questionId, selectedOption, flagged } = answer;
        if (!Number.isInteger(questionId) || questionId < 0 || questionId >= 15 || seen.has(questionId)) {
            invalid("Invalid or repeated question identifier.");
        }
        if (selectedOption !== null && (!Number.isInteger(selectedOption) || selectedOption < 0 || selectedOption > 3)) {
            invalid("Choose a valid option or null.");
        }
        if (typeof flagged !== "boolean") invalid("Invalid review flag.");
        seen.add(questionId);
    }
    return {
        attemptId: attemptId.toLowerCase(), mode, attemptKind, parentAttempt, durationMs, expired,
        answers: [...answers].sort((a, b) => a.questionId - b.questionId),
    };
}

function replay(existing, key, input) {
    const matches = String(existing.session) === String(key.session) &&
        String(existing.parentAttempt) === String(input.parentAttempt) &&
        ["mode", "attemptKind", "durationMs", "expired"].every(k => existing[k] === input[k]) &&
        existing.outcomes.length === input.answers.length &&
        existing.outcomes.every((row, i) => ["questionId", "selectedOption", "flagged"]
            .every(k => row[k] === input.answers[i][k]));
    if (!matches) throw new LibraryError(409, "ATTEMPT_CONFLICT", "Attempt identifier already used with different data.");
    return { status: 200, attempt: existing };
}

function score(quiz, input, parent) {
    const { answers, ...metadata } = input;
    const eligible = parent ? parent.outcomes.filter(row => ["incorrect", "unanswered"].includes(row.status))
        .map(row => row.questionId) : quiz.output.map((_, i) => i);
    if (!eligible.length || answers.length !== eligible.length ||
        answers.some(({ questionId }) => !eligible.includes(questionId) || !quiz.output[questionId])) {
        invalid("Submit every eligible question exactly once.", "INVALID_QUESTION_SET");
    }
    const outcomes = answers.map(({ questionId, selectedOption, flagged }) => {
        const question = quiz.output[questionId];
        const correctOption = question.options.indexOf(question.answer);
        const status = selectedOption === null ? "unanswered" : selectedOption === correctOption ? "correct" : "incorrect";
        return { questionId, selectedOption, correctOption, status, flagged };
    });
    const total = outcomes.length;
    const correct = outcomes.filter(row => row.status === "correct").length;
    const incorrect = outcomes.filter(row => row.status === "incorrect").length;
    const answered = correct + incorrect;
    const level = quiz.meta?.options?.difficulty;
    return {
        ...metadata, outcomes, total, correct, incorrect, unanswered: total - answered,
        difficulty: ["easy", "medium", "hard"].includes(level) ? level : "unspecified",
        scorePercent: Math.round(100 * correct / total),
        accuracy: answered ? Math.round(100 * correct / answered) : 0,
        completedAt: new Date(),
    };
}

module.exports = { submission, replay, score };
