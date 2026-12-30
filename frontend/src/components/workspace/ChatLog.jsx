import { memo, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Paperclip } from "lucide-react";
import { BrandLogo } from "../brand/BrandLogo";
import { Button } from "../ui/Button";
import { copyText } from "../../utils/textActions";
import { RichContent } from "../ui/RichContent";

const Exchange = memo(function Exchange({ turn }) {
  const { user, model } = turn;
  return (
    <div className="space-y-4 wrap-anywhere" data-session-id={model?.sessionId} data-message-id={user.id}>
      <div className="ml-auto w-fit max-w-[92%] rounded-(--bb-radius) bg-(--bb-accent-soft) p-4">
        <h3 className="text-sm font-semibold mb-1">You</h3>
        <p className="whitespace-pre-wrap">{user.text}</p>
        {user.customPrompt && <p className="text-sm whitespace-pre-wrap mt-2">Instructions: {user.customPrompt}</p>}
        {user.attachments.map(({ name }, i) => <p className="flex items-center gap-2 mt-2 text-sm" key={i}>
          <Paperclip size={14} className="shrink-0" />{name}
        </p>)}
      </div>
      {model && <div data-message-id={model.id} className="rounded-(--bb-radius) bg-(--bb-surface-subtle) p-4 sm:p-5 space-y-3 sm:mr-8">
        <BrandLogo size="sm" />
        <RichContent text={model.text} />
        <Button size="sm" variant="secondary" className="print:hidden" onClick={() => copyText(model.text)}>Copy response</Button>
      </div>}
    </div>
  );
});

export function ChatLog({ turns, pending }) {
  const log = useRef(null);
  const content = useRef(null);
  const following = useRef(true);
  const [away, setAway] = useState(false);

  function bottom() {
    const box = log.current;
    box.scrollTop = box.scrollHeight;
    following.current = true;
    setAway(false);
  }

  useLayoutEffect(() => {
    if (following.current || (!turns.length && !pending)) bottom();
    const observer = new ResizeObserver(() => {
      if (following.current) bottom();
    });
    observer.observe(content.current);
    return () => observer.disconnect();
  }, [turns, pending]);

  return (
    <div className="relative">
      <div ref={log} data-print-result={turns.length ? "" : undefined} role="log" aria-label="Conversation" tabIndex={0}
        className="max-h-[52dvh] overflow-y-auto print:max-h-none print:overflow-visible rounded-(--bb-radius-sm) p-1"
        onScroll={event => {
          const box = event.currentTarget;
          following.current = box.scrollHeight - box.clientHeight - box.scrollTop < 48;
          setAway(!following.current);
        }}>
        <div ref={content} className="space-y-6">
          {!turns.length && !pending && <div className="text-center sm:py-5 space-y-2 [[data-text-size=large]_&]:sr-only">
            <h2 className="text-base sm:text-xl font-bold">What would you like to understand?</h2>
            <p className="max-sm:sr-only text-sm text-muted">Ask about a concept, paste code or attach a diagram, handwritten problem or study notes.</p>
          </div>}
          {turns.map(turn => <Exchange key={turn.user.id} turn={turn} />)}
          {pending && !pending.replace && <div className="print:hidden"><Exchange turn={pending.turn} /></div>}
          {pending && <p role="status" className="print:hidden text-sm text-muted">Waiting for BrainyBot to respond&hellip;</p>}
        </div>
      </div>
      {away && <div className="absolute bottom-2 inset-x-0 flex justify-center pointer-events-none">
        <Button size="sm" className="pointer-events-auto" onClick={bottom}><ArrowDown size={15} />Scroll to bottom</Button>
      </div>}
    </div>
  );
}
