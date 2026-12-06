import { BellRing, KeyRound, LogOut, Settings, ShieldCheck, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { PageHeader, usePortalToast } from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { getInitials } from "../lib/validation";

function Toggle({
  label,
  copy,
  value,
  onChange,
}: {
  label: string;
  copy: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      className="toggle-row"
      onClick={() => onChange(!value)}
    >
      <span>
        <strong>{label}</strong>
        <small>{copy}</small>
      </span>
      <i className={value ? "active" : ""} aria-hidden="true">
        <b />
      </i>
    </button>
  );
}

export function SettingsPage() {
  const { profile, isAdmin, updatePreferences, requestPasswordReset, signOut } = useAuth();
  const toast = usePortalToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<"profile" | "notifications" | "preferences">("profile");
  const [emailNotif, setEmailNotif] = useState(
    profile?.notification_preferences?.email_notifications ?? true,
  );
  const [deadlineNotif, setDeadlineNotif] = useState(
    profile?.notification_preferences?.deadline_reminders ?? true,
  );
  const [saving, setSaving] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setEmailNotif(profile.notification_preferences?.email_notifications ?? true);
    setDeadlineNotif(profile.notification_preferences?.deadline_reminders ?? true);
  }, [profile]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updatePreferences({
        email_notifications: emailNotif,
        deadline_reminders: deadlineNotif,
      });
      toast("Notification preferences saved");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save preferences");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!profile) return;
    try {
      await requestPasswordReset(profile.email);
      toast("Password reset instructions prepared for your email");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to request reset");
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast("New password must be at least 8 characters");
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      toast("Password changes are persisted when connected to Supabase Auth");
      return;
    }
    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
      setNewPassword("");
      toast("Password updated successfully");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update password");
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Settings"
        description="Manage your academic profile, notification preferences and account session."
      />

      <div className="settings-layout">
        <aside className="surface settings-nav">
          <button className={tab === "profile" ? "active" : ""} onClick={() => setTab("profile")}>
            <Users size={18} /> Profile
          </button>
          <button
            className={tab === "notifications" ? "active" : ""}
            onClick={() => setTab("notifications")}
          >
            <BellRing size={18} /> Notifications
          </button>
          <button
            className={tab === "preferences" ? "active" : ""}
            onClick={() => setTab("preferences")}
          >
            <Settings size={18} /> Security &amp; Session
          </button>
        </aside>

        <div className="surface settings-panel">
          {tab === "profile" && (
            <>
              <h2>Profile information</h2>
              <div className="profile-header">
                <span className="avatar large">{getInitials(profile?.full_name || "CH")}</span>
                <div>
                  <strong>{profile?.full_name}</strong>
                  <p>
                    {profile?.academic_program} · {profile?.academic_year} ·{" "}
                    {isAdmin ? "Department Administrator" : "Student"}
                  </p>
                </div>
                <span className="status-pill green">Active account</span>
              </div>
              <div className="form-grid">
                <label>
                  Full name
                  <input value={profile?.full_name || ""} readOnly />
                </label>
                <label>
                  Student / Department ID
                  <input value={profile?.student_id || "Staff / Admin"} readOnly />
                </label>
                <label>
                  Email address
                  <input value={profile?.email || ""} readOnly />
                </label>
                <label>
                  Academic assignment
                  <input
                    value={`${profile?.academic_program || "UG"} · ${profile?.academic_year || ""}`}
                    readOnly
                  />
                </label>
              </div>
              <p className="fine-print" style={{ textAlign: "left", marginTop: 14 }}>
                Academic programme, year, and role assignments are managed by Chemistry Department
                administrators.
              </p>
            </>
          )}

          {tab === "notifications" && (
            <>
              <h2>Notification preferences</h2>
              <Toggle
                label="Email notifications"
                copy="Receive important academic notices when mail delivery is enabled."
                value={emailNotif}
                onChange={setEmailNotif}
              />
              <Toggle
                label="Deadline reminders"
                copy="Show NPTEL assignment, exam fee, and internship deadline alerts in-app."
                value={deadlineNotif}
                onChange={setDeadlineNotif}
              />
              <div className="settings-actions">
                <button
                  className="button primary"
                  disabled={saving}
                  onClick={() => void handleSave()}
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </>
          )}

          {tab === "preferences" && (
            <>
              <h2>Security &amp; Session</h2>
              <p style={{ color: "var(--text-2)", fontSize: 12, lineHeight: 1.6 }}>
                Use the appearance menu in the top bar to switch between Light, Dark, and System
                themes.
              </p>
              {isSupabaseConfigured && (
                <form
                  className="auth-form"
                  style={{ marginTop: 16, maxWidth: 360 }}
                  onSubmit={(e) => void handleUpdatePassword(e)}
                >
                  <label className="field-label">
                    <span>Change password (minimum 8 characters)</span>
                    <input
                      className="field-input"
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password"
                    />
                  </label>
                  <button
                    className="button secondary"
                    type="submit"
                    disabled={updatingPassword || newPassword.length < 8}
                  >
                    <KeyRound size={15} />
                    <span>{updatingPassword ? "Updating..." : "Update password"}</span>
                  </button>
                </form>
              )}
              <div className="settings-actions" style={{ flexWrap: "wrap" }}>
                <button className="button secondary" onClick={() => void handlePasswordReset()}>
                  Request password reset
                </button>
                <button
                  className="button danger"
                  onClick={() => {
                    void signOut().then(() => navigate("/login"));
                  }}
                >
                  <LogOut size={15} /> Sign out
                </button>
                {isAdmin && (
                  <Link className="button primary" to="/admin">
                    <ShieldCheck size={15} /> Open admin workspace
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
