import { FormField, Textarea } from "../ui/Input";

export function StudyField({ id, label, value, onChange, placeholder, rows = 2, maxLength }) {
  return (
    <FormField htmlFor={id} label={label}>
      <Textarea id={id} value={value} placeholder={placeholder} rows={rows}
        maxLength={maxLength} onChange={e => onChange(e.target.value)} />
    </FormField>
  );
}

export function ModeSettings({ mode, settings, onChange }) {
  function choice(label, key, values) {
    return (
      <label className="grid flex-1 gap-2 font-medium text-sm">{label}
        <select className="bg-(--bb-surface-subtle) border rounded-(--bb-radius-sm) h-10 px-3"
          name={key} value={settings[key]} onChange={e => onChange({ ...settings,
            [key]: key === "count" ? Number(e.target.value) : e.target.value })}>
          {values.map(value => <option key={value} value={value}>
            {value === "exam_prep" ? "Exam preparation" : String(value).replace(/^./, c => c.toUpperCase())}
          </option>)}
        </select>
      </label>
    );
  }
  if (mode === "ask") return null;
  if (mode === "summarize") return choice("Summary length", "length", ["short", "medium", "detailed"]);
  if (mode === "notes") return choice("Notes style", "style", ["concise", "detailed", "exam_prep"]);
  return (
    <div className="flex gap-4 flex-wrap">
      {choice("Count", "count", Array.from({ length: 13 }, (_, i) => i + 3))}
      {choice("Difficulty", "difficulty", ["easy", "medium", "hard"])}
    </div>
  );
}

const presets = [
  "Explain in simple language",
  "Prepare 10-mark, 4-mark and 2-mark exam notes",
  "Extract important definitions",
  "Create a glossary of key terms",
  "Prepare a formula sheet",
  "Include examples and comparisons",
  "Create quick revision notes",
  "Explain topics step by step",
];

export function NotePresets({ onSelect }) {
  return (
    <label className="grid min-w-0 gap-2 text-sm font-medium">
      Instruction preset (replaces custom instructions)
      <select className="min-w-0 w-full bg-(--bb-surface-subtle) border rounded-(--bb-radius-sm) h-10 px-3"
        value="" onChange={event => onSelect(event.target.value)}>
        <option value="" disabled>Choose a preset (optional)</option>
        {presets.map(prompt => <option key={prompt}>{prompt}</option>)}
      </select>
    </label>
  );
}
