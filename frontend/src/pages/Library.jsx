import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Bookmark, Folder, LayoutGrid, List, Pencil, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useAppearance } from "../hooks/useAppearance";
import { useLibraryRead, useLibraryWrite } from "../hooks/useLibrary";
import { validateOutput } from "../api/aiApi";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { StudyResult } from "../components/workspace/StudyResult";
import { colors } from "../utils/subjectColors";
import { countLabel } from "../utils/countLabel";
import { LibraryEditor } from "../components/LibraryEditor";
import "./Library.css";

const tools = { summary: "Summary", notes: "Notes", quiz: "Quiz", flashcards: "Flashcards", ask: "Ask BrainyBot" };
const date = value => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" }) : "Date unavailable";

function Loading() {
  return <div role="status" className="space-y-3"><span className="sr-only">Loading library</span>
    {[1, 2, 3].map(n => <Card key={n} className="h-24 motion-safe:animate-pulse" />)}
  </div>;
}

function Failure({ request }) {
  return <Card role="alert" className="p-4 space-y-3"><p>{request.error}</p>
    <Button aria-label={request.retryLabel} onClick={request.retry}>Retry</Button></Card>;
}

function Material({ item, subject, subjectsReady, edit, write, reload }) {
  const { saving, save } = write;
  return <Card className="flex min-w-0 flex-col gap-3 p-4">
    <div className="flex items-center justify-between text-xs text-muted">
      <span className="text-accent font-semibold">{tools[item.type]}</span>
      <span className="ml-auto">{date(item.createdAt)}</span>
      <Button size="icon" variant="ghost" aria-label={item.bookmarked ? "Unbookmark" : "Bookmark"}
        aria-pressed={!!item.bookmarked} disabled={saving}
        onClick={() => save("patch", "/sessions/" + item._id, { bookmarked: !item.bookmarked }, reload)}>
        <Bookmark size={17} fill={item.bookmarked ? "currentColor" : "none"} />
      </Button>
    </div>
    <h2 className="font-bold text-lg"><Link className="line-clamp-3 md:line-clamp-2 wrap-anywhere hover:underline" title={item.displayTitle} to={"/library/" + item._id}>{item.displayTitle}</Link></h2>
    {item.preview && item.preview !== item.displayTitle && <p className="text-sm text-muted line-clamp-3">{item.preview}</p>}
    <p className="mt-auto text-xs text-muted">{subject}</p>
    <div className="flex flex-wrap gap-2 max-sm:gap-y-3">
      {["Rename", "Move", "Delete material"].map(action => <Button key={action} size="sm" variant="secondary"
        disabled={saving || (action === "Move" && !subjectsReady)} onClick={() => edit(action, item)}>{action}</Button>)}
    </div>
  </Card>;
}

function Collection() {
  const { dashboardView, setDashboardView } = useAppearance();
  const folders = useLibraryRead("/subjects", "subject folders");
  const subjects = folders.data ?? [];
  const write = useLibraryWrite();
  const [editor, setEditor] = useState(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ page: 1, sort: "newest" });
  const { page, type, subject, sort } = filters;
  const [query, setQuery] = useSearchParams();
  const bookmarked = query.get("bookmarked") === "true";
  function change(values) {
    setFilters(prev => ({ ...prev, page: 1, ...values }));
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters(prev => (prev.q || "") === search.trim() ? prev : { ...prev, q: search.trim(), page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  const params = new URLSearchParams({ view: "compact", limit: "12" });
  if (bookmarked) params.set("bookmarked", "true");
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  const waiting = search.trim() !== (filters.q || "");
  const request = useLibraryRead(waiting ? null : "/sessions?" + params, "saved materials");
  const { sessions, pagination } = request.data ?? {};
  const active = subjects.find(s => s._id === subject);
  function edit(action, item = {}) {
    write.clearError();
    setEditor({ action, item });
  }
  function refresh(folder, deleting) {
    if (folder) {
      folders.retry();
      if (deleting) change({ subject: "" });
    } else if ((deleting || (editor?.action === "Move" && subject)) && page > 1 && sessions?.length === 1) {
      change({ page: page - 1 });
    }
    request.retry();
  }
  const filtered = type || subject || bookmarked || search.trim();
  return <>
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-3xl font-bold">Study Library</h1>
        <p className="mt-2 text-muted">Organize your materials and pick up where you left off.</p></div>
      <Button disabled={write.saving} onClick={() => edit("New subject")}><Plus size={16} />New subject</Button>
    </header>
    {folders.error ? <Failure request={folders} /> : <section aria-label="Subject folders" className="space-y-3">
      <div className="flex flex-wrap gap-2 max-h-52 overflow-auto p-1">
        {[{ _id: "", name: "All subjects" }, { _id: "unassigned", name: "Unassigned" }, ...subjects].map(s =>
          <Button key={s._id} variant={(subject || "") === s._id ? "primary" : "secondary"}
            aria-pressed={(subject || "") === s._id} className="max-w-full" onClick={() => change({ subject: s._id })}>
            <Folder size={16} className="shrink-0" fill={colors[s.color] || "none"} /><span className="truncate">{s.name}</span>
          </Button>)}
      </div>
      {active && <div className="flex gap-2 flex-wrap items-center">
        <p className="text-sm grow">{active.name}{active.description && " · " + active.description}</p>
        <Button size="sm" variant="secondary" disabled={write.saving} onClick={() => edit("Edit subject", active)}><Pencil size={14} />Edit subject</Button>
        <Button size="sm" variant="secondary" disabled={write.saving} onClick={() => edit("Delete subject", active)}><Trash2 size={14} />Delete subject</Button>
      </div>}
    </section>}
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Material filter" className="grid grid-cols-2 gap-2 w-full sm:w-auto">
          {["All materials", "Bookmarked"].map((name, i) => <Button size="sm" key={name}
            variant={!!bookmarked === !!i ? "primary" : "secondary"} aria-pressed={!!bookmarked === !!i}
            onClick={() => { change({}); setQuery(i ? { bookmarked: "true" } : {}, { replace: true }); }}>{name}</Button>)}
        </div>
        <div role="group" aria-label="Library view" className="grid grid-cols-2 gap-2 w-full sm:w-auto">
          {[["grid", LayoutGrid], ["list", List]].map(([view, Icon]) =>
            <Button key={view} size="sm" variant={dashboardView === view ? "secondary" : "ghost"}
              aria-label={view + " view"} aria-pressed={dashboardView === view} onClick={() => setDashboardView(view)}>
              <Icon size={17} /><span className="capitalize sm:hidden">{view}</span>
            </Button>)}
        </div>
      </div>
      <div className="grid gap-2 sm:gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <input aria-label="Search library" type="search" placeholder="Search materials…" maxLength={100} value={search} onChange={e => setSearch(e.target.value)} />
        <select aria-label="Tool" value={type || ""} onChange={e => change({ type: e.target.value })}>
          <option value="">All tools</option>
          {Object.entries(tools).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select aria-label="Sort" value={sort} onChange={e => change({ sort: e.target.value })}>
          <option value="newest">Newest</option><option value="oldest">Oldest</option>
          <option value="title_asc">Title A–Z</option><option value="title_desc">Title Z–A</option>
        </select>
      </div>
    </Card>
    {!editor && write.error && <p role="alert">{write.error}</p>}
    {request.error ? <Failure request={request} /> : !sessions ? <Loading /> : <>
      <p role="status" className="text-sm text-muted">{countLabel(pagination.total, "material")}</p>
      {!sessions.length ? <Card className="p-8 text-center space-y-4">
        <h2 className="font-bold">{filtered ? "No matching materials" : "No saved materials yet"}</h2>
        {filtered ? <Button onClick={() => { setSearch(""); setQuery({}, { replace: true }); setFilters({ page: 1, sort: "newest" }); }}>Clear filters</Button>
          : <Link className="underline" to="/workspace">Open workspace</Link>}
      </Card> : <div className={"grid gap-4 " + (dashboardView === "grid" ? "md:grid-cols-2 xl:grid-cols-3" : "")}>
        {sessions.map(item => <Material key={item._id} item={item} subjectsReady={!!folders.data} edit={edit} write={write}
          subject={item.subject ? subjects.find(s => s._id === item.subject)?.name || "Assigned subject" : "Unassigned"}
          reload={() => refresh(false, bookmarked)} />)}
      </div>}
      {(pagination.totalPages > 1 || page > 1) && <nav aria-label="Library pages" className="flex flex-wrap gap-3 justify-center items-center">
        <Button variant="secondary" disabled={page === 1} onClick={() => change({ page: page - 1 })}>Previous</Button>
        <span>{page} / {pagination.totalPages}</span>
        <Button variant="secondary" disabled={!pagination.hasMore} onClick={() => change({ page: page + 1 })}>Next</Button>
      </nav>}
    </>}
    {editor && <LibraryEditor {...editor} subjects={subjects} write={write} close={() => setEditor(null)} refresh={refresh} />}
  </>;
}

function Viewer({ id }) {
  const request = useLibraryRead("/sessions/" + encodeURIComponent(id), "this saved material");
  const item = request.data?.session;
  const folder = useLibraryRead(item?.subject ? "/subjects/" + encodeURIComponent(item.subject) : null, "the assigned subject");
  if (request.error) return <Failure request={request} />;
  if (!item) return <Loading />;
  const { type, output, meta, inputText, createdAt } = item;
  const files = Array.isArray(meta?.attachments) ? meta.attachments.filter(f => typeof f?.name === "string") : [];
  const text = typeof inputText === "string" ? inputText.trim() : "";
  const fallback = text && !/^\[(Attached|File):/i.test(text) ? text : files[0]?.name || type + " " + (createdAt || "").slice(0, 10);
  const title = item.title || item.displayTitle || [...fallback].slice(0, 150).join("");
  const mode = type === "summary" ? "summarize" : type;
  const valid = Object.hasOwn(tools, type) && validateOutput(mode, output, output?.length, true);
  return <>
    <header className="space-y-2 print:hidden">
      <p className="text-accent">{tools[type]} &middot; {date(createdAt)} &middot; {item.bookmarked ? "Bookmarked" : "Not bookmarked"}</p>
      <h1 className="text-2xl font-bold">{title}</h1>
      {folder.error ? <Failure request={folder} /> :
        <p className="text-muted">{item.subject ? folder.data?.subject.name ?? "Loading subject…" : "Unassigned"}</p>}
      {files.length > 0 && <details><summary>Original attachments &middot; metadata only</summary>
        {files.map((file, i) => <p key={i} className="text-sm">{file.name}
          {typeof file.mimeType === "string" && " · " + file.mimeType}
          {Number.isFinite(file.size) && " · " + countLabel(file.size, "byte")}</p>)}</details>}
    </header>
    {type === "ask" && <Card className="p-5 space-y-2">
      <h2 className="font-bold">Saved question &middot; single exchange</h2>
      <p className="whitespace-pre-wrap">{text || "No question text was saved."}</p>
    </Card>}
    {valid ? <StudyResult advanced saved={type !== "ask"} mode={mode} result={output} sessionId={id}
      title={type === "ask" ? "Saved answer" : title}
      notice={item.source === "ai" ? undefined : "Saved practice assessment. This quiz has not been formally validated."}
      difficulty={["easy", "medium", "hard"].includes(meta?.options?.difficulty) ? meta.options.difficulty : "Difficulty unspecified"} />
      : <Card role="alert" className="p-6">This saved material is incomplete or uses an unsupported format.</Card>}
  </>;
}

export default function Library() {
  const { user } = useAuth();
  const { sessionId } = useParams();
  const key = (user?.id || user?._id) + ":" + (sessionId || "");
  return <div className="bb-library min-w-0 space-y-5 wrap-anywhere" key={key}>
    {sessionId ? <>
      <Link className="inline-flex items-center gap-2 text-accent print:hidden" to="/library"><ArrowLeft size={16} />Study Library</Link>
      <Viewer id={sessionId} />
    </> : <Collection />}
  </div>;
}
