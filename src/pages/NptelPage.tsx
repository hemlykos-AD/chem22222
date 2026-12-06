import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BellRing, BookOpen, CalendarDays, Clock3, GraduationCap } from "lucide-react";
import { Link } from "react-router";
import { InteractiveSurface } from "../components/InteractiveSurface";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { PageHeader, SectionHeading } from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { portalApi } from "../lib/api/portalApi";
import { formatDisplayDate, formatDisplayDateTime, groupNptelByCourse } from "../lib/validation";

const COVER_TONES = ["blue", "violet", "green"] as const;

export function NptelPage() {
  const { profile } = useAuth();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["nptel-data"],
    queryFn: () => portalApi.listNptelData(),
  });

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading Operation NPTEL courses" />;

  if (isError || !data) {
    return (
      <div className="alert-banner error">
        <span>{error instanceof Error ? error.message : "Failed to load NPTEL data."}</span>
      </div>
    );
  }

  const { courses, enrollments, reminders } = data;
  const groups = groupNptelByCourse(courses, enrollments);
  const myCourseIds = new Set(
    enrollments
      .filter((e) => e.student_id === profile?.id && e.enrollment_status === "enrolled")
      .map((e) => e.course_id),
  );

  const upcomingCount = reminders.filter(
    (r) => new Date(r.deadline).getTime() >= Date.now(),
  ).length;

  return (
    <>
      <PageHeader
        title="Operation NPTEL"
        description="Coordinate chemistry electives, course groups, deadlines and exam fee reminders."
        action={
          <div className="nptel-summary">
            <div>
              <span className="feature-icon blue">
                <GraduationCap size={18} />
              </span>
              <p>
                <strong>{myCourseIds.size}</strong>
                <small>My enrolled courses</small>
              </p>
            </div>
            <div>
              <span className="feature-icon amber">
                <BellRing size={18} />
              </span>
              <p>
                <strong>{upcomingCount}</strong>
                <small>Upcoming reminders</small>
              </p>
            </div>
          </div>
        }
      />

      <section className="section">
        <SectionHeading title="Department NPTEL courses" />
        {courses.length === 0 ? (
          <div className="surface empty-state">
            <BookOpen size={24} />
            <h3>No NPTEL courses configured</h3>
            <p>Courses added by the department coordinator will appear here.</p>
          </div>
        ) : (
          <div className="course-grid">
            {courses.map((course, idx) => {
              const tone = COVER_TONES[idx % COVER_TONES.length];
              const groupMembers = groups.get(course.id) || [];
              const enrolled = myCourseIds.has(course.id);
              const nextReminder = reminders.find(
                (r) => r.course_id === course.id && new Date(r.deadline).getTime() >= Date.now(),
              );

              return (
                <InteractiveSurface
                  to={`/nptel/${course.id}`}
                  className="course-card"
                  key={course.id}
                >
                  <div className={`course-cover ${tone}`}>
                    <span>{course.course_code}</span>
                    <small>{course.institution}</small>
                  </div>
                  <div className="course-body">
                    <span className="status-dot">
                      <i /> {enrolled ? "Enrolled in group" : course.status}
                    </span>
                    <h3>{course.course_name}</h3>
                    <p>
                      {course.instructor} · {groupMembers.length} member
                      {groupMembers.length === 1 ? "" : "s"}
                    </p>
                    <div className="progress-label">
                      <span>Exam date</span>
                      <strong>{formatDisplayDate(course.exam_date)}</strong>
                    </div>
                    <div className="course-due">
                      <Clock3 size={15} />
                      <span>
                        <small>
                          {nextReminder
                            ? nextReminder.reminder_type.replace("_", " ")
                            : "Exam fee deadline"}
                        </small>
                        <strong>
                          {nextReminder
                            ? `${nextReminder.title} · ${formatDisplayDate(nextReminder.deadline)}`
                            : formatDisplayDate(course.exam_fee_deadline)}
                        </strong>
                      </span>
                      <ArrowRight size={15} />
                    </div>
                  </div>
                </InteractiveSurface>
              );
            })}
          </div>
        )}
      </section>

      <section className="section">
        <SectionHeading title="Upcoming course reminders" />
        <div className="surface reminder-list">
          {reminders.map((rem) => (
            <Link
              key={rem.id}
              to={`/nptel/${rem.course_id}`}
              className="reminder-row"
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <span className="feature-icon amber">
                <CalendarDays size={17} />
              </span>
              <div>
                <strong>{rem.title}</strong>
                <small>
                  {rem.course ? `${rem.course.course_code} · ${rem.course.course_name} · ` : ""}
                  {rem.reminder_type.replace("_", " ")} · Due {formatDisplayDateTime(rem.deadline)}
                </small>
              </div>
              <ArrowRight size={16} />
            </Link>
          ))}
          {reminders.length === 0 && (
            <div className="empty-state" style={{ minHeight: 140 }}>
              <p>No active NPTEL reminders.</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
