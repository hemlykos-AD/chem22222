import {
  AlertCircle,
  CheckCircle2,
  Info,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useAuth } from "../contexts/AuthContext";
import { loginSchema, sanitizeInternalRedirect } from "../lib/validation";

type AuthTab = "signin" | "invite" | "reset";

export function LoginPage() {
  const {
    isAuthenticated,
    isPreviewMode,
    isMisconfiguredProduction,
    authError,
    signIn,
    signInPreviewRole,
    acceptInvitation,
    requestPasswordReset,
    clearAuthError,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = sanitizeInternalRedirect(
    (location.state as { from?: unknown } | null)?.from,
  );

  const [tab, setTab] = useState<AuthTab>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  if (isMisconfiguredProduction) {
    return (
      <div className="auth-screen">
        <div className="auth-card" role="alert">
          <div className="auth-header">
            <span className="feature-icon red">
              <ShieldAlert size={22} />
            </span>
            <h1>Portal Configuration Required</h1>
            <p>
              This production deployment does not have Supabase environment credentials configured.
              Local Preview Mode is disabled in production builds for security.
            </p>
          </div>
          <div className="alert-banner warning">
            <Info size={16} />
            <span>
              Configure <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in
              your hosting environment and redeploy.
            </span>
          </div>
        </div>
      </div>
    );
  }

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    clearAuthError();

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Invalid credentials.");
      return;
    }

    setBusy(true);
    try {
      await signIn(parsed.data.email, parsed.data.password);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email.trim().includes("@")) {
      setError("Enter your invited institutional email address.");
      return;
    }
    if (inviteToken.trim().length < 6) {
      setError("Enter the invitation token issued by your department administrator.");
      return;
    }
    if (password.length < 6) {
      setError("Choose a password of at least 6 characters.");
      return;
    }

    setBusy(true);
    try {
      await acceptInvitation({ inviteToken, email, password });
      setInfoMessage("Account activated. Redirecting to your portal...");
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invitation activation failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      await requestPasswordReset(email);
      setInfoMessage(
        "If an account matches this email, password reset instructions have been dispatched.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to request password reset.");
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewLogin = async (role: "student" | "admin") => {
    setError(null);
    setBusy(true);
    try {
      await signInPreviewRole(role);
      navigate(role === "admin" ? "/admin" : "/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview login failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span className="brand-copy">
              <strong>Chemistry</strong>
              <small>Department Academic Portal</small>
            </span>
          </div>
          <h1>
            {tab === "signin"
              ? "Welcome back"
              : tab === "invite"
                ? "Activate student invite"
                : "Reset your password"}
          </h1>
          <p>Restricted to Chemistry Department students and authorized faculty administrators.</p>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "signin"}
            className={tab === "signin" ? "active" : ""}
            onClick={() => {
              setTab("signin");
              setError(null);
              setInfoMessage(null);
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "invite"}
            className={tab === "invite" ? "active" : ""}
            onClick={() => {
              setTab("invite");
              setError(null);
              setInfoMessage(null);
            }}
          >
            Use Invite
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "reset"}
            className={tab === "reset" ? "active" : ""}
            onClick={() => {
              setTab("reset");
              setError(null);
              setInfoMessage(null);
            }}
          >
            Reset
          </button>
        </div>

        {(error || authError) && (
          <div className="alert-banner error" role="alert" style={{ marginBottom: 14 }}>
            <AlertCircle size={16} />
            <span>{error || authError}</span>
          </div>
        )}

        {infoMessage && (
          <div className="alert-banner success" role="status" style={{ marginBottom: 14 }}>
            <CheckCircle2 size={16} />
            <span>{infoMessage}</span>
          </div>
        )}

        {tab === "signin" && (
          <form className="auth-form" onSubmit={(e) => void handleSignIn(e)} noValidate>
            <label className="field-label">
              <span>Institutional email</span>
              <input
                className="field-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@chemistry.edu"
                required
              />
            </label>
            <label className="field-label">
              <span>Password</span>
              <input
                className="field-input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
              />
            </label>
            <button type="submit" className="button primary" disabled={busy}>
              <Lock size={16} />
              <span>{busy ? "Signing in..." : "Sign in to portal"}</span>
            </button>
          </form>
        )}

        {tab === "invite" && (
          <form className="auth-form" onSubmit={(e) => void handleInviteSubmit(e)} noValidate>
            <label className="field-label">
              <span>Invited email address</span>
              <input
                className="field-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kavya.menon@chemistry.edu"
                required
              />
            </label>
            <label className="field-label">
              <span>Department invitation token</span>
              <input
                className="field-input"
                type="text"
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                placeholder="chem-invite-..."
                required
              />
            </label>
            <label className="field-label">
              <span>Create password</span>
              <input
                className="field-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                required
              />
            </label>
            <button type="submit" className="button primary" disabled={busy}>
              <KeyRound size={16} />
              <span>{busy ? "Activating..." : "Activate student account"}</span>
            </button>
          </form>
        )}

        {tab === "reset" && (
          <form className="auth-form" onSubmit={(e) => void handleReset(e)} noValidate>
            <label className="field-label">
              <span>Registered email address</span>
              <input
                className="field-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@chemistry.edu"
                required
              />
            </label>
            <button type="submit" className="button primary" disabled={busy}>
              <Mail size={16} />
              <span>{busy ? "Sending..." : "Send reset instructions"}</span>
            </button>
          </form>
        )}

        {isPreviewMode && (
          <div className="preview-mode-box">
            <strong>
              <Info
                size={13}
                style={{ display: "inline", verticalAlign: "-2px", marginRight: 5 }}
              />
              Local Preview Mode (Development / Test Sandbox)
            </strong>
            <p>
              Environment variables <code>VITE_SUPABASE_URL</code> and{" "}
              <code>VITE_SUPABASE_ANON_KEY</code> are not set. You can inspect the full
              role-enforced application locally:
            </p>
            <div className="preview-role-actions">
              <button
                type="button"
                className="button secondary small"
                disabled={busy}
                onClick={() => void handlePreviewLogin("student")}
              >
                <UserCheck size={14} />
                <span>Preview Student</span>
              </button>
              <button
                type="button"
                className="button secondary small"
                disabled={busy}
                onClick={() => void handlePreviewLogin("admin")}
              >
                <ShieldCheck size={14} />
                <span>Preview Admin</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
