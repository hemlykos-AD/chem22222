import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Search, Trash2, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { LoadingSkeleton } from "../../components/LoadingSkeleton";
import { usePortalToast } from "../../components/PageHeader";
import { PortalModal } from "../../components/PortalModal";
import { portalApi } from "../../lib/api/portalApi";
import {
  ACADEMIC_YEARS,
  CHEMISTRY_SUBJECTS,
  SEMESTERS,
  type AcademicFile,
  type AcademicYear,
  type FileCategory,
} from "../../lib/types";
import {
  academicFileSchema,
  formatDisplayDate,
  formatFileSize,
  inferProgramFromYear,
} from "../../lib/validation";

export function AdminRepositoryPanel() {
  const toast = usePortalToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicFile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AcademicFile | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<FileCategory>("study_note");
  const [academicYear, setAcademicYear] = useState<AcademicYear>("UG 3rd Year");
  const [semester, setSemester] = useState("Semester V");
  const [subject, setSubject] = useState("Organic Chemistry");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const { data: files = [], isLoading } = useQuery({
    queryKey: ["academic-files"],
    queryFn: () => portalApi.listAcademicFiles(),
  });

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setDescription("");
    setCategory("study_note");
    setAcademicYear("UG 3rd Year");
    setSemester("Semester V");
    setSubject("Organic Chemistry");
    setSelectedFile(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (doc: AcademicFile) => {
    setEditing(doc);
    setTitle(doc.title);
    setDescription(doc.description);
    setCategory(doc.category);
    setAcademicYear(doc.academic_year);
    setSemester(doc.semester);
    setSubject(doc.subject);
    setSelectedFile(null);
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const program = inferProgramFromYear(academicYear);
      const parsed = academicFileSchema.safeParse({
        title,
        description,
        category,
        program,
        academic_year: academicYear,
        semester,
        subject,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || "Invalid document metadata.");
      }

      if (editing) {
        return portalApi.updateAcademicFile(editing.id, parsed.data, selectedFile || undefined);
      }
      if (!selectedFile) {
        throw new Error("Please select a PDF file to upload.");
      }
      return portalApi.uploadAcademicFile({ ...parsed.data, file: selectedFile });
    },
    onSuccess: async (saved) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["academic-files"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setModalOpen(false);
      toast(`${editing ? "Updated" : "Uploaded"} ${saved.title}`);
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Upload failed."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => portalApi.deleteAcademicFile(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["academic-files"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setDeleteTarget(null);
      toast("Document deleted from repository and storage");
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Delete failed"),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((f) =>
      q ? `${f.title} ${f.subject} ${f.academic_year}`.toLowerCase().includes(q) : true,
    );
  }, [files, search]);

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading repository records" />;

  return (
    <>
      <section className="surface management-panel">
        <div className="management-tools">
          <label className="search-input">
            <Search size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search uploaded PDFs"
            />
          </label>
          <button className="button primary" onClick={openCreate}>
            <Upload size={16} /> Upload PDF
          </button>
        </div>
        <div className="data-table">
          <div className="data-row admin-5col head">
            <span>Document</span>
            <span>Category</span>
            <span>Programme &amp; Year</span>
            <span>Size / Date</span>
            <span style={{ textAlign: "right" }}>Actions</span>
          </div>
          {filtered.map((doc) => (
            <div className="data-row admin-5col" key={doc.id}>
              <span>
                <strong>{doc.title}</strong>
                <div style={{ fontSize: 10, color: "var(--text-3)" }}>
                  {doc.subject} · {doc.semester}
                </div>
              </span>
              <span>
                {doc.category === "previous_year_question" ? "Question Paper" : "Study Note"}
              </span>
              <span>{doc.academic_year}</span>
              <span>
                {formatFileSize(doc.file_size)} · {formatDisplayDate(doc.created_at)}
              </span>
              <div className="row-actions">
                <button
                  className="button secondary small"
                  aria-label={`Edit ${doc.title}`}
                  onClick={() => openEdit(doc)}
                >
                  <Pencil size={13} />
                </button>
                <button
                  className="button danger small"
                  aria-label={`Delete ${doc.title}`}
                  onClick={() => setDeleteTarget(doc)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <PortalModal
        open={modalOpen}
        title={editing ? "Edit academic resource" : "Upload PDF resource"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button className="button secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button
              className="button primary"
              form="repo-upload-form"
              type="submit"
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Saving..." : editing ? "Save changes" : "Upload PDF"}
            </button>
          </>
        }
      >
        <form
          id="repo-upload-form"
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            saveMutation.mutate();
          }}
        >
          {formError && <div className="alert-banner error">{formError}</div>}
          <label className="field-label">
            <span>Document title</span>
            <input
              className="field-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Organic Spectroscopy — End Semester 2025"
            />
          </label>
          <label className="field-label">
            <span>Description</span>
            <textarea
              className="field-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Topics covered, exam cycle, or reference notes"
            />
          </label>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Category</span>
              <select
                className="field-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as FileCategory)}
              >
                <option value="previous_year_question">Previous Year Questions</option>
                <option value="study_note">Notes (PDFs)</option>
              </select>
            </label>
            <label className="field-label">
              <span>Programme &amp; Academic Year</span>
              <select
                className="field-select"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value as AcademicYear)}
              >
                {ACADEMIC_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Semester</span>
              <select
                className="field-select"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
              >
                {SEMESTERS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              <span>Subject</span>
              <select
                className="field-select"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                {CHEMISTRY_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field-label">
            <span>
              {editing ? "Replace PDF file (optional, max 25 MB)" : "PDF file (max 25 MB)"}
            </span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            />
          </label>
        </form>
      </PortalModal>

      <PortalModal
        open={Boolean(deleteTarget)}
        title="Delete repository document"
        onClose={() => setDeleteTarget(null)}
        footer={
          deleteTarget && (
            <>
              <button className="button secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button
                className="button danger"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
              >
                {deleteMutation.isPending ? "Deleting..." : "Confirm delete"}
              </button>
            </>
          )
        }
      >
        <p style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.6 }}>
          Permanently remove <strong>{deleteTarget?.title}</strong> and its stored PDF object? This
          action cannot be undone.
        </p>
      </PortalModal>
    </>
  );
}
