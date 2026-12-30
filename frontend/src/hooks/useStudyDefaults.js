import { useState } from "react";
import { useLibraryRead } from "./useLibrary";
import { instructionsByStyle, toolDefaults } from "../utils/learningPreferences";

export function useStudyDefaults(mode) {
  const request = useLibraryRead("/auth/preferences");
  const [overrides, setOverrides] = useState({});
  const [draft, setDraft] = useState(null);
  const preferences = request.data?.preferences;
  const instruction = instructionsByStyle[preferences?.learningStyle] ?? "";
  // Only untouched fields inherit late-arriving preferences. Clearing text is an edit.
  const options = { ...toolDefaults(preferences)[mode], ...overrides[mode] };
  function changeOptions(patch) {
    setOverrides(current => ({ ...current, [mode]: { ...current[mode], ...patch } }));
  }
  return {
    options, changeOptions, instruction, instructions: draft ?? instruction, setInstructions: setDraft,
    hasCustomText: !!draft?.trim(), loading: !request.data && !request.error,
    error: request.error, retry: request.retry,
  };
}
