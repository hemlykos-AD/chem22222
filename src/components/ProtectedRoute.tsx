import { ShieldAlert } from "lucide-react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useAuth } from "../contexts/AuthContext";
import { LoadingSkeleton } from "./LoadingSkeleton";

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="auth-loading-wrap">
        <LoadingSkeleton rows={4} label="Verifying portal session" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return <LoadingSkeleton rows={4} label="Checking administrator permissions" />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return (
      <div className="surface permission-denied-card" role="alert">
        <span className="feature-icon red">
          <ShieldAlert size={24} />
        </span>
        <div>
          <h1>Administrator access required</h1>
          <p>
            Student accounts have read-only access to department resources. Contact the Chemistry
            Department coordinator if you require administrative permissions.
          </p>
        </div>
        <button className="button primary" onClick={() => navigate("/")}>
          Return to dashboard
        </button>
      </div>
    );
  }

  return <>{children}</>;
}
