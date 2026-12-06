import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "../../components/PageHeader";
import { useAuth } from "../../contexts/AuthContext";
import { adminNav } from "../../lib/data";
import { AdminAnnouncementsPanel } from "./AdminAnnouncementsPanel";
import { AdminCalendarPanel } from "./AdminCalendarPanel";
import { AdminInternshipsPanel } from "./AdminInternshipsPanel";
import { AdminNptelPanel } from "./AdminNptelPanel";
import { AdminOverviewPanel } from "./AdminOverviewPanel";
import { AdminRepositoryPanel } from "./AdminRepositoryPanel";
import { AdminSettingsPanel } from "./AdminSettingsPanel";
import { AdminStudentsPanel } from "./AdminStudentsPanel";

export function AdminPage() {
  const { profile } = useAuth();
  const [section, setSection] = useState("Overview");

  return (
    <div className="admin-page">
      <div className="admin-banner">
        <span>
          <ShieldCheck size={16} /> Chemistry Department Administration
        </span>
        <div>
          <small>Signed in as</small>
          <strong>{profile?.full_name || "Department Administrator"}</strong>
        </div>
      </div>

      <PageHeader
        title="Administration Workspace"
        description="Manage student onboarding, repository PDFs, internships, NPTEL groups, calendar and circulars."
      />

      <div className="admin-layout">
        <aside className="surface admin-nav" aria-label="Admin sections">
          {adminNav.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={section === label ? "active" : ""}
              onClick={() => setSection(label)}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </aside>

        <div className="admin-content">
          {section === "Overview" && <AdminOverviewPanel />}
          {section === "Student Management" && <AdminStudentsPanel />}
          {section === "Academic Repository" && <AdminRepositoryPanel />}
          {section === "Internship Management" && <AdminInternshipsPanel />}
          {section === "NPTEL Management" && <AdminNptelPanel />}
          {section === "Calendar Management" && <AdminCalendarPanel />}
          {section === "Announcements" && <AdminAnnouncementsPanel />}
          {section === "Settings" && <AdminSettingsPanel />}
        </div>
      </div>
    </div>
  );
}
