import { BrowserRouter, Routes, Route, Link, Navigate } from "react-router-dom";
import Login from "./pages/login";
import Register from "./pages/Register";
import Workspace from "./pages/Workspace";
import Analytics, { AttemptPage } from "./pages/Analytics";
import Library from "./pages/Library";
import Account from "./pages/Account";
import Dashboard from "./pages/Dashboard";
import Appearance from "./pages/Appearance";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { PublicRoute } from "./components/layout/PublicRoute";
import { AppShell } from "./components/layout/AppShell";
import { NAV_GROUPS } from "./config/navigation";
import { Card } from "./components/ui/Card";
import { BrandLogo } from "./components/brand/BrandLogo";

const pages = {
  "/analytics": <Analytics />,
  "/library": <Library />,
  "/workspace": <Workspace />,
  "/ask": <Workspace />,
  "/tools/notes": <Workspace />,
  "/tools/flashcards": <Workspace />,
  "/tools/quiz": <Workspace />,
  "/profile": <Account key="profile" profile />,
  "/settings": <Account key="settings" />,
  "/dashboard": <Dashboard />,
  "/tools/summarizer": <Workspace />,
  "/appearance": <Appearance />,
};

function Upcoming({ item }) {
  return (
    <Card className="my-12 p-8 text-center">
      <item.icon className="mx-auto text-accent" />
      <h1 className="my-3 text-2xl font-bold">{item.label}</h1>
      <p className="mb-6 text-muted">Under development</p>
      <Link className="underline" to="/dashboard">Back to dashboard</Link>
    </Card>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicRoute />}>
          <Route path="/" element={
            <main className="bb-ambient-banner min-h-dvh grid place-content-center gap-6 p-6">
              <BrandLogo size="lg" showTagline />
              <h1 className="max-w-xl text-4xl sm:text-6xl font-bold">Your knowledge. Your workspace. <span className="text-accent">Your way.</span></h1>
              <div className="flex gap-6 items-center">
                <Link className="rounded-xl bg-accent text-(--bb-accent-fg) px-5 py-3 font-semibold" to="/register">Get started</Link>
                <Link to="/login">Log in</Link>
              </div>
            </main>
          } />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/analytics/attempts/:attemptId" element={<AttemptPage />} />
            <Route path="/library/:sessionId" element={<Library />} />
            {NAV_GROUPS.flatMap(group => group.items).map(item => (
              <Route key={item.path} path={item.path} element={pages[item.path] ?? <Upcoming item={item} />} />
            ))}
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
