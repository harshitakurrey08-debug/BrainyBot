import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowUpRight, CircleHelp, CircleX, RefreshCw } from "lucide-react";
import { QuizStudio } from "../components/workspace/QuizStudio";
import { ActivityChart } from "../components/ActivityChart";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { RichContent } from "../components/ui/RichContent";
import { useLibraryRead } from "../hooks/useLibrary";
import { countLabel } from "../utils/countLabel";

const tools = { summary: "Summaries", notes: "AI Notes", quiz: "Quizzes", flashcards: "Flashcards", ask: "Ask BrainyBot" };
const box = "min-w-0 space-y-4 p-4 sm:p-6";
const percent = n => n + "%";

function Retry({ request }) {
  return <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
    {request.error}<Button variant="secondary" size="sm" aria-label={request.retryLabel} onClick={request.retry}>Retry</Button>
  </div>;
}

function Metrics({ rows }) {
  return <dl className="grid grid-cols-2 xl:grid-cols-4 gap-3">
    {rows.map(([name, value]) => <Card key={name} className="p-4 flex flex-col gap-2 justify-between">
      <dt className="text-sm text-muted">{name}</dt>
      <dd className={typeof value === "string" && !value.endsWith("%") ? "text-sm font-semibold" : "text-2xl font-bold tabular-nums"}>{value}</dd>
    </Card>)}
  </dl>;
}

function Bar({ label, value, width }) {
  return <div className="space-y-1.5">
    <div className="flex justify-between gap-2 text-sm"><span>{label}</span><strong>{value}</strong></div>
    <div aria-hidden="true" className="h-2 rounded-full bg-(--bb-surface-subtle) overflow-hidden">
      <div className="h-full rounded-full bg-accent" style={{ width: percent(width) }} />
    </div>
  </div>;
}

function LibrarySnapshot({ library }) {
  const cards = library.selfAssessedFlashcards;
  return <section className="space-y-4">
    <header>
      <h2 className="text-xl font-bold">Current library</h2>
      <p className="text-sm text-muted">Current totals for the selected subject view, independent of the date range.</p>
    </header>
    <Metrics rows={[
      ["Saved materials", library.totalSessions], ["AI-generated quizzes", library.generatedQuizzes],
      ["Known cards", cards.known], ["Review completion", cards.cards ? percent(cards.reviewedPercent) : "No cards yet"],
    ]} />
    <div className="grid items-start lg:grid-cols-2 gap-4">
      <Card className={box}>
        <h3 className="text-lg font-bold">Materials by tool</h3>
        {Object.entries(tools).map(([key, name]) => <Bar key={key} label={name} value={library.byType[key]}
          width={library.totalSessions ? library.byType[key] * 100 / library.totalSessions : 0} />)}
      </Card>
      <Card className={box}>
        <h3 className="text-lg font-bold">Flashcard mastery</h3>
        <p>{countLabel(cards.decks, "deck")} &middot; {countLabel(cards.cards, "card")}</p>
        {cards.cards ? <>
          <Bar label="Mastery" value={percent(cards.masteryPercent)} width={cards.masteryPercent} />
          <Bar label="Reviewed" value={percent(cards.reviewedPercent)} width={cards.reviewedPercent} />
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>{cards.known} known</span><span>{cards.learning} learning</span><span>{cards.unreviewed} unreviewed</span>
          </p>
        </> : <p className="text-muted">Save a flashcard deck to track your ratings.</p>}
        <p className="text-sm text-muted">Mastery is the share you currently mark as known. Review completion includes learning cards too. Both reflect self-assessment and are separate from quiz results.</p>
      </Card>
    </div>
  </section>;
}

function Subjects({ activity }) {
  return <Card className={box}>
    <h3 className="font-bold text-lg">Quiz performance by subject</h3>
    {!activity.subjects.length && <p className="text-sm text-muted">No quiz attempts in this period.</p>}
    <div className="max-h-80 space-y-4 overflow-auto">
      {activity.subjects.map(row => <div key={row.subject ?? "none"} className="space-y-1">
        <Bar label={row.name ?? (row.subject ? "Subject unavailable" : "Unassigned")}
          value={row.fullAttempts ? percent(row.averageScore) : "No full attempts"} width={row.fullAttempts ? row.averageScore : 0} />
        <p className="text-xs text-muted">{countLabel(row.fullAttempts, "full attempt")} &middot; {countLabel(row.targetedRetries, "retry", "retries")}
          {!!row.fullAttempts && <> &middot; {row.averageAccuracy}% accuracy</>}</p>
      </div>)}
    </div>
    {activity.subjectsTruncated && <p className="text-sm text-muted">Showing the first 50 subjects. Select a subject to narrow the results.</p>}
  </Card>;
}

function RevisionDetails({ row, subjects }) {
  const source = useLibraryRead("/sessions/" + encodeURIComponent(row.session), "the source quiz");
  const report = useLibraryRead(row._id ? "/quiz-attempts/" + encodeURIComponent(row._id) : null, "the quiz attempt");
  const quiz = source.data?.session;
  const attempt = report.data?.attempt;
  return <div className="space-y-2 text-sm">
    {source.error ? <Retry request={source} /> : quiz ? <p>
      {quiz.title || quiz.inputText?.slice(0, 100) || "Saved quiz"} &middot; {quiz.subject
        ? subjects.find(s => s._id === quiz.subject)?.name || "Subject unavailable" : "Unassigned"}
    </p> : <p role="status">Loading source...</p>}
    {report.error ? <Retry request={report} /> : attempt && <p>
      {attempt.completedAt.slice(0, 10)} UTC &middot; {attempt.mode} &middot; {attempt.attemptKind === "targeted" ? "Targeted retry" : "Full attempt"} &middot; Score {attempt.scorePercent}%
    </p>}
  </div>;
}

function Revision({ activity, subjects, subject }) {
  const [expanded, setExpanded] = useState(null);
  return <Card className={box}>
    <h3 className="text-lg font-bold">Questions to revisit</h3>
    {!activity.revision.length && <p className="text-muted">No incorrect or unanswered questions to revisit in this period.</p>}
    {activity.revision.map(row => {
      const key = row.session + "-" + row.questionId;
      const wrong = row.status === "incorrect";
      const recent = activity.recent.find(event => event._id === row._id && event.event === "attempt");
      return <article key={key} className="border-t pt-4 space-y-3">
        <div className="flex flex-wrap gap-2 text-sm items-center">
          <strong className="flex items-center gap-1">
            {wrong ? <CircleX className="text-(--bb-error)" size={16} /> : <CircleHelp className="text-(--bb-warning)" size={16} />}
            {wrong ? "Incorrect" : "Unanswered"}
          </strong>
          <span>Question {row.questionId + 1}</span>
          {subject && <span>{subject.name}</span>}
          {recent && <span className="text-muted">{recent.displayTitle} &middot; {recent.at.slice(0, 10)} UTC &middot; {recent.attemptKind === "targeted" ? "Targeted retry" : "Full attempt"}</span>}
        </div>
        <RichContent text={row.question} />
        <div className="flex items-center gap-4 flex-wrap">
          <Link className="font-semibold text-sm inline-flex items-center gap-1 underline" to={"/library/" + row.session}>
            Open saved quiz <ArrowUpRight size={16} />
          </Link>
          {row._id && <Link className="font-semibold text-sm inline-flex items-center gap-1 underline"
            to={"/analytics/attempts/" + encodeURIComponent(row._id)}>
            Open report <ArrowUpRight size={16} />
          </Link>}
          <Button size="sm" variant="secondary" aria-expanded={expanded === key}
            onClick={() => setExpanded(expanded === key ? null : key)}>Source and attempt</Button>
        </div>
        {expanded === key && <RevisionDetails row={row} subjects={subjects} />}
      </article>;
    })}
  </Card>;
}

function Period({ activity, subjects, subject }) {
  const hasScores = activity.fullAttempts > 0;
  return <section className="space-y-4">
    <header>
      <h2 className="font-bold text-xl">Last {activity.days} days</h2>
      <p className="text-sm text-muted">{activity.daily[0]?.date} to {activity.daily.at(-1)?.date} UTC. Averages include full attempts only. Accuracy counts answered questions.</p>
    </header>
    <Metrics rows={[
      ["Completed full attempts", activity.fullAttempts], ["Targeted retries", activity.targetedRetries],
      ["Average score", hasScores ? percent(activity.averageScore) : "No full attempts yet"],
      ["Average accuracy", hasScores ? percent(activity.averageAccuracy) : "No full attempts yet"],
    ]} />
    <div className="grid items-start lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4">
      <ActivityChart daily={activity.daily} />
      <Subjects activity={activity} />
    </div>
    <Revision activity={activity} subjects={subjects} subject={subject} />
  </section>;
}

export default function Analytics() {
  const [days, setDays] = useState(30);
  const [subject, setSubject] = useState("");
  const folders = useLibraryRead("/subjects", "the subject filter");
  const subjects = folders.data ?? [];
  const params = new URLSearchParams({ days });
  if (subject) params.set("subject", subject);
  const overview = useLibraryRead("/analytics/overview?" + params, "the analytics overview");
  const { library, activity } = overview.data ?? {};
  return <div className="space-y-6 wrap-anywhere">
    <header className="flex justify-between items-center gap-4 flex-wrap">
      <div>
        <h1 className="text-3xl font-bold">Learning Analytics</h1>
        <p className="mt-2 text-muted">Explore your study activity, compare quiz results and choose what to revisit.</p>
      </div>
      <Button variant="secondary" onClick={() => { folders.retry(); overview.retry(); }}>
        <RefreshCw size={16} />Refresh
      </Button>
    </header>
    <div className="flex flex-wrap gap-3 items-center justify-between">
      <div role="group" aria-label="Date range" className="flex flex-wrap gap-2">
        {[7, 30, 90].map(value => <Button key={value} size="sm" aria-pressed={days === value}
          variant={days === value ? "primary" : "secondary"} onClick={() => setDays(value)}>{value} days</Button>)}
      </div>
      <select aria-label="Subject" className="min-w-0 max-w-full w-full sm:w-64 p-2 bg-(--bb-surface) rounded-(--bb-radius-sm) border text-sm"
        value={subject} onChange={event => setSubject(event.target.value)}>
        <option value="">All subjects</option>
        {subject && !subjects.some(row => row._id === subject) && <option value={subject}>Selected subject</option>}
        {subjects.map(row => <option key={row._id} value={row._id}>{row.name}</option>)}
      </select>
    </div>
    {folders.error && <Retry request={folders} />}
    {overview.error ? <Retry request={overview} /> : !overview.data ?
      <div role="status" className="grid grid-cols-2 gap-4">
        <span className="sr-only">Loading analytics</span>
        {[1, 2, 3, 4].map(i => <Card key={i} className="motion-safe:animate-pulse h-28" />)}
      </div> : <>
        {!library.totalSessions && <Card className={box}>
          <h2 className="text-xl font-bold">{subject ? "No materials in this subject" : "No saved materials yet"}</h2>
          <Link className="underline" to={subject ? "/library" : "/workspace"}>{subject ? "Organize your library" : "Create study materials"}</Link>
        </Card>}
        <Period activity={activity} subjects={subjects} subject={subjects.find(row => row._id === subject)} />
        <LibrarySnapshot library={library} />
      </>}
  </div>;
}

export function AttemptPage() {
  const { attemptId } = useParams();
  const request = useLibraryRead("/quiz-attempts/" + encodeURIComponent(attemptId), "the saved quiz report");
  const { attempt, quiz } = request.data ?? {};
  return <div className="space-y-4 wrap-anywhere">
    <Link className="inline-block py-1 underline print:hidden" to="/analytics">Back to analytics</Link>
    {request.error ? <Retry request={request} /> : !attempt ?
      <p role="status">Loading saved report...</p> :
      <Card className={box}>
        <h1 className="text-2xl font-bold">{quiz.title || "Saved quiz"}</h1>
        <Link className="inline-block text-sm underline print:hidden" to={"/library/" + attempt.session}>Open saved quiz</Link>
        <QuizStudio key={attempt._id} previous={attempt} questions={quiz.output} sessionId={attempt.session}
          difficulty={attempt.difficulty} notice={quiz.source === "ai" ? undefined : "Saved practice assessment. This quiz has not been formally validated."} />
      </Card>}
  </div>;
}
