import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { PageLoader } from "../ui/Spinner";

export function ProtectedRoute() {
  const { hasToken, isAuthenticated, isLoading, refreshProfile, logout, authError } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "var(--bb-bg)" }}>
        <PageLoader label="Verifying your session..." />
      </div>
    );
  }

  if (!hasToken) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isAuthenticated) {
    return (
      <main className="p-8 text-center space-y-4">
        <p role="alert">{authError || "Unable to verify your account."}</p>
        <button className="underline mr-5" onClick={refreshProfile}>Retry</button>
        <button className="underline" onClick={logout}>Log out</button>
      </main>
    );
  }

  return <Outlet />;
}
