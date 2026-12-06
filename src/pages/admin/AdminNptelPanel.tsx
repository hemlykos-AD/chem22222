import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellPlus, Pencil, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { LoadingSkeleton } from "../../components/LoadingSkeleton";
import { usePortalToast } from "../../components/PageHeader";
import { PortalModal } from "../../components/PortalModal";
import { portalApi } from "../../lib/api/portalApi";
import type { NptelCourse, NptelReminder, NptelStatus, ReminderType } from "../../lib/types";
import {
  formatDisplayDate,
  formatDisplayDateTime,
  groupNptelByCourse,
  nptelCourseSchema,
  nptelReminderSchema,
} from "../../lib/validation";

export function AdminNptelPanel() {
  const toast = usePortalToast();
  const queryClient = useQueryClient();

  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<NptelCourse | null>(null);
  const [deleteCourseTarget, setDeleteCourseTarget] = useState<NptelCourse | null>(null);
  const [deleteReminderTarget, setDeleteReminderTarget] = useState<NptelReminder | null>(null);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [groupModalCourse, setGroupModalCourse] = useState<NptelCourse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [courseCode, setCourseCode] = useState("");
  const [courseName, setCourseName] = useState("");
  const [institution, setInstitution] = useState("IIT Madras");
  const [instructor, setInstructor] = useState("");
  const [description, setDescription] = useState("");
  const [courseStart, setCourseStart] = useState("");
  const [courseEnd, setCourseEnd] = useState("");
  const [examDate, setExamDate] = useState("");
  const [examFeeDeadline, setExamFeeDeadline] = useState("");
  const [examFee, setExamFee] = useState("1000");
  const [allowSelfEnroll, setAllowSelfEnroll] = useState(false);
  const [status, setStatus] = useState<NptelStatus>("active");

  const [remCourseId, setRemCourseId] = useState("");
  const [remTitle, setRemTitle] = useState("");
  const [remDesc, setRemDesc] = useState("");
  const [remType, setRemType] = useState<ReminderType>("assignment");
  const [remDeadline, setRemDeadline] = useState("");

  const [enrollStudentId, setEnrollStudentId] = useState("");

  const { data: nptelData, isLoading } = useQuery({
    queryKey: ["nptel-data"],
    queryFn: () => portalApi.listNptelData(),
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ["admin-profiles"],
    queryFn: () => portalApi.listProfiles(),
  });

  const saveCourseMutation = useMutation({
    mutationFn: async () => {
      const parsed = nptelCourseSchema.safeParse({
        course_code: courseCode,
        course_name: courseName,
        institution,
        instructor,
        description,
        enrollment_start: null,
        enrollment_deadline: null,
        course_start: courseStart || null,
        course_end: courseEnd || null,
        exam_date: examDate || null,
        exam_fee_deadline: examFeeDeadline || null,
        exam_fee: examFee ? Number(examFee) : null,
        allow_self_enroll: allowSelfEnroll,
        status,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || "Invalid NPTEL course data.");
      }
      return portalApi.saveNptelCourse(
        {
          ...parsed.data,
          enrollment_start: parsed.data.enrollment_start || null,
          enrollment_deadline: parsed.data.enrollment_deadline || null,
          course_start: parsed.data.course_start || null,
          course_end: parsed.data.course_end || null,
          exam_date: parsed.data.exam_date || null,
          exam_fee_deadline: parsed.data.exam_fee_deadline || null,
          exam_fee: parsed.data.exam_fee ?? null,
        },
        editingCourse?.id,
      );
    },
    onSuccess: async (saved) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["nptel-data"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setCourseModalOpen(false);
      setEditingCourse(null);
      toast(`${editingCourse ? "Updated" : "Created"} NPTEL course ${saved.course_code}`);
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Failed to save course."),
  });

  const deleteCourseMutation = useMutation({
    mutationFn: (id: string) => portalApi.deleteNptelCourse(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["nptel-data"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setDeleteCourseTarget(null);
      toast("NPTEL course deleted");
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Delete failed"),
  });

  const createReminderMutation = useMutation({
    mutationFn: async () => {
      const parsed = nptelReminderSchema.safeParse({
        course_id: remCourseId,
        title: remTitle,
        description: remDesc,
        reminder_type: remType,
        deadline: new Date(remDeadline).toISOString(),
        is_published: true,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || "Invalid reminder fields.");
      }
      return portalApi.createNptelReminder(parsed.data);
    },
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["nptel-data"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setReminderModalOpen(false);
      toast(`Published reminder: ${created.title}`);
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Failed to create reminder."),
  });

  const enrollMutation = useMutation({
    mutationFn: ({ courseId, studentId }: { courseId: string; studentId: string }) =>
      portalApi.enrollStudentInCourse(courseId, studentId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["nptel-data"] });
      setEnrollStudentId("");
      toast("Student enrolled into NPTEL course group");
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Enrollment failed"),
  });

  const removeEnrollMutation = useMutation({
    mutationFn: (enrollmentId: string) => portalApi.removeStudentFromCourse(enrollmentId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["nptel-data"] });
      toast("Removed student from course group");
    },
  });

  const deleteReminderMutation = useMutation({
    mutationFn: (id: string) => portalApi.deleteNptelReminder(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["nptel-data"] });
      setDeleteReminderTarget(null);
      toast("Reminder deleted");
    },
  });

  const openCreateCourse = () => {
    setEditingCourse(null);
    setFormError(null);
    setCourseCode("");
    setCourseName("");
    setInstitution("IIT Madras");
    setInstructor("");
    setDescription("");
    setCourseStart("");
    setCourseEnd("");
    setExamDate("");
    setExamFeeDeadline("");
    setExamFee("1000");
    setAllowSelfEnroll(false);
    setStatus("active");
    setCourseModalOpen(true);
  };

  const openEditCourse = (course: NptelCourse) => {
    setEditingCourse(course);
    setFormError(null);
    setCourseCode(course.course_code);
    setCourseName(course.course_name);
    setInstitution(course.institution);
    setInstructor(course.instructor);
    setDescription(course.description);
    setCourseStart(course.course_start || "");
    setCourseEnd(course.course_end || "");
    setExamDate(course.exam_date || "");
    setExamFeeDeadline(course.exam_fee_deadline || "");
    setExamFee(course.exam_fee != null ? String(course.exam_fee) : "");
    setAllowSelfEnroll(course.allow_self_enroll);
    setStatus(course.status);
    setCourseModalOpen(true);
  };

  if (isLoading || !nptelData)
    return <LoadingSkeleton rows={4} label="Loading NPTEL administration" />;

  const groups = groupNptelByCourse(nptelData.courses, nptelData.enrollments);
  const studentProfiles = profiles.filter((p) => p.role === "student" && p.is_active);
  const currentGroupMembers = groupModalCourse ? groups.get(groupModalCourse.id) || [] : [];
  const enrolledIdsInModal = new Set(currentGroupMembers.map((m) => m.student_id));
  const availableStudents = studentProfiles.filter((s) => !enrolledIdsInModal.has(s.id));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="surface management-panel">
        <div className="management-tools">
          <strong style={{ fontSize: 13, flex: 1 }}>
            NPTEL Courses ({nptelData.courses.length})
          </strong>
          <button
            className="button secondary"
            onClick={() => {
              setFormError(null);
              setRemCourseId(nptelData.courses[0]?.id || "");
              setRemTitle("");
              setRemDesc("");
              setRemType("assignment");
              setRemDeadline(new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 16));
              setReminderModalOpen(true);
            }}
          >
            <BellPlus size={16} /> Add reminder
          </button>
          <button className="button primary" onClick={openCreateCourse}>
            <Plus size={16} /> New course
          </button>
        </div>

        <div className="data-table">
          <div className="data-row admin-5col head">
            <span>Course</span>
            <span>Institution</span>
            <span>Group size</span>
            <span>Exam / Self-enroll</span>
            <span style={{ textAlign: "right" }}>Group</span>
          </div>
          {nptelData.courses.map((course) => {
            const members = groups.get(course.id) || [];
            return (
              <div className="data-row admin-5col" key={course.id}>
                <span>
                  <strong>
                    {course.course_code}: {course.course_name}
                  </strong>
                  <div style={{ fontSize: 10, color: "var(--text-3)" }}>{course.instructor}</div>
                </span>
                <span>{course.institution}</span>
                <span>{members.length} enrolled</span>
                <span>
                  {formatDisplayDate(course.exam_date)} ·{" "}
                  {course.allow_self_enroll ? "Self-enroll on" : "Admin-only"}
                </span>
                <div className="row-actions">
                  <button
                    className="button secondary small"
                    aria-label={`Edit ${course.course_code}`}
                    onClick={() => openEditCourse(course)}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    className="button secondary small"
                    onClick={() => setGroupModalCourse(course)}
                  >
                    <Users size={13} /> Manage group
                  </button>
                  <button
                    className="button danger small"
                    aria-label={`Delete ${course.course_code}`}
                    onClick={() => setDeleteCourseTarget(course)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="surface management-panel">
        <div className="management-tools">
          <strong style={{ fontSize: 13 }}>Course Reminders ({nptelData.reminders.length})</strong>
        </div>
        <div className="data-table">
          <div className="data-row admin-5col head">
            <span>Reminder</span>
            <span>Course</span>
            <span>Type</span>
            <span>Deadline</span>
            <span style={{ textAlign: "right" }}>Delete</span>
          </div>
          {nptelData.reminders.map((rem) => (
            <div className="data-row admin-5col" key={rem.id}>
              <span>
                <strong>{rem.title}</strong>
              </span>
              <span>{rem.course?.course_code || "Course"}</span>
              <span>{rem.reminder_type.replace("_", " ")}</span>
              <span>{formatDisplayDateTime(rem.deadline)}</span>
              <div className="row-actions">
                <button
                  className="button danger small"
                  aria-label={`Delete reminder ${rem.title}`}
                  onClick={() => setDeleteReminderTarget(rem)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <PortalModal
        open={courseModalOpen}
        title={
          editingCourse ? `Edit NPTEL course — ${editingCourse.course_code}` : "Create NPTEL course"
        }
        onClose={() => setCourseModalOpen(false)}
        footer={
          <>
            <button className="button secondary" onClick={() => setCourseModalOpen(false)}>
              Cancel
            </button>
            <button
              className="button primary"
              form="nptel-course-form"
              type="submit"
              disabled={saveCourseMutation.isPending}
            >
              {saveCourseMutation.isPending
                ? "Saving..."
                : editingCourse
                  ? "Save course"
                  : "Create course"}
            </button>
          </>
        }
      >
        <form
          id="nptel-course-form"
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            saveCourseMutation.mutate();
          }}
        >
          {formError && <div className="alert-banner error">{formError}</div>}
          <div className="field-grid-2">
            <label className="field-label">
              <span>Course code</span>
              <input
                className="field-input"
                required
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="CY34"
              />
            </label>
            <label className="field-label">
              <span>Course name</span>
              <input
                className="field-input"
                required
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Computational Chemistry"
              />
            </label>
          </div>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Institution</span>
              <input
                className="field-input"
                required
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>Instructor</span>
              <input
                className="field-input"
                required
                value={instructor}
                onChange={(e) => setInstructor(e.target.value)}
              />
            </label>
          </div>
          <label className="field-label">
            <span>Description</span>
            <textarea
              className="field-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Course start</span>
              <input
                className="field-input"
                type="date"
                value={courseStart}
                onChange={(e) => setCourseStart(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>Course end</span>
              <input
                className="field-input"
                type="date"
                value={courseEnd}
                onChange={(e) => setCourseEnd(e.target.value)}
              />
            </label>
          </div>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Exam date</span>
              <input
                className="field-input"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>Fee deadline</span>
              <input
                className="field-input"
                type="date"
                value={examFeeDeadline}
                onChange={(e) => setExamFeeDeadline(e.target.value)}
              />
            </label>
          </div>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Exam fee (INR)</span>
              <input
                className="field-input"
                type="number"
                min={0}
                value={examFee}
                onChange={(e) => setExamFee(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>Status</span>
              <select
                className="field-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as NptelStatus)}
              >
                <option value="active">Active</option>
                <option value="upcoming">Upcoming</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
            </label>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={allowSelfEnroll}
              onChange={(e) => setAllowSelfEnroll(e.target.checked)}
            />
            <span>Allow students to self-enroll in this course group</span>
          </label>
        </form>
      </PortalModal>

      <PortalModal
        open={reminderModalOpen}
        title="Publish NPTEL reminder"
        onClose={() => setReminderModalOpen(false)}
        footer={
          <>
            <button className="button secondary" onClick={() => setReminderModalOpen(false)}>
              Cancel
            </button>
            <button
              className="button primary"
              form="nptel-reminder-form"
              type="submit"
              disabled={createReminderMutation.isPending}
            >
              {createReminderMutation.isPending ? "Publishing..." : "Publish reminder"}
            </button>
          </>
        }
      >
        <form
          id="nptel-reminder-form"
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            createReminderMutation.mutate();
          }}
        >
          {formError && <div className="alert-banner error">{formError}</div>}
          <label className="field-label">
            <span>Course</span>
            <select
              className="field-select"
              value={remCourseId}
              onChange={(e) => setRemCourseId(e.target.value)}
            >
              {nptelData.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.course_code} — {c.course_name}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label">
            <span>Reminder title</span>
            <input
              className="field-input"
              required
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="Week 6 Assignment Deadline"
            />
          </label>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Reminder type</span>
              <select
                className="field-select"
                value={remType}
                onChange={(e) => setRemType(e.target.value as ReminderType)}
              >
                <option value="assignment">Assignment</option>
                <option value="exam_fee">Exam Fee</option>
                <option value="registration">Registration</option>
                <option value="general">General</option>
              </select>
            </label>
            <label className="field-label">
              <span>Deadline</span>
              <input
                className="field-input"
                type="datetime-local"
                required
                value={remDeadline}
                onChange={(e) => setRemDeadline(e.target.value)}
              />
            </label>
          </div>
          <label className="field-label">
            <span>Details</span>
            <textarea
              className="field-textarea"
              value={remDesc}
              onChange={(e) => setRemDesc(e.target.value)}
            />
          </label>
        </form>
      </PortalModal>

      <PortalModal
        open={Boolean(groupModalCourse)}
        title={`Manage Group — ${groupModalCourse?.course_code || ""}`}
        onClose={() => setGroupModalCourse(null)}
      >
        {groupModalCourse && (
          <>
            <div style={{ display: "flex", gap: 8 }}>
              <select
                className="field-select"
                value={enrollStudentId}
                onChange={(e) => setEnrollStudentId(e.target.value)}
              >
                <option value="">Select student to enroll...</option>
                {availableStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.academic_year})
                  </option>
                ))}
              </select>
              <button
                className="button primary"
                disabled={!enrollStudentId || enrollMutation.isPending}
                onClick={() =>
                  enrollMutation.mutate({
                    courseId: groupModalCourse.id,
                    studentId: enrollStudentId,
                  })
                }
              >
                <UserPlus size={15} /> Enroll
              </button>
            </div>
            <div className="surface" style={{ padding: 12 }}>
              <strong style={{ fontSize: 12 }}>
                Enrolled members ({currentGroupMembers.length})
              </strong>
              {currentGroupMembers.length === 0 ? (
                <p style={{ fontSize: 11, color: "var(--text-2)", marginTop: 8 }}>
                  No students enrolled in this course group yet.
                </p>
              ) : (
                currentGroupMembers.map((m) => (
                  <div className="activity-row" key={m.id}>
                    <div style={{ flex: 1 }}>
                      <strong>{m.student?.full_name || m.student_id}</strong>
                      <small>{m.student?.academic_year || "Student"}</small>
                    </div>
                    <button
                      className="button danger small"
                      onClick={() => removeEnrollMutation.mutate(m.id)}
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </PortalModal>

      <PortalModal
        open={Boolean(deleteCourseTarget)}
        title="Delete NPTEL course"
        onClose={() => setDeleteCourseTarget(null)}
        footer={
          deleteCourseTarget && (
            <>
              <button className="button secondary" onClick={() => setDeleteCourseTarget(null)}>
                Cancel
              </button>
              <button
                className="button danger"
                disabled={deleteCourseMutation.isPending}
                onClick={() => deleteCourseMutation.mutate(deleteCourseTarget.id)}
              >
                {deleteCourseMutation.isPending ? "Deleting..." : "Confirm delete"}
              </button>
            </>
          )
        }
      >
        <p style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.6 }}>
          Delete{" "}
          <strong>
            {deleteCourseTarget?.course_code}: {deleteCourseTarget?.course_name}
          </strong>{" "}
          and all associated enrollments and reminders?
        </p>
      </PortalModal>

      <PortalModal
        open={Boolean(deleteReminderTarget)}
        title="Delete NPTEL reminder"
        onClose={() => setDeleteReminderTarget(null)}
        footer={
          deleteReminderTarget && (
            <>
              <button className="button secondary" onClick={() => setDeleteReminderTarget(null)}>
                Cancel
              </button>
              <button
                className="button danger"
                disabled={deleteReminderMutation.isPending}
                onClick={() => deleteReminderMutation.mutate(deleteReminderTarget.id)}
              >
                {deleteReminderMutation.isPending ? "Deleting..." : "Confirm delete"}
              </button>
            </>
          )
        }
      >
        <p style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.6 }}>
          Remove reminder <strong>{deleteReminderTarget?.title}</strong>?
        </p>
      </PortalModal>
    </div>
  );
}
