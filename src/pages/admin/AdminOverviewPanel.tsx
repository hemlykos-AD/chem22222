import { useQuery } from "@tanstack/react-query";
import {
  BriefcaseBusiness,
  CircleAlert,
  Clock3,
  FileText,
  GraduationCap,
  Users,
} from "lucide-react";
import { LoadingSkeleton } from "../../components/LoadingSkeleton";
import { portalApi } from "../../lib/api/portalApi";
import { formatRelativeTime } from "../../lib/validation";

export function AdminOverviewPanel() {
  const {
    data: stats,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => portalApi.getAdminOverview(),
  });

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading administration metrics" />;

  if (isError || !stats) {
    return (
      <div className="alert-banner error">
        <span>{error instanceof Error ? error.message : "Failed to load admin overview."}</span>
      </div>
    );
  }

  return (
    <>
      <div className="admin-stats">
        <div className="surface stat-card">
          <span>
            <Users size={17} />
          </span>
          <small>Student accounts</small>
          <strong>{stats.totalStudents}</strong>
          <p>{stats.activeStudents} active</p>
        </div>
        <div className="surface stat-card">
          <span>
            <FileText size={17} />
          </span>
          <small>Repository PDFs</small>
          <strong>{stats.totalFiles}</strong>
          <p>Protected storage</p>
        </div>
        <div className="surface stat-card">
          <span>
            <BriefcaseBusiness size={17} />
          </span>
          <small>Active internships</small>
          <strong>{stats.activeInternships}</strong>
          <p>Auto-derived status</p>
        </div>
        <div className="surface stat-card">
          <span>
            <GraduationCap size={17} />
          </span>
          <small>NPTEL courses</small>
          <strong>{stats.activeNptelCourses}</strong>
          <p>{stats.upcomingDeadlines} upcoming reminders</p>
        </div>
      </div>

      <div className="admin-grid">
        <section className="surface activity-panel">
          <h2>Recent administrative activity</h2>
          {stats.auditLogs.length === 0 ? (
            <p style={{ color: "var(--text-2)", fontSize: 12, marginTop: 10 }}>
              No administrative actions logged yet.
            </p>
          ) : (
            stats.auditLogs.map((log) => (
              <div className="activity-row" key={log.id}>
                <span className="feature-icon blue">
                  <FileText size={16} />
                </span>
                <div>
                  <strong>{log.summary}</strong>
                  <small>
                    By {log.actor_name || "Administrator"} · {formatRelativeTime(log.created_at)}
                  </small>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="surface admin-deadlines">
          <h2>Recent announcements &amp; alerts</h2>
          {stats.recentAnnouncements.slice(0, 3).map((ann) => (
            <div className="attention-card" key={ann.id}>
              <CircleAlert size={18} />
              <div>
                <strong>{ann.title}</strong>
                <p>
                  {ann.category} · {ann.is_published ? "Published" : "Draft"}
                </p>
              </div>
            </div>
          ))}
          <div className="attention-card">
            <Clock3 size={18} />
            <div>
              <strong>{stats.upcomingDeadlines} active NPTEL reminders</strong>
              <p>Synced with course groups and student notifications.</p>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
