import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { LoadingSkeleton } from "../../components/LoadingSkeleton";
import { usePortalToast } from "../../components/PageHeader";
import { PortalModal } from "../../components/PortalModal";
import { portalApi } from "../../lib/api/portalApi";
import type { Announcement, AnnouncementPriority } from "../../lib/types";
import { announcementSchema, formatDisplayDate } from "../../lib/validation";

export function AdminAnnouncementsPanel() {
  const toast = usePortalToast();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Academic");
  const [priority, setPriority] = useState<AnnouncementPriority>("normal");
  const [publishedAt, setPublishedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [expiresAt, setExpiresAt] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [attachment, setAttachment] = useState<File | null>(null);

  const { data: announcements = [], isLoading } = useQuery({
    queryKey: ["announcements", true],
    queryFn: () => portalApi.listAnnouncements(true),
  });

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setDescription("");
    setCategory("Academic");
    setPriority("normal");
    setPublishedAt(new Date().toISOString().slice(0, 16));
    setExpiresAt("");
    setIsPublished(true);
    setAttachment(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: Announcement) => {
    setEditing(item);
    setTitle(item.title);
    setDescription(item.description);
    setCategory(item.category);
    setPriority(item.priority);
    setPublishedAt(item.published_at.slice(0, 16));
    setExpiresAt(item.expires_at ? item.expires_at.slice(0, 16) : "");
    setIsPublished(item.is_published);
    setAttachment(null);
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsed = announcementSchema.safeParse({
        title,
        description,
        category,
        priority,
        published_at: new Date(publishedAt).toISOString(),
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        is_published: isPublished,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || "Invalid announcement.");
      }
      return portalApi.saveAnnouncement(
        {
          ...parsed.data,
          expires_at: parsed.data.expires_at || null,
        },
        editing?.id,
        attachment || undefined,
      );
    },
    onSuccess: async (saved) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["announcements"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      setModalOpen(false);
      toast(`${editing ? "Updated" : "Published"} announcement: ${saved.title}`);
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Failed to save announcement."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => portalApi.deleteAnnouncement(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["announcements"] });
      setDeleteTarget(null);
      toast("Announcement deleted");
    },
  });

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading announcements" />;

  return (
    <>
      <section className="surface management-panel">
        <div className="management-tools">
          <strong style={{ fontSize: 13, flex: 1 }}>
            Department Announcements ({announcements.length})
          </strong>
          <button className="button primary" onClick={openCreate}>
            <Plus size={16} /> Publish announcement
          </button>
        </div>

        <div className="data-table">
          <div className="data-row admin-5col head">
            <span>Title</span>
            <span>Category</span>
            <span>Priority</span>
            <span>Status</span>
            <span style={{ textAlign: "right" }}>Actions</span>
          </div>
          {announcements.map((item) => (
            <div className="data-row admin-5col" key={item.id}>
              <span>
                <strong>{item.title}</strong>
                <div style={{ fontSize: 10, color: "var(--text-3)" }}>
                  Published {formatDisplayDate(item.published_at)}
                </div>
              </span>
              <span>{item.category}</span>
              <span>
                <span
                  className={`status-pill ${
                    item.priority === "urgent"
                      ? "red"
                      : item.priority === "important"
                        ? "amber"
                        : "neutral"
                  }`}
                >
                  {item.priority}
                </span>
              </span>
              <span>
                <span className={`status-pill ${item.is_published ? "green" : "neutral"}`}>
                  {item.is_published ? "Published" : "Archived"}
                </span>
              </span>
              <div className="row-actions">
                <button className="button secondary small" onClick={() => openEdit(item)}>
                  <Pencil size={13} />
                </button>
                <button
                  className="button danger small"
                  aria-label={`Delete ${item.title}`}
                  onClick={() => setDeleteTarget(item)}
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
        title={editing ? "Edit announcement" : "Publish announcement"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button className="button secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button
              className="button primary"
              form="announcement-form"
              type="submit"
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Saving..." : "Save announcement"}
            </button>
          </>
        }
      >
        <form
          id="announcement-form"
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            saveMutation.mutate();
          }}
        >
          {formError && <div className="alert-banner error">{formError}</div>}
          <label className="field-label">
            <span>Title</span>
            <input
              className="field-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="field-label">
            <span>Message</span>
            <textarea
              className="field-textarea"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Category</span>
              <select
                className="field-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="Academic">Academic</option>
                <option value="Department">Department</option>
                <option value="Laboratory">Laboratory</option>
                <option value="NPTEL">NPTEL</option>
                <option value="Internship">Internship</option>
              </select>
            </label>
            <label className="field-label">
              <span>Priority</span>
              <select
                className="field-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
              >
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </select>
            </label>
          </div>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Publish date</span>
              <input
                className="field-input"
                type="datetime-local"
                required
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>Expiry date (optional)</span>
              <input
                className="field-input"
                type="datetime-local"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </label>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
            />
            <span>Published (visible to students)</span>
          </label>
          <label className="field-label">
            <span>Attachment (PDF / PNG / JPEG, optional)</span>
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
        title="Delete announcement"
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
          Delete announcement <strong>{deleteTarget?.title}</strong>?
        </p>
      </PortalModal>
    </>
  );
}
