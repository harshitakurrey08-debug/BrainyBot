import { Link } from "react-router-dom";
import { ArrowUpRight, Bookmark, ClipboardCheck, Layers, Library, RefreshCw, Target } from "lucide-react";
import { Card } from "./ui/Card";
import { Button } from "./ui/Button";
import { useLibraryRead } from "../hooks/useLibrary";

function Materials({ title, items, resume }) {
  return <Card className="min-w-0 p-5 space-y-3">
    <h3 className="text-lg font-bold">{title}</h3>
    {!items.length && <p className="text-muted text-sm">{resume
      ? "No unfinished decks with saved ratings." : "Your saved materials will appear here."}</p>}
    {items.map(item => <Link key={item._id} to={"/library/" + item._id}
      className="flex items-center gap-2 py-3 border-t hover:underline">
      <div className="flex-1 min-w-0">
        <p title={item.displayTitle} className="font-semibold wrap-anywhere line-clamp-3 md:line-clamp-2">{item.displayTitle}</p>
        {resume ? <>
          <p className="text-sm text-muted">{item.known} of {item.cards} known &middot; {item.learning} learning</p>
          <progress aria-label={"Known cards in " + item.displayTitle} max={item.cards} value={item.known}
            className="block mt-2 h-2 w-full appearance-none rounded-full overflow-hidden bg-(--bb-surface-subtle) [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-accent [&::-moz-progress-bar]:bg-accent" />
        </> : <p className="text-muted text-sm capitalize">{item.type} &middot; {new Date(item.createdAt).toLocaleDateString()}</p>}
      </div>
      <ArrowUpRight size={17} className="shrink-0 text-accent" />
    </Link>)}
  </Card>;
}

export function DashboardProgress({ grid }) {
  const { data, error, retry } = useLibraryRead("/analytics/dashboard", "your learning progress");
  return <section className="space-y-4">
    <header className="flex flex-wrap gap-3 items-center">
      <h2 className="text-xl font-bold mr-auto max-sm:w-full">Your learning</h2>
      <Link to="/library" className="text-sm underline">Study Library</Link>
      <Link to="/analytics" className="text-sm underline">Learning Analytics</Link>
      {!error && <Button variant="secondary" size="sm" onClick={retry}><RefreshCw size={14} />Refresh</Button>}
    </header>
    {error ? <Card className="p-4 space-y-3" role="alert">
      <p>{error}</p><Button onClick={retry}>Retry</Button>
    </Card> : !data ? <Card role="status" className="h-32 p-5 motion-safe:animate-pulse">Loading progress...</Card> : <>
      <dl className="grid grid-cols-2 sm:grid-cols-6 xl:grid-cols-5 gap-3">
        {[
          ["Saved materials", data.totalSessions, Library, "var(--bb-accent)"],
          ["Full attempts", data.fullAttempts, ClipboardCheck, "var(--bb-tool-quiz)"],
          ["Average quiz score", data.fullAttempts ? data.averageScore + "%" : "No attempts yet", Target, "var(--bb-success)"],
          ["Known flashcards", data.knownCards, Layers, "var(--bb-tool-notes)"],
          ["Bookmarks", data.bookmarked, Bookmark, "var(--bb-warning)"],
        ].map(([name, value, Icon, color]) => <Card key={name}
          className="min-w-0 flex flex-col gap-2 p-3 sm:p-4 max-sm:last:col-span-2 sm:max-xl:col-span-2 sm:max-xl:nth-last-[-n+2]:col-span-3">
          <dt className="flex flex-col items-start sm:flex-row gap-2 text-sm text-muted">
            <Icon size={18} color={color} className="shrink-0" aria-hidden="true" />
            {name === "Bookmarks"
              ? <Link to="/library?bookmarked=true" className="underline">{name}</Link> : name}
          </dt>
          <dd className={"mt-auto font-bold wrap-anywhere " + (value === "No attempts yet" ? "text-sm" : "text-2xl")}>{value}</dd>
        </Card>)}
      </dl>
      <div className={"grid items-start gap-4 " + (grid ? "lg:grid-cols-2" : "")}>
        <Materials title="Recent materials" items={data.recent} />
        <Materials title="Continue learning" items={data.continueLearning} resume />
      </div>
    </>}
  </section>;
}
