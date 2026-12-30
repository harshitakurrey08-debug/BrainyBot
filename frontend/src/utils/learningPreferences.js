export const instructionsByStyle = {
  simple: "Explain in simple language and define unfamiliar terms.",
  detailed: "Explain in detail with clear reasoning and examples.",
  exam_oriented: "Emphasize exam preparation, key definitions and important points.",
};

export function toolDefaults(preferences) {
  return {
    summarize: { length: preferences?.summaryLength ?? "medium" },
    notes: { style: preferences?.notesStyle ?? "detailed" },
    flashcards: { count: preferences?.flashcardCount ?? 5, difficulty: preferences?.flashcardDifficulty ?? "medium" },
    quiz: { count: preferences?.quizCount ?? 5, difficulty: preferences?.quizDifficulty ?? "medium" },
  };
}
