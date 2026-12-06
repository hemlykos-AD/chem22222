import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  FileText,
  GraduationCap,
} from "lucide-react";
import { Link } from "react-router";
import { InteractiveSurface } from "../components/InteractiveSurface";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { SectionHeading } from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { portalApi } from "../lib/api/portalApi";
import {
  deriveInternshipPhase,
  formatDisplayDate,
  formatFileSize,
  formatRelativeTime,
} from "../lib/validation";

const quickAccess = [
  {
    title: "Academic Repository",
    copy: "Question papers, notes and resources",
    icon: BookOpen,
    path: "/repository",
    tone: "blue",
  },
  {
    title: "Internship Opportunities",
    copy: "Research programmes and fellowships",
    icon: BriefcaseBusiness,
    path: "/internships",
    tone: "violet",
  },
  {
    title: "Operation NPTEL",
    copy: "Courses, assignments and reminders",
    icon: GraduationCap,
    path: "/nptel",
    tone: "amber",
  },
  {
    title: "Chemistry Calendar",
    copy: "Exams, events and important dates",
    icon: CalendarDays,
    path: "/calendar",
    tone: "green",
  },
];

export function DashboardPage() {
  const { profile } = useAuth();

  const { data: files = [], isLoading: loadingFiles } = useQuery({
    queryKey: ["academic-files"],
    queryFn: () => portalApi.listAcademicFiles(),
  });

  const { data: announcements = [] } = useQuery({
    queryKey: ["announcements", false],
    queryFn: () => portalApi.listAnnouncements(false),
  });

  const { data: internships = [] } = useQuery({
    queryKey: ["internships", false],
    queryFn: () => portalApi.listInternships(false),
  });

  const { data: nptelData } = useQuery({
    queryKey: ["nptel-data"],
    queryFn: () => portalApi.listNptelData(),
  });

  const { data: events = [] } = useQuery({
    queryKey: ["calendar-events", false],
    queryFn: () => portalApi.listCalendarEvents(false),
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => portalApi.listNotifications(),
  });

  const now = new Date();
  const todayStr = now.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = profile?.full_name.split(" ")[0] || "Scholar";

  const todayEvents = events.filter((ev) => {
    const d = new Date(ev.start_datetime);
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  });

  const upcomingCommitments = (todayEvents.length ? todayEvents : events.slice(0, 2)).slice(0, 2);

  // Aggregate real deadlines from NPTEL reminders, active internships, and upcoming calendar events
  const aggregatedDeadlines = [
    ...(nptelData?.reminders || [])
      .filter((r) => new Date(r.deadline).getTime() >= Date.now() - 86_400_000)
      .map((r) => ({
        id: `rem-${r.id}`,
        date: new Date(r.deadline),
        title: r.title,
        meta: `NPTEL · ${formatDisplayDate(r.deadline)}`,
        tone: "amber",
        path: `/nptel/${r.course_id}`,
      })),
    ...internships
      .filter((i) => {
        const phase = deriveInternshipPhase(i, now);
        return phase === "active" || phase === "closing_soon";
      })
      .map((i) => ({
        id: `int-${i.id}`,
        date: new Date(`${i.application_deadline.slice(0, 10)}T23:59:00`),
        title: `${i.institution} — ${i.title}`,
        meta: `Internship · Closes ${formatDisplayDate(i.application_deadline)}`,
        tone: "red",
        path: `/internships/${i.id}`,
      })),
    ...events
      .filter((e) => new Date(e.start_datetime).getTime() >= Date.now() - 3_600_000)
      .map((e) => ({
        id: `ev-${e.id}`,
        date: new Date(e.start_datetime),
        title: e.title,
        meta: `${e.event_type} · ${e.location || "Department"}`,
        tone: "blue",
        path: "/calendar",
      })),
  ]
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 4);

  const readIds = new Set(notifications.filter((n) => n.read).map((n) => n.source_id));

  const enrolledCourseIds = new Set(
    (nptelData?.enrollments || [])
      .filter((e) => e.student_id === profile?.id && e.enrollment_status === "enrolled")
      .map((e) => e.course_id),
  );
  const activeNptelCourses = (nptelData?.courses || []).filter(
    (c) =>
      c.status === "active" &&
      (profile?.role === "admin" || enrolledCourseIds.size === 0 || enrolledCourseIds.has(c.id)),
  );

  return (
    <>
      <section className="welcome-hero">
        <div className="molecular-motif" aria-hidden="true">
          <svg viewBox="0 0 520 220" fill="none">
            <path d="M35 144 118 78l92 42 80-74 92 41 92-53M118 78l-4 96 96-54 48 73 124-106 64 82" />
            {[
              [35, 144],
              [118, 78],
              [114, 174],
              [210, 120],
              [258, 193],
              [290, 46],
              [382, 87],
              [446, 169],
              [474, 34],
            ].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5" />
            ))}
          </svg>
        </div>
        <div className="welcome-copy">
          <span className="eyebrow">
            <i /> {todayStr} · {profile?.academic_program} · {profile?.academic_year}
          </span>
          <h1>
            {greeting},
            <br />
            <em>{firstName}.</em>
          </h1>
          <p>
            Everything you need for your academic journey,
            <br className="desktop-break" /> thoughtfully gathered in one place.
          </p>
        </div>
        <div className="day-brief">
          <span>{todayEvents.length ? "Today" : "Upcoming"}</span>
          <strong>{upcomingCommitments.length}</strong>
          <small>{todayEvents.length ? "scheduled today" : "upcoming commitments"}</small>
          {upcomingCommitments.map((ev) => (
            <div key={ev.id}>
              <i />
              <p>
                <b>
                  {new Date(ev.start_datetime).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })}
                </b>{" "}
                {ev.title}
              </p>
            </div>
          ))}
        </div>
      </section>

      <motion.section
        className="section"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
      >
        <SectionHeading title="Quick access" />
        <div className="quick-grid">
          {quickAccess.map(({ title, copy, icon: Icon, path, tone }, index) => (
            <InteractiveSurface to={path} className={`quick-card ${tone}`} key={path}>
              <span className="quick-number">0{index + 1}</span>
              <span className="quick-icon">
                <Icon size={23} strokeWidth={1.55} />
                <i />
              </span>
              <div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
              <ArrowUpRight className="card-arrow" size={18} />
            </InteractiveSurface>
          ))}
        </div>
      </motion.section>

      <div className="dashboard-grid">
        <section className="section">
          <SectionHeading title="Announcements" link="/announcements" />
          <div className="surface announcement-list">
            {announcements.slice(0, 3).map((item) => (
              <Link to="/announcements" className="announcement-row" key={item.id}>
                <span className={`unread ${!readIds.has(item.id) ? "active" : ""}`} />
                <div className="announcement-content">
                  <div>
                    <span className="tag">{item.category}</span>
                    <time>{formatRelativeTime(item.published_at)}</time>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <small>Chemistry Department</small>
                </div>
                {item.priority !== "normal" && (
                  <span className="priority">
                    {item.priority === "urgent" ? "Urgent" : "Important"}
                  </span>
                )}
              </Link>
            ))}
            {announcements.length === 0 && (
              <div className="empty-state">
                <p>No active announcements right now.</p>
              </div>
            )}
          </div>
        </section>

        <section className="section">
          <SectionHeading title="Upcoming deadlines" link="/calendar" />
          <div className="surface deadline-list">
            {aggregatedDeadlines.map((item) => (
              <Link
                to={item.path}
                className="deadline-row"
                key={item.id}
                style={{ textDecoration: "none", color: "inherit" }}
              >
                <div className="date-tile">
                  <strong>{String(item.date.getDate()).padStart(2, "0")}</strong>
                  <span>
                    {item.date.toLocaleDateString("en-IN", { month: "short" }).toUpperCase()}
                  </span>
                </div>
                <i className={`event-line ${item.tone}`} />
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.meta}</p>
                </div>
              </Link>
            ))}
            {aggregatedDeadlines.length === 0 && (
              <div className="empty-state">
                <p>No upcoming deadlines scheduled.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="section">
        <SectionHeading title="Active NPTEL courses" link="/nptel" />
        <div className="surface document-table">
          {activeNptelCourses.slice(0, 3).map((course) => (
            <div className="document-row" key={course.id}>
              <span className="feature-icon amber">
                <GraduationCap size={19} />
              </span>
              <Link to={`/nptel/${course.id}`} className="document-title">
                <strong>
                  {course.course_code}: {course.course_name}
                </strong>
                <small>
                  {course.institution} · {course.instructor}
                </small>
              </Link>
              <span className="document-year">
                {enrolledCourseIds.has(course.id) ? "Enrolled" : course.status}
              </span>
              <span className="document-meta">
                {course.exam_fee != null ? `INR ${course.exam_fee}` : "NPTEL"}
              </span>
              <span className="document-meta">{formatDisplayDate(course.exam_date)}</span>
              <Link
                to={`/nptel/${course.id}`}
                className="icon-button document-action"
                aria-label={`Open ${course.course_name}`}
              >
                <ChevronRight size={18} />
              </Link>
            </div>
          ))}
          {activeNptelCourses.length === 0 && (
            <div className="empty-state">
              <p>No active NPTEL courses assigned yet.</p>
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <SectionHeading title="Recently uploaded" link="/repository" />
        {loadingFiles ? (
          <LoadingSkeleton rows={3} label="Loading recent academic documents" />
        ) : (
          <div className="surface document-table">
            {files.slice(0, 4).map((doc) => (
              <div className="document-row" key={doc.id}>
                <span className="pdf-icon">
                  <FileText size={20} />
                </span>
                <Link to={`/repository/${doc.id}`} className="document-title">
                  <strong>{doc.title}</strong>
                  <small>
                    {doc.subject} · {doc.semester}
                  </small>
                </Link>
                <span className="document-year">{doc.academic_year}</span>
                <span className="document-meta">{formatFileSize(doc.file_size)}</span>
                <span className="document-meta">{formatDisplayDate(doc.created_at)}</span>
                <Link
                  to={`/repository/${doc.id}`}
                  className="icon-button document-action"
                  aria-label={`Preview ${doc.title}`}
                >
                  <ChevronRight size={18} />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
