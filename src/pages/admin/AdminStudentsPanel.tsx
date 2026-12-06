import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, Trash2, UserCheck, UserX } from "lucide-react";
import { useMemo, useState } from "react";
import { LoadingSkeleton } from "../../components/LoadingSkeleton";
import { usePortalToast } from "../../components/PageHeader";
import { PortalModal } from "../../components/PortalModal";
import { portalApi } from "../../lib/api/portalApi";
import {
  ACADEMIC_YEARS,
  type AcademicProgram,
  type AcademicYear,
  type Profile,
  type StudentInvitation,
} from "../../lib/types";
import { inferProgramFromYear, inviteStudentSchema } from "../../lib/validation";

export function AdminStudentsPanel() {
  const toast = usePortalToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [programFilter, setProgramFilter] = useState<"all" | AcademicProgram>("all");
  const [yearFilter, setYearFilter] = useState<"all" | AcademicYear>("all");

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    full_name: "",
    email: "",
    student_id: "",
    academic_program: "UG" as AcademicProgram,
    academic_year: "UG 1st Year" as AcademicYear,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Profile | null>(null);
  const [editingStudent, setEditingStudent] = useState<Profile | null>(null);
  const [editYear, setEditYear] = useState<AcademicYear>("UG 1st Year");
  const [editStudentId, setEditStudentId] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<StudentInvitation | null>(null);

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ["admin-profiles"],
    queryFn: () => portalApi.listProfiles(),
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ["admin-invitations"],
    queryFn: () => portalApi.listInvitations(),
  });

  const inviteMutation = useMutation({
    mutationFn: () => portalApi.inviteStudent(inviteForm),
    onSuccess: async (inv) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-invitations"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setInviteOpen(false);
      setInviteForm({
        full_name: "",
        email: "",
        student_id: "",
        academic_program: "UG",
        academic_year: "UG 1st Year",
      });
      toast(`Invitation issued for ${inv.email}`);
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Invitation failed."),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      portalApi.setStudentActiveStatus(id, isActive),
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-profiles"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setConfirmTarget(null);
      toast(`${updated.full_name} ${updated.is_active ? "activated" : "deactivated"}`);
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Action failed"),
  });

  const updateAssignmentMutation = useMutation({
    mutationFn: () => {
      if (!editingStudent) throw new Error("No student selected.");
      return portalApi.updateStudentAcademicAssignment(editingStudent.id, {
        academic_program: inferProgramFromYear(editYear),
        academic_year: editYear,
        student_id: editStudentId.trim() || null,
      });
    },
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ["admin-profiles"] });
      setEditingStudent(null);
      toast(`Updated academic assignment for ${updated.full_name}`);
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Failed to update student"),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => portalApi.revokeInvitation(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-invitations"] });
      setRevokeTarget(null);
      toast("Invitation revoked");
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Failed to revoke invitation"),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles.filter((p) => {
      if (programFilter !== "all" && p.academic_program !== programFilter) return false;
      if (yearFilter !== "all" && p.academic_year !== yearFilter) return false;
      if (q && !`${p.full_name} ${p.email} ${p.student_id || ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [profiles, programFilter, yearFilter, search]);

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = inviteStudentSchema.safeParse(inviteForm);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || "Check student details.");
      return;
    }
    inviteMutation.mutate();
  };

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading student directory" />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="surface management-panel">
        <div className="management-tools" style={{ flexWrap: "wrap" }}>
          <label className="search-input">
            <Search size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or student ID"
            />
          </label>
          <select
            className="filter-select"
            aria-label="Filter by programme"
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value as "all" | AcademicProgram)}
          >
            <option value="all">All programmes</option>
            <option value="UG">UG</option>
            <option value="PG">PG</option>
          </select>
          <select
            className="filter-select"
            aria-label="Filter by year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value as "all" | AcademicYear)}
          >
            <option value="all">All years</option>
            {ACADEMIC_YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            className="button primary"
            onClick={() => {
              setFormError(null);
              setInviteOpen(true);
            }}
          >
            <Plus size={16} /> Invite student
          </button>
        </div>

        <div className="data-table">
          <div className="data-row admin-5col head">
            <span>Student</span>
            <span>Programme &amp; Year</span>
            <span>Role</span>
            <span>Status</span>
            <span style={{ textAlign: "right" }}>Action</span>
          </div>
          {filtered.map((student) => (
            <div className="data-row admin-5col" key={student.id}>
              <span>
                <strong>{student.full_name}</strong>
                <div style={{ fontSize: 10, color: "var(--text-3)" }}>
                  {student.email}
                  {student.student_id ? ` · ${student.student_id}` : ""}
                </div>
              </span>
              <span>
                {student.academic_program} · {student.academic_year}
              </span>
              <span>
                <span className={`status-pill ${student.role === "admin" ? "blue" : "neutral"}`}>
                  {student.role}
                </span>
              </span>
              <span>
                <span className={`status-pill ${student.is_active ? "green" : "red"}`}>
                  {student.is_active ? "Active" : "Inactive"}
                </span>
              </span>
              <div className="row-actions">
                {student.role === "student" && (
                  <>
                    <button
                      className="button secondary small"
                      aria-label={`Edit ${student.full_name}`}
                      onClick={() => {
                        setEditingStudent(student);
                        setEditYear(student.academic_year);
                        setEditStudentId(student.student_id || "");
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      className={`button small ${student.is_active ? "danger" : "secondary"}`}
                      onClick={() => setConfirmTarget(student)}
                    >
                      {student.is_active ? <UserX size={13} /> : <UserCheck size={13} />}
                      <span>{student.is_active ? "Deactivate" : "Activate"}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="surface management-panel">
        <div className="management-tools">
          <strong style={{ fontSize: 13 }}>
            Pending &amp; recent student invitations ({invitations.length})
          </strong>
        </div>
        <div className="data-table">
          <div className="data-row admin-5col head">
            <span>Invitee</span>
            <span>Assignment</span>
            <span>Token</span>
            <span>Status</span>
            <span style={{ textAlign: "right" }}>Expires / Action</span>
          </div>
          {invitations.map((inv) => (
            <div className="data-row admin-5col" key={inv.id}>
              <span>
                <strong>{inv.full_name}</strong>
                <div style={{ fontSize: 10, color: "var(--text-3)" }}>{inv.email}</div>
              </span>
              <span>{inv.academic_year}</span>
              <span>
                {inv.invite_token ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <code style={{ fontSize: 10 }} aria-label="Masked invitation token">
                      {`${inv.invite_token.slice(0, 5)}••••••`}
                    </code>
                    {inv.status === "pending" && (
                      <button
                        type="button"
                        className="button secondary small"
                        aria-label={`Copy invite token for ${inv.email}`}
                        onClick={() => {
                          void navigator.clipboard?.writeText(inv.invite_token);
                          toast(`Copied activation token for ${inv.email}`);
                        }}
                      >
                        Copy
                      </button>
                    )}
                  </span>
                ) : (
                  <span style={{ fontSize: 10, color: "var(--text-3)" }}>Sent via email</span>
                )}
              </span>
              <span>
                <span
                  className={`status-pill ${
                    inv.status === "accepted" ? "green" : inv.status === "revoked" ? "red" : "amber"
                  }`}
                >
                  {inv.status}
                </span>
              </span>
              <div className="row-actions">
                <span style={{ fontSize: 10, color: "var(--text-3)" }}>
                  {new Date(inv.expires_at).toLocaleDateString("en-IN")}
                </span>
                {inv.status === "pending" && (
                  <button
                    className="button danger small"
                    aria-label={`Revoke invitation for ${inv.email}`}
                    onClick={() => setRevokeTarget(inv)}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <PortalModal
        open={inviteOpen}
        title="Invite Chemistry Department student"
        onClose={() => setInviteOpen(false)}
        footer={
          <>
            <button className="button secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </button>
            <button
              className="button primary"
              form="invite-student-form"
              type="submit"
              disabled={inviteMutation.isPending}
            >
              {inviteMutation.isPending ? "Issuing invite..." : "Send invitation"}
            </button>
          </>
        }
      >
        <form id="invite-student-form" className="auth-form" onSubmit={handleInviteSubmit}>
          {formError && <div className="alert-banner error">{formError}</div>}
          <label className="field-label">
            <span>Full name</span>
            <input
              className="field-input"
              required
              value={inviteForm.full_name}
              onChange={(e) => setInviteForm({ ...inviteForm, full_name: e.target.value })}
              placeholder="e.g. Ananya Verma"
            />
          </label>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Institutional email</span>
              <input
                className="field-input"
                type="email"
                required
                value={inviteForm.email}
                onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                placeholder="student@chemistry.edu"
              />
            </label>
            <label className="field-label">
              <span>Student ID (optional)</span>
              <input
                className="field-input"
                value={inviteForm.student_id}
                onChange={(e) => setInviteForm({ ...inviteForm, student_id: e.target.value })}
                placeholder="CHEM-2026-042"
              />
            </label>
          </div>
          <label className="field-label">
            <span>Academic year</span>
            <select
              className="field-select"
              value={inviteForm.academic_year}
              onChange={(e) => {
                const yr = e.target.value as AcademicYear;
                setInviteForm({
                  ...inviteForm,
                  academic_year: yr,
                  academic_program: inferProgramFromYear(yr),
                });
              }}
            >
              {ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        </form>
      </PortalModal>

      <PortalModal
        open={Boolean(confirmTarget)}
        title={confirmTarget?.is_active ? "Deactivate student account" : "Activate student account"}
        onClose={() => setConfirmTarget(null)}
        footer={
          confirmTarget && (
            <>
              <button className="button secondary" onClick={() => setConfirmTarget(null)}>
                Cancel
              </button>
              <button
                className={`button ${confirmTarget.is_active ? "danger" : "primary"}`}
                disabled={toggleStatusMutation.isPending}
                onClick={() =>
                  toggleStatusMutation.mutate({
                    id: confirmTarget.id,
                    isActive: !confirmTarget.is_active,
                  })
                }
              >
                {confirmTarget.is_active ? "Confirm deactivate" : "Confirm activate"}
              </button>
            </>
          )
        }
      >
        <p style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.6 }}>
          {confirmTarget?.is_active
            ? `Deactivating ${confirmTarget.full_name} immediately revokes portal access until reactivated by an administrator.`
            : `Reactivating ${confirmTarget?.full_name} restores student access to Chemistry Department materials.`}
        </p>
      </PortalModal>

      <PortalModal
        open={Boolean(editingStudent)}
        title={`Edit assignment — ${editingStudent?.full_name || ""}`}
        onClose={() => setEditingStudent(null)}
        footer={
          editingStudent && (
            <>
              <button className="button secondary" onClick={() => setEditingStudent(null)}>
                Cancel
              </button>
              <button
                className="button primary"
                form="edit-student-assignment-form"
                type="submit"
                disabled={updateAssignmentMutation.isPending}
              >
                {updateAssignmentMutation.isPending ? "Saving..." : "Save assignment"}
              </button>
            </>
          )
        }
      >
        <form
          id="edit-student-assignment-form"
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            updateAssignmentMutation.mutate();
          }}
        >
          <label className="field-label">
            <span>Academic year (automatically sets UG/PG programme)</span>
            <select
              className="field-select"
              value={editYear}
              onChange={(e) => setEditYear(e.target.value as AcademicYear)}
            >
              {ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label">
            <span>Student ID</span>
            <input
              className="field-input"
              value={editStudentId}
              onChange={(e) => setEditStudentId(e.target.value)}
              placeholder="CHEM-2026-042"
            />
          </label>
        </form>
      </PortalModal>

      <PortalModal
        open={Boolean(revokeTarget)}
        title="Revoke pending invitation"
        onClose={() => setRevokeTarget(null)}
        footer={
          revokeTarget && (
            <>
              <button className="button secondary" onClick={() => setRevokeTarget(null)}>
                Cancel
              </button>
              <button
                className="button danger"
                disabled={revokeMutation.isPending}
                onClick={() => revokeMutation.mutate(revokeTarget.id)}
              >
                {revokeMutation.isPending ? "Revoking..." : "Revoke invitation"}
              </button>
            </>
          )
        }
      >
        <p style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.6 }}>
          Revoke the pending portal invitation for <strong>{revokeTarget?.email}</strong>? Its
          activation token will immediately stop working.
        </p>
      </PortalModal>
    </div>
  );
}
