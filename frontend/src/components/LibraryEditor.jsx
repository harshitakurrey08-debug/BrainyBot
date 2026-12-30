import { useLayoutEffect, useRef } from "react";
import { Button } from "./ui/Button";

import { colors } from "../utils/subjectColors";

export function LibraryEditor({ action, item, subjects, close, write, refresh }) {
  const dialog = useRef(null);
  const subject = ["New subject", "Edit subject", "Delete subject"].includes(action);
  const deleting = action.startsWith("Delete");
  const creating = action === "New subject";
  const { saving, save, error } = write;
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);

  function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (data.subject === "") data.subject = null;
    const path = subject ? "/subjects" : "/sessions";
    save(deleting ? "delete" : creating ? "post" : "patch",
      creating ? path : path + "/" + item._id, deleting ? undefined : data, () => {
        close();
        refresh(subject, deleting);
      });
  }

  return (
    <dialog ref={dialog} aria-labelledby="editor-heading" onCancel={event => {
      event.preventDefault();
      if (!saving) close();
    }} className="m-auto w-[min(28rem,92vw)] rounded-(--bb-radius) bg-(--bb-surface) text-(--bb-text) p-5 backdrop:bg-(--bb-overlay)">
      <form onSubmit={submit} className="space-y-4 text-sm wrap-anywhere">
        <h2 id="editor-heading" className="text-xl font-bold">{action}</h2>
        {deleting ? <>
          <p>Delete <strong>{item.name || item.displayTitle}</strong>?</p>
          <p>{subject ? "Materials will become unassigned. Your materials and learning progress will be kept."
            : ["quiz", "flashcards"].includes(item.type)
              ? "This also permanently deletes associated saved learning progress, including attempts or card ratings."
              : "This permanently removes the material from your library."}</p>
        </> : subject ? <>
          <label>Name<input name="name" required pattern=".*\S.*" maxLength={80} defaultValue={item.name} /></label>
          <label>Description<textarea name="description" rows={3} maxLength={300} defaultValue={item.description} /></label>
          <label>Color<select aria-label="Color" name="color" className="capitalize" defaultValue={item.color}>
            {Object.keys(colors).map(color => <option key={color}>{color}</option>)}
          </select></label>
        </> : action === "Rename" ?
          <label>Title<input name="title" required pattern=".*\S.*" maxLength={150} defaultValue={item.displayTitle} /></label>
          : <label>Subject<select aria-label="Subject" name="subject" defaultValue={item.subject || ""}>
            <option value="">Unassigned</option>
            {subjects.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select></label>}
        {error && <p role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={saving} onClick={close}>Cancel</Button>
          <Button type="submit" variant={deleting ? "danger" : "primary"} loading={saving}>{deleting ? "Delete" : "Save"}</Button>
        </div>
      </form>
    </dialog>
  );
}
