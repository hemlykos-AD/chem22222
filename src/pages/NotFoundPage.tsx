import { useNavigate } from "react-router";

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="not-found">
      <span className="brand-mark large-mark">
        <span />
        <span />
        <span />
      </span>
      <h1>Page not found</h1>
      <p>The page you’re looking for may have moved or no longer exists.</p>
      <button className="button primary" onClick={() => navigate("/")}>
        Return to dashboard
      </button>
    </div>
  );
}
