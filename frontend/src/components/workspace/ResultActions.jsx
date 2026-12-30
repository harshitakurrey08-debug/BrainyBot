import { deckText, deckCsv } from "../../utils/flashcards";
import { copyText, downloadText } from "../../utils/textActions";
import { Button } from "../ui/Button";

export function ResultActions({ quiz, deck, title, result, pending, onClear, onRegenerate }) {
  const text = deck && result ? deckText(result) : result;

  function download(extension) {
    downloadText(title, extension, extension === "csv" ? deckCsv(result) : text);
  }

  const exports = [
    [quiz ? "Copy report" : deck ? "Copy deck" : "Copy", () => copyText(text)], ["Download TXT", () => download("txt")],
    ...(deck ? [["Download CSV", () => download("csv")]] : [
      ...(quiz ? [] : [["Download Markdown", () => download("md")]]), ["Print / Save as PDF", () => window.print()],
    ]),
  ];
  const actions = [
    ...(quiz && !result ? [] : exports),
    [quiz ? "Regenerate quiz" : "Regenerate", onRegenerate], [quiz ? "Clear quiz" : "Clear result", onClear],
  ].filter(([, action]) => action);
  if (!actions.length) return null;
  return (
    <div className="space-y-2 print:hidden">
      <div role="group" aria-label="Result actions"
        className={quiz && result ? "grid grid-cols-2 sm:flex sm:flex-wrap gap-2" : "flex flex-wrap gap-2"}>
        {actions.map(([label, action]) => (
          <Button key={label} size="sm" variant="secondary" disabled={pending || (!quiz && !result)}
            className={quiz && result ? "max-sm:min-h-9 max-sm:h-auto max-sm:whitespace-normal max-sm:px-2 max-sm:py-2 max-sm:nth-3:col-span-2" : ""}
            data-replace-study={action === onClear || action === onRegenerate ? "" : undefined} onClick={action}>{label}</Button>
        ))}
      </div>
      {onRegenerate && (quiz || result) && <p className="text-xs text-muted">Regenerate uses the original material, files and settings. Use Generate for edits.</p>}
    </div>
  );
}
