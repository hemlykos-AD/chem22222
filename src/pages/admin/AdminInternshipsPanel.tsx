import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { LoadingSkeleton } from "../../components/LoadingSkeleton";
import { usePortalToast } from "../../components/PageHeader";
import { PortalModal } from "../../components/PortalModal";
import { portalApi } from "../../lib/api/portalApi";
import type { Internship, InternshipStatus } from "../../lib/types";
import { deriveInternshipPhase, formatDisplayDate, internshipSchema } from "../../lib/validation";

export function AdminInternshipsPanel() {
  const toast = usePortalToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Internship | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Internship | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [institution, setInstitution] = useState("");
  const [description, setDescription] = useState("");
  const [eligibility, setEligibility] = useState("UG 2nd & 3rd Year");
  const [programmeType, setProgrammeType] = useState("Research Internship");
  const [applicationUrl, setApplicationUrl] = useState("https://");
  const [applicationStart, setApplicationStart] = useState("");
  const [applicationDeadline, setApplicationDeadline] = useState("");
  const [location, setLocation] = useState("");
  const [duration, setDuration] = useState("8 weeks");
  const [stipend, setStipend] = useState("");
  const [featured, setFeatured] = useState(false);
  const [status, setStatus] = useState<InternshipStatus>("published");
  const [attachment, setAttachment] = useState<File | null>(null);

  const { data: internships = [], isLoading } = useQuery({
    queryKey: ["internships", true],
    queryFn: () => portalApi.listInternships(true),
  });

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setInstitution("");
    setDescription("");
    setEligibility("UG 2nd & 3rd Year");
    setProgrammeType("Research Internship");
    setApplicationUrl("https://");
    setApplicationStart(new Date().toISOString().slice(0, 10));
    setApplicationDeadline(new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10));
    setLocation("");
    setDuration("8 weeks");
    setStipend("");
    setFeatured(false);
    setStatus("published");
    setAttachment(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: Internship) => {
    setEditing(item);
    setTitle(item.title);
    setInstitution(item.institution);
    setDescription(item.description);
    setEligibility(item.eligibility);
    setProgrammeType(item.programme_type);
    setApplicationUrl(item.application_url);
    setApplicationStart(item.application_start || "");
    setApplicationDeadline(item.application_deadline.slice(0, 10));
    setLocation(item.location);
    setDuration(item.duration);
    setStipend(item.stipend);
    setFeatured(item.featured);
    setStatus(item.status);
    setAttachment(null);
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsed = internshipSchema.safeParse({
        title,
        institution,
        description,
        eligibility,
        programme_type: programmeType,
        application_url: applicationUrl,
        application_start: applicationStart || null,
        application_deadline: applicationDeadline,
        location,
        duration,
        stipend,
        featured,
        status,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || "Invalid internship details.");
      }
      return portalApi.saveInternship(
        {
          ...parsed.data,
          application_start: parsed.data.application_start || null,
        },
        editing?.id,
        attachment || undefined,
      );
    },
    onSuccess: async (saved) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["internships"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setModalOpen(false);
      toast(`${editing ? "Updated" : "Saved"} ${saved.title}`);
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Failed to save internship."),
  });

  const archiveMutation = useMutation({
    mutationFn: (item: Internship) =>
      portalApi.saveInternship(
        {
          title: item.title,
          institution: item.institution,
          description: item.description,
          eligibility: item.eligibility,
          programme_type: item.programme_type,
          application_url: item.application_url,
          application_start: item.application_start,
          application_deadline: item.application_deadline,
          location: item.location,
          duration: item.duration,
          stipend: item.stipend,
          featured: item.featured,
          status: "archived",
        },
        item.id,
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["internships"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      toast("Internship archived");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => portalApi.deleteInternship(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["internships"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setDeleteTarget(null);
      toast("Internship deleted");
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return internships.filter((i) =>
      q ? `${i.title} ${i.institution} ${i.eligibility}`.toLowerCase().includes(q) : true,
    );
  }, [internships, search]);

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading internship records" />;

  return (
    <>
      <section className="surface management-panel">
        <div className="management-tools">
          <label className="search-input">
            <Search size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search internships"
            />
          </label>
          <button className="button primary" onClick={openCreate}>
            <Plus size={16} /> New internship
          </button>
        </div>

        <div className="data-table">
          <div className="data-row admin-5col head">
            <span>Opportunity</span>
            <span>Institution</span>
            <span>Deadline</span>
            <span>Phase / Status</span>
            <span style={{ textAlign: "right" }}>Actions</span>
          </div>
          {filtered.map((item) => {
            const phase = deriveInternshipPhase(item);
            return (
              <div className="data-row admin-5col" key={item.id}>
                <span>
                  <strong>{item.title}</strong>
                  <div style={{ fontSize: 10, color: "var(--text-3)" }}>{item.eligibility}</div>
                </span>
                <span>{item.institution}</span>
                <span>{formatDisplayDate(item.application_deadline)}</span>
                <span>
                  <span
                    className={`status-pill ${
                      phase === "active"
                        ? "green"
                        : phase === "closing_soon"
                          ? "amber"
                          : phase === "expired"
                            ? "red"
                            : "neutral"
                    }`}
                  >
                    {phase.replace("_", " ")} ({item.status})
                  </span>
                </span>
                <div className="row-actions">
                  <button
                    className="button secondary small"
                    aria-label={`Edit ${item.title}`}
                    onClick={() => openEdit(item)}
                  >
                    <Pencil size={13} />
                  </button>
                  {item.status !== "archived" && (
                    <button
                      className="button secondary small"
                      aria-label={`Archive ${item.title}`}
                      onClick={() => archiveMutation.mutate(item)}
                    >
                      <Archive size={13} />
                    </button>
                  )}
                  <button
                    className="button danger small"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => setDeleteTarget(item)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <PortalModal
        open={modalOpen}
        title={editing ? "Edit internship opportunity" : "Create internship opportunity"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button className="button secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button
              className="button primary"
              form="internship-form"
              type="submit"
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Saving..." : "Save opportunity"}
            </button>
          </>
        }
      >
        <form
          id="internship-form"
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            saveMutation.mutate();
          }}
        >
          {formError && <div className="alert-banner error">{formError}</div>}
          <div className="field-grid-2">
            <label className="field-label">
              <span>Opportunity title</span>
              <input
                className="field-input"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Summer Research Fellowship"
              />
            </label>
            <label className="field-label">
              <span>Institution</span>
              <input
                className="field-input"
                required
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="IIT Madras"
              />
            </label>
          </div>
          <label className="field-label">
            <span>Description</span>
            <textarea
              className="field-textarea"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Eligibility</span>
              <input
                className="field-input"
                required
                value={eligibility}
                onChange={(e) => setEligibility(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>Programme type</span>
              <input
                className="field-input"
                required
                value={programmeType}
                onChange={(e) => setProgrammeType(e.target.value)}
              />
            </label>
          </div>
          <label className="field-label">
            <span>Application URL</span>
            <input
              className="field-input"
              type="url"
              required
              value={applicationUrl}
              onChange={(e) => setApplicationUrl(e.target.value)}
            />
          </label>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Application start date</span>
              <input
                className="field-input"
                type="date"
                value={applicationStart}
                onChange={(e) => setApplicationStart(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>Application deadline</span>
              <input
                className="field-input"
                type="date"
                required
                value={applicationDeadline}
                onChange={(e) => setApplicationDeadline(e.target.value)}
              />
            </label>
          </div>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Location</span>
              <input
                className="field-input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>Duration</span>
              <input
                className="field-input"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </label>
          </div>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Stipend</span>
              <input
                className="field-input"
                value={stipend}
                onChange={(e) => setStipend(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>Publication status</span>
              <select
                className="field-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as InternshipStatus)}
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </label>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
            />
            <span>Feature this opportunity on the Internships page</span>
          </label>
          <label className="field-label">
            <span>Brochure attachment (PDF / PNG / JPEG, optional)</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setAttachment(e.target.files?.[0] || null)}
            />
          </label>
        </form>
      </PortalModal>

      <PortalModal
        open={Boolean(deleteTarget)}
        title="Delete internship opportunity"
        onClose={() => setDeleteTarget(null)}
        footer={
          deleteTarget && (
            <>
              <button className="button secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button
                className="button danger"
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
              >
                Confirm delete
              </button>
            </>
          )
        }
      >
        <p style={{ fontSize: 12, color: "var(--text-2)" }}>
          Delete <strong>{deleteTarget?.title}</strong> permanently?
        </p>
      </PortalModal>
    </>
  );
}
