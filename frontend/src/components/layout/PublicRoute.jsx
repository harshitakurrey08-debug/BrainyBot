import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { PageLoader } from "../ui/Spinner";

export function PublicRoute() {
  const { state } = useLocation();
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "var(--bb-bg)" }}>
        <PageLoader label="Loading..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={state?.from?.pathname || "/dashboard"} replace />;
  }

  return <Outlet />;
}
