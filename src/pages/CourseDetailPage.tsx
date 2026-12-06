import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BellRing, CircleAlert, Users } from "lucide-react";
import { Link, useParams } from "react-router";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { usePortalToast } from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { portalApi } from "../lib/api/portalApi";
import { canSelfEnrollCourse, formatDisplayDate, formatDisplayDateTime } from "../lib/validation";

export function CourseDetailPage() {
  const { id } = useParams();
  const { profile, isAdmin } = useAuth();
  const toast = usePortalToast();
  const queryClient = useQueryClient();

  const { data: nptelData, isLoading } = useQuery({
    queryKey: ["nptel-data"],
    queryFn: () => portalApi.listNptelData(),
  });

  const { data: settings } = useQuery({
    queryKey: ["portal-settings"],
    queryFn: () => portalApi.getPortalSettings(),
  });

  const enrollMutation = useMutation({
    mutationFn: async () => {
      if (!profile || !id) throw new Error("Missing course or profile.");
      return portalApi.enrollStudentInCourse(id, profile.id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["nptel-data"] });
      toast("Enrolled in NPTEL course group");
    },
    onError: (err) => {
      toast(err instanceof Error ? err.message : "Enrollment failed");
    },
  });

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading course details" />;

  const course = nptelData?.courses.find((c) => c.id === id);
  if (!course) {
    return (
      <div className="surface empty-state">
        <h3>Course not found</h3>
        <p>This NPTEL course may have been archived or removed.</p>
        <Link to="/nptel" className="button primary" style={{ marginTop: 14 }}>
          Back to Operation NPTEL
        </Link>
      </div>
    );
  }

  const groupMembers = (nptelData?.enrollments || []).filter(
    (e) => e.course_id === course.id && e.enrollment_status === "enrolled",
  );
  const isEnrolled = groupMembers.some((e) => e.student_id === profile?.id);
  const courseReminders = (nptelData?.reminders || []).filter((r) => r.course_id === course.id);
  const selfEnrollAllowed = settings
    ? canSelfEnrollCourse(course, settings)
    : course.allow_self_enroll;

  return (
    <div className="detail-page">
      <Link to="/nptel" className="back-link">
        <ArrowLeft size={16} /> Back to Operation NPTEL
      </Link>

      <div className="course-detail-head">
        <div className="course-cover blue">
          <span>{course.course_code}</span>
        </div>
        <div>
          <span className="eyebrow">
            {course.institution} · {course.instructor}
          </span>
          <h1>{course.course_name}</h1>
          <p>{course.description || "Department-coordinated NPTEL elective course."}</p>
        </div>
        {isEnrolled ? (
          <span className="status-pill green">Enrolled in course group</span>
        ) : selfEnrollAllowed ? (
          <button
            className="button primary"
            disabled={enrollMutation.isPending}
            onClick={() => enrollMutation.mutate()}
          >
            {enrollMutation.isPending ? "Enrolling..." : "Join course group"}
          </button>
        ) : (
          <span className="status-pill neutral">Coordinator enrollment only</span>
        )}
      </div>

      <div className="detail-layout">
        <div>
          <section className="surface course-overview">
            <h2>Course schedule &amp; examination</h2>
            <div className="overview-stats">
              <span>
                <small>Course dates</small>
                <strong>
                  {formatDisplayDate(course.course_start)} — {formatDisplayDate(course.course_end)}
                </strong>
              </span>
              <span>
                <small>Exam date</small>
                <strong>{formatDisplayDate(course.exam_date)}</strong>
              </span>
              <span>
                <small>Examination fee</small>
                <strong>
                  {course.exam_fee != null ? `INR ${course.exam_fee}` : "Not set"} · Due{" "}
                  {formatDisplayDate(course.exam_fee_deadline)}
                </strong>
              </span>
            </div>
          </section>

          <section className="surface timeline-card">
            <h2>Group reminders &amp; milestones</h2>
            {courseReminders.length === 0 ? (
              <p style={{ color: "var(--text-2)", fontSize: 12 }}>
                No reminders have been posted for this course yet.
              </p>
            ) : (
              courseReminders.map((rem, idx) => (
                <div className="timeline-item" key={rem.id}>
                  <span>{idx + 1}</span>
                  <div>
                    <small>
                      {rem.reminder_type.replace("_", " ").toUpperCase()} ·{" "}
                      {formatDisplayDateTime(rem.deadline)}
                    </small>
                    <strong>{rem.title}</strong>
                    <p>{rem.description}</p>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>

        <aside className="surface info-panel">
          <h3>
            <Users size={15} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />
            Course group ({groupMembers.length})
          </h3>
          {!isEnrolled && !isAdmin ? (
            <div className="notice">
              <CircleAlert size={16} />
              <p>
                Group roster details are visible to enrolled cohort members and the department
                coordinator.
              </p>
            </div>
          ) : groupMembers.length === 0 ? (
            <p className="fine-print" style={{ textAlign: "left", marginTop: 12 }}>
              No students enrolled in this group yet.
            </p>
          ) : (
            <ul className="plain-list">
              {groupMembers.map((m) => (
                <li key={m.id}>
                  <strong>{m.student?.full_name || "Enrolled Student"}</strong>
                  <div style={{ fontSize: 10, color: "var(--text-3)" }}>
                    {m.student?.academic_year || "Chemistry Cohort"}
                    {m.student?.student_id ? ` · ${m.student.student_id}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="notice" style={{ marginTop: 18 }}>
            <BellRing size={16} />
            <p>
              Enrollment deadline: {formatDisplayDate(course.enrollment_deadline)}. All reminders
              sync directly with your portal notification centre.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
