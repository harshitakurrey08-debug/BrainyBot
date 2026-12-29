import { Sparkles } from "lucide-react";
import { Button } from "../ui/Button";

export function GenerateAction({ pending, disabled, label, cancelLabel = "Cancel", onCancel }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button className="flex-1" type="submit" disabled={disabled} loading={pending}>
        {!pending && <Sparkles size={16} />}{pending ? "Generating…" : label}
      </Button>
      {pending && <Button variant="outline" onClick={onCancel}>{cancelLabel}</Button>}
    </div>
  );
}
