import { Link } from "react-router-dom";
import { ArrowUpRight, RefreshCw } from "lucide-react";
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
        <p className="font-semibold wrap-anywhere">{item.displayTitle}</p>
        {resume ? <>
          <p className="text-sm text-muted">{item.known} of {item.cards} known &middot; {item.learning} learning</p>
          <progress className="block mt-2 h-2 w-full accent-(--bb-accent)" aria-label="Known cards" max={item.cards} value={item.known} />
        </> : <p className="text-muted text-sm capitalize">{item.type} &middot; {new Date(item.createdAt).toLocaleDateString()}</p>}
      </div>
      <ArrowUpRight size={17} className="shrink-0 text-accent" />
    </Link>)}
  </Card>;
}

export function DashboardProgress({ grid }) {
  const { data, error, retry } = useLibraryRead("/analytics/dashboard");
  return <section className="space-y-4">
    <header className="flex flex-wrap gap-3 items-center">
      <h2 className="text-xl font-bold mr-auto">Your learning</h2>
      <Link to="/library" className="text-sm underline">Study Library</Link>
      <Link to="/analytics" className="text-sm underline">Learning Analytics</Link>
      <Button variant="secondary" size="sm" onClick={retry}><RefreshCw size={14} />Refresh</Button>
    </header>
    {error ? <Card className="p-4 space-y-3" role="alert">
      <p>{error}</p><Button onClick={retry}>Retry</Button>
    </Card> : !data ? <Card role="status" className="h-32 p-5 motion-safe:animate-pulse">Loading progress...</Card> : <>
      <dl className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
        {[
          ["Saved materials", data.totalSessions], ["Full attempts", data.fullAttempts],
          ["Average quiz score", data.fullAttempts ? data.averageScore + "%" : "No attempts yet"],
          ["Known flashcards", data.knownCards], ["Bookmarks", data.bookmarked],
        ].map(([name, value]) => <Card key={name} className="p-4 space-y-2">
          <dt className="text-sm text-muted">{name === "Bookmarks"
            ? <Link to="/library?bookmarked=true" className="underline">{name}</Link> : name}</dt>
          <dd className={"font-bold " + (value === "No attempts yet" ? "text-sm" : "text-2xl")}>{value}</dd>
        </Card>)}
      </dl>
      <div className={"grid gap-4 " + (grid ? "lg:grid-cols-2" : "")}>
        <Materials title="Recent materials" items={data.recent} />
        <Materials title="Continue learning" items={data.continueLearning} resume />
      </div>
    </>}
  </section>;
}
