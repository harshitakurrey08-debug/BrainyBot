import { useEffect, useRef, useState } from "react";
import { FileText, Paperclip, X } from "lucide-react";
import { Button } from "../ui/Button";
import { addFiles } from "../../utils/studyFiles";

function Preview({ file }) {
  const image = useRef(null);
  useEffect(() => {
    if (!image.current) return;
    const url = URL.createObjectURL(file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return file.type.startsWith("image/")
    ? <img ref={image} alt="" className="size-11 rounded-lg object-cover" />
    : <FileText className="shrink-0 text-accent" />;
}

export function Attachments({ items, onChange, disabled, checking, setChecking }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");

  async function select(files) {
    if (disabled || checking || !files.length) return;
    setError("");
    setChecking(true);
    try {
      onChange(await addFiles(items, files));
    } catch (err) {
      setError(err.message || "Unable to read this file.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <section aria-label="Attachments" className="space-y-2">
      <input hidden multiple type="file" ref={input} accept=".pdf,.txt,.jpg,.jpeg,.png,.webp"
        onChange={e => { select([...e.target.files]); e.target.value = ""; }} />
      <button type="button" disabled={disabled || checking} onClick={() => input.current.click()}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); select([...e.dataTransfer.files]); }}
        className="grid w-full gap-2 justify-items-center p-4 border border-dashed rounded-(--bb-radius-sm) hover:border-accent"
        style={{ background: drag ? "var(--bb-accent-soft)" : "var(--bb-surface-subtle)" }}>
        <span className="flex items-center gap-2 text-sm font-semibold"><Paperclip size={16} />
          {checking ? "Checking files…" : "Choose files or drop them here"}
        </span>
        <span className="text-xs text-muted">PDF, TXT, JPG, JPEG, PNG, WEBP · 3 files · 5 MB each · 10 MB total</span>
      </button>
      {error && <p role="alert" className="text-sm text-(--bb-error) wrap-anywhere">{error}</p>}
      {items.map(({ file }, index) => (
        <div className="flex gap-3 items-center border rounded-(--bb-radius-sm) p-2" key={index + file.name}>
          <Preview file={file} />
          <div className="flex-1 min-w-0">
            <p className="text-sm wrap-anywhere">{file.name}</p>
            <p className="text-xs text-muted">{file.name.split(".").pop().toUpperCase()} · {file.size < 1024 ? file.size + " B" : (file.size / 1024).toFixed(1) + " KB"}</p>
          </div>
          <Button disabled={checking || disabled} size="icon" variant="ghost" aria-label={"Remove " + file.name}
            onClick={() => { setError(""); onChange(items.filter((_, i) => i !== index)); }}>
            <X size={17} />
          </Button>
        </div>
      ))}
    </section>
  );
}
