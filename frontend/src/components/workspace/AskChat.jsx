import { useEffect, useMemo, useRef, useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { copyText, downloadText } from "../../utils/textActions";
import { chatHistory, chatMessage, conversationText } from "../../utils/chatHistory";
import { combinedLength, TEXT_LIMIT } from "../../utils/studyFiles";
import { BrandLogo } from "../brand/BrandLogo";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Textarea } from "../ui/Input";
import { Attachments } from "./Attachments";
import { ChatLog } from "./ChatLog";
import { GenerateAction } from "./GenerateAction";
import { StudyField } from "./StudyFields";

const prompts = [
  "Explain in simple language", "Give real-life examples", "Prepare exam-oriented notes",
  "Explain step by step", "Solve this numerical problem", "Compare these concepts",
  "Create a glossary", "Prepare a formula sheet",
];
const followUps = ["Explain more simply", "Give another example", "Explain the previous step", "Summarize the key points"];

export function AskChat({ send, cancel, defaultPrompt = "", loadingDefaults }) {
  const [turns, setTurns] = useState([]);
  const [pending, setPending] = useState(null);
  const [editing, setEditing] = useState(false);
  const [failed, setFailed] = useState(null);
  const [notice, setNotice] = useState("");
  const [question, setQuestion] = useState("");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [material, setMaterial] = useState("");
  const [draftPrompt, setInstructions] = useState(null);
  const instructions = draftPrompt ?? defaultPrompt;
  const [attachments, setAttachments] = useState([]);
  const [checking, setChecking] = useState(false);
  const [reset, setReset] = useState(0);
  const latest = useRef(null);
  const composer = useRef(null);
  const context = useMemo(() => chatHistory(editing ? turns.slice(0, -1) : turns), [turns, editing]);
  const text = [question.trim(), material.trim()].filter(Boolean).join("\n\n");
  const length = combinedLength(text, attachments);
  const tooLong = length > TEXT_LIMIT;
  const disabled = loadingDefaults || checking || tooLong || (!text && !attachments.length && !draftPrompt?.trim());

  const hasConversation = !!(turns.length || pending || question || material || draftPrompt || attachments.length);
  useEffect(() => {
    if (!hasConversation) return;
    function warnOnLeave(event) {
      const target = event.target.closest('a[href], [aria-label="Study mode"] button');
      if (!target || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
          target.target === "_blank" || target.getAttribute("aria-pressed") === "true") return;
      if (target.pathname === "/ask" || (target.pathname === "/workspace" &&
          (new URLSearchParams(target.search).get("mode") || "ask") === "ask")) return;
      if (!window.confirm("Leave Ask? Your full conversation and draft will be cleared here.")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    document.addEventListener("click", warnOnLeave, true);
    return () => document.removeEventListener("click", warnOnLeave, true);
  }, [hasConversation]);

  function clearDraft() {
    setFailed(null);
    setEditing(false);
    setQuestion("");
    setMaterial("");
    setInstructions(null);
    setAttachments([]);
  }

  function newConversation() {
    if (hasConversation &&
        !window.confirm("Start a new conversation? This clears the chat and draft here. Saved server sessions are unchanged.")) return;
    cancel();
    latest.current = null;
    setTurns([]);
    setPending(null);
    setNotice("");
    clearDraft();
    setReset(value => value + 1);
    composer.current.focus();
  }

  function editLatest() {
    if ((question || material || draftPrompt || attachments.length) &&
        !window.confirm("Replace your current draft with the last question?")) return;
    const saved = latest.current;
    setEditing(true);
    setQuestion(saved.question);
    setMaterial(saved.material);
    setInstructions(saved.input.customPrompt);
    setAttachments(saved.items);
    setNotice("");
    setFailed(null);
    composer.current.focus();
  }

  function ask(snapshot, action) {
    const { input } = snapshot;
    const replace = action !== "send";
    const attachments = input.files.map(({ name, type, size }) => ({ name, mimeType: type, size }));
    const user = action === "regenerate" ? turns.at(-1).user :
      chatMessage("user", input.text, "pending", { customPrompt: input.customPrompt, attachments });
    send(input, {
      start: () => {
        setNotice("");
        setFailed(null);
        setPending({ turn: { user }, replace });
      },
      success: output => {
        // Superseded answers retain session references only. No branching or extra saves.
        const previous = replace ? turns.at(-1) : null;
        const sessions = previous ? [...previous.sessions, {
          sessionId: previous.model.sessionId, attachments: previous.model.attachments,
        }] : [];
        const model = chatMessage("model", output.result, "success", {
          sessionId: output.sessionId, attachments: output.attachments ?? attachments,
        });
        const turn = { user: { ...user, status: "success" }, model, sessions };
        latest.current = snapshot;
        setTurns(previous => [...(replace ? previous.slice(0, -1) : previous), turn]);
        setPending(null);
        if (action !== "regenerate") clearDraft();
      },
      failure: error => {
        setPending(null);
        setFailed({ snapshot, action });
        setNotice(error);
      },
    });
  }

  function submit(event) {
    event.preventDefault();
    if (pending || disabled) return;
    const input = {
      text, customPrompt: instructions.trim(), files: attachments.map(item => item.file),
      history: editing ? latest.current.input.history : context.history,
    };
    ask({ input, question, material, items: attachments }, editing ? "edit" : "send");
  }

  function insert(prompt) {
    setShortcutsOpen(false);
    setFailed(null);
    setNotice("");
    setQuestion(current => current.trim() ? current + "\n" + prompt : prompt);
    composer.current.focus();
  }

  return (
    <Card className="max-w-4xl mx-auto [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 p-3 sm:p-5 space-y-3 sm:space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BrandLogo />
        <Button size="sm" variant="outline" disabled={checking} onClick={newConversation}>
          <MessageSquarePlus size={15} />New conversation
        </Button>
      </div>
      {turns.length > 0 && <div role="group" aria-label="Conversation actions" className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => copyText(conversationText(turns))}>Copy conversation</Button>
        <Button variant="secondary" size="sm" onClick={() => downloadText("Conversation", "txt", conversationText(turns))}>Download TXT</Button>
        <Button variant="secondary" size="sm" onClick={() => downloadText("Conversation", "md", conversationText(turns, true))}>Download Markdown</Button>
        <Button variant="secondary" size="sm" onClick={() => window.print()}>Print / Save as PDF</Button>
      </div>}
      <ChatLog turns={turns} pending={pending} />
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="hidden sm:block text-sm font-semibold">{turns.length ? "Follow-up shortcuts" : "Prompt shortcuts"}</h2>
          <Button size="sm" variant="outline" className="sm:hidden" aria-expanded={shortcutsOpen}
            aria-controls="chat-shortcuts" onClick={() => setShortcutsOpen(open => !open)}>
            {turns.length ? "Follow-up shortcuts" : "Prompt shortcuts"}
            <span aria-hidden="true">{shortcutsOpen ? "−" : "+"}</span>
          </Button>
          {!!turns.length && !editing && <>
            <Button size="sm" variant="secondary" disabled={!!pending || checking} onClick={editLatest}>Edit last question</Button>
            <Button size="sm" variant="secondary" disabled={!!pending || checking}
              onClick={() => ask(latest.current, "regenerate")}>Regenerate last answer</Button>
          </>}
        </div>
        <div id="chat-shortcuts" className={`gap-2 flex-wrap sm:flex ${shortcutsOpen ? "flex" : "hidden"}`}>
          {(turns.length ? followUps : prompts).map(prompt => (
            <Button key={prompt} variant="outline" size="sm" className="max-w-full !whitespace-normal !h-auto py-2"
              disabled={!!pending} onClick={() => insert(prompt)}>{prompt}</Button>
          ))}
        </div>
      </div>
      <p id="chat-storage" className="text-xs text-muted leading-5 border-t pt-2">
        Each answer is saved as an individual session. This full chat lasts only while Ask is open.
      </p>
      <form className="space-y-3" onSubmit={submit} onChange={() => { setFailed(null); setNotice(""); }}>
        {editing && <div className="flex flex-wrap gap-2 items-center text-sm">
          <p>Resending replaces the last exchange after a successful answer.</p>
          <Button size="sm" variant="outline" disabled={!!pending || checking}
            onClick={() => { clearDraft(); setNotice(""); }}>Cancel edit</Button>
        </div>}
        <fieldset disabled={!!pending} className="grid gap-3 min-w-0">
          <label htmlFor="question" className="text-sm font-semibold">Your question</label>
          <Textarea id="question" rows={3} ref={composer} value={question} aria-describedby="chat-storage chat-hint"
            placeholder="Ask BrainyBot..." onChange={e => setQuestion(e.target.value)}
            onKeyDown={event => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (!event.repeat) event.currentTarget.form.requestSubmit();
            }} />
          <p id="chat-hint" className="text-xs text-muted">Enter to send &middot; Shift+Enter for a new line &middot; {length.toLocaleString()} / 25,000 including TXT files</p>
          <div className="text-xs text-muted leading-5" role="status">
            <p>Recent context: {context.history.length / 2} of up to 3 completed exchanges. Only text carries over.
              {context.omitted && " Older or repeated exchanges are omitted."}
              {context.shortened && " Long messages are shortened for the AI."}</p>
            <p>Reattach files for detailed follow-ups. Regenerate resends the original question and its files.</p>
          </div>
          {instructions && <p className="text-xs text-muted wrap-anywhere">Instruction for this message &middot; {instructions}</p>}
          <details key={reset} className="min-w-0">
            <summary className="text-sm cursor-pointer font-medium">Study material and custom instructions (optional)</summary>
            <div className="grid gap-3 pt-3">
              <StudyField id="material" label="Study material" rows={3} value={material} onChange={setMaterial} />
              <StudyField id="instructions" label="Custom instructions" maxLength={1000}
                value={instructions} onChange={setInstructions} />
            </div>
          </details>
          <Attachments key={"files-" + reset} items={attachments} onChange={items => { setFailed(null); setNotice(""); setAttachments(items); }} disabled={!!pending}
            checking={checking} setChecking={setChecking} />
        </fieldset>
        {tooLong && <p role="alert">Shorten your text or remove a TXT file to stay within 25,000 characters.</p>}
        {notice && <p role="alert" className="text-sm wrap-anywhere">{notice}</p>}
        {failed && <Button variant="secondary" disabled={checking}
          onClick={() => ask(failed.snapshot, failed.action)}>Retry failed request</Button>}
        <GenerateAction pending={!!pending} disabled={disabled} label={editing ? "Resend" : "Send"} cancelLabel="Stop generation"
          onCancel={() => {
            cancel();
            setPending(null);
            setNotice("Stopped here. The server may still finish processing this request.");
          }} />
      </form>
    </Card>
  );
}
