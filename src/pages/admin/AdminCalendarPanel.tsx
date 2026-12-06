import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FileUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { LoadingSkeleton } from "../../components/LoadingSkeleton";
import { usePortalToast } from "../../components/PageHeader";
import { PortalModal } from "../../components/PortalModal";
import { portalApi } from "../../lib/api/portalApi";
import type { CalendarEvent, EventSource } from "../../lib/types";
import { calendarEventSchema, formatDisplayDateTime } from "../../lib/validation";

interface StagedImportEvent {
  title: string;
  date: string;
  event_type: string;
  location: string;
  selected: boolean;
}

export function AdminCalendarPanel() {
  const toast = usePortalToast();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventType, setEventType] = useState("Department");
  const [source, setSource] = useState<EventSource>("chemistry_department");
  const [startDatetime, setStartDatetime] = useState("");
  const [endDatetime, setEndDatetime] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [location, setLocation] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);

  // Assisted college calendar import (human review before publishing)
  const [rawCalendarLines, setRawCalendarLines] = useState(
    "2026-12-18 | Winter Semester Practicals | Internal Exam | Chemistry Lab 1\n2026-12-25 | Winter Vacation Begins | Holiday | Main Campus",
  );
  const [stagedEvents, setStagedEvents] = useState<StagedImportEvent[]>([]);

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["calendar-events", true],
    queryFn: () => portalApi.listCalendarEvents(true),
  });

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setDescription("");
    setEventType("Department");
    setSource("chemistry_department");
    const base = new Date();
    setStartDatetime(base.toISOString().slice(0, 16));
    base.setHours(base.getHours() + 2);
    setEndDatetime(base.toISOString().slice(0, 16));
    setAllDay(false);
    setLocation("");
    setAttachment(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (ev: CalendarEvent) => {
    setEditing(ev);
    setTitle(ev.title);
    setDescription(ev.description);
    setEventType(ev.event_type);
    setSource(ev.source);
    setStartDatetime(ev.start_datetime.slice(0, 16));
    setEndDatetime(ev.end_datetime.slice(0, 16));
    setAllDay(ev.all_day);
    setLocation(ev.location);
    setAttachment(null);
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsed = calendarEventSchema.safeParse({
        title,
        description,
        event_type: eventType,
        start_datetime: new Date(startDatetime).toISOString(),
        end_datetime: new Date(endDatetime).toISOString(),
        all_day: allDay,
        source,
        location,
        is_published: true,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || "Invalid calendar event.");
      }
      return portalApi.saveCalendarEvent(parsed.data, editing?.id, attachment || undefined);
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      setModalOpen(false);
      toast(`${editing ? "Updated" : "Published"} event: ${saved.title}`);
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Failed to save event."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => portalApi.deleteCalendarEvent(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      setDeleteTarget(null);
      toast("Calendar event deleted");
    },
  });

  const parseImportPreview = () => {
    const parsed: StagedImportEvent[] = rawCalendarLines
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [date = "", evTitle = "", evType = "Academic", evLoc = "Main Campus"] = line
          .split("|")
          .map((part) => part.trim());
        return { date, title: evTitle, event_type: evType, location: evLoc, selected: true };
      })
      .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.title.length >= 2);
    setStagedEvents(parsed);
  };

  const publishStagedMutation = useMutation({
    mutationFn: async () => {
      const chosen = stagedEvents.filter((s) => s.selected);
      for (const item of chosen) {
        await portalApi.saveCalendarEvent({
          title: item.title,
          description: "Imported from reviewed College Calendar schedule.",
          event_type: item.event_type,
          start_datetime: new Date(`${item.date}T09:00:00`).toISOString(),
          end_datetime: new Date(`${item.date}T17:00:00`).toISOString(),
          all_day: true,
          source: "college",
          location: item.location,
          is_published: true,
        });
      }
      return chosen.length;
    },
    onSuccess: async (count) => {
      await queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      setImportOpen(false);
      setStagedEvents([]);
      toast(`Published ${count} reviewed college calendar events`);
    },
  });

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading calendar management" />;

  return (
    <>
      <section className="surface management-panel">
        <div className="management-tools">
          <strong style={{ fontSize: 13, flex: 1 }}>Calendar Events ({events.length})</strong>
          <button className="button secondary" onClick={() => setImportOpen(true)}>
            <FileUp size={16} /> Assisted College Import
          </button>
          <button className="button primary" onClick={openCreate}>
            <Plus size={16} /> Add event
          </button>
        </div>

        <div className="data-table">
          <div className="data-row admin-5col head">
            <span>Event</span>
            <span>Source</span>
            <span>Category</span>
            <span>Start</span>
            <span style={{ textAlign: "right" }}>Actions</span>
          </div>
          {events.map((ev) => (
            <div className="data-row admin-5col" key={ev.id}>
              <span>
                <strong>{ev.title}</strong>
                <div style={{ fontSize: 10, color: "var(--text-3)" }}>
                  {ev.location || "Department"}
                </div>
              </span>
              <span>{ev.source === "college" ? "College Calendar" : "Chemistry Dept"}</span>
              <span>{ev.event_type}</span>
              <span>{formatDisplayDateTime(ev.start_datetime)}</span>
              <div className="row-actions">
                <button className="button secondary small" onClick={() => openEdit(ev)}>
                  <Pencil size={13} />
                </button>
                <button
                  className="button danger small"
                  aria-label={`Delete ${ev.title}`}
                  onClick={() => setDeleteTarget(ev)}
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
        title={editing ? "Edit calendar event" : "Create calendar event"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button className="button secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button
              className="button primary"
              form="calendar-event-form"
              type="submit"
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Saving..." : "Save event"}
            </button>
          </>
        }
      >
        <form
          id="calendar-event-form"
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            saveMutation.mutate();
          }}
        >
          {formError && <div className="alert-banner error">{formError}</div>}
          <label className="field-label">
            <span>Event title</span>
            <input
              className="field-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Event source</span>
              <select
                className="field-select"
                value={source}
                onChange={(e) => setSource(e.target.value as EventSource)}
              >
                <option value="chemistry_department">Chemistry Department</option>
                <option value="college">Official College Calendar</option>
              </select>
            </label>
            <label className="field-label">
              <span>Category</span>
              <select
                className="field-select"
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
              >
                <option value="Department">Department</option>
                <option value="Internal Exam">Internal Exam</option>
                <option value="Semester Exam">Semester Exam</option>
                <option value="Seminar">Seminar</option>
                <option value="Workshop">Workshop</option>
                <option value="Holiday">Holiday</option>
                <option value="NPTEL">NPTEL</option>
              </select>
            </label>
          </div>
          <div className="field-grid-2">
            <label className="field-label">
              <span>Start date/time</span>
              <input
                className="field-input"
                type="datetime-local"
                required
                value={startDatetime}
                onChange={(e) => setStartDatetime(e.target.value)}
              />
            </label>
            <label className="field-label">
              <span>End date/time</span>
              <input
                className="field-input"
                type="datetime-local"
                required
                value={endDatetime}
                onChange={(e) => setEndDatetime(e.target.value)}
              />
            </label>
          </div>
          <label className="field-label">
            <span>Location</span>
            <input
              className="field-input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Chemistry Seminar Hall B"
            />
          </label>
          <label className="field-label">
            <span>Description</span>
            <textarea
              className="field-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
            <span>All-day event</span>
          </label>
          <label className="field-label">
            <span>Official Calendar PDF / ICS attachment (optional)</span>
            <input
              type="file"
              accept=".pdf,.ics"
              onChange={(e) => setAttachment(e.target.files?.[0] || null)}
            />
          </label>
        </form>
      </PortalModal>

      <PortalModal
        open={importOpen}
        title="Assisted College Calendar Import (Human Review)"
        onClose={() => setImportOpen(false)}
        footer={
          <>
            <button className="button secondary" onClick={() => setImportOpen(false)}>
              Close
            </button>
            {stagedEvents.length > 0 && (
              <button
                className="button primary"
                disabled={publishStagedMutation.isPending}
                onClick={() => publishStagedMutation.mutate()}
              >
                <Check size={15} /> Publish reviewed events
              </button>
            )}
          </>
        }
      >
        <p style={{ fontSize: 11, color: "var(--text-2)", lineHeight: 1.55 }}>
          Paste pipe-delimited calendar entries (
          <code>YYYY-MM-DD | Title | Category | Location</code>) from the official College Calendar
          PDF, review the extracted table, and publish only verified dates.
        </p>
        <textarea
          className="field-textarea"
          value={rawCalendarLines}
          onChange={(e) => setRawCalendarLines(e.target.value)}
        />
        <button className="button secondary" type="button" onClick={parseImportPreview}>
          Preview extracted events
        </button>
        {stagedEvents.length > 0 && (
          <div className="surface" style={{ padding: 10 }}>
            {stagedEvents.map((ev, idx) => (
              <label
                key={`${ev.date}-${ev.title}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 0",
                  fontSize: 11,
                }}
              >
                <input
                  type="checkbox"
                  checked={ev.selected}
                  onChange={(e) =>
                    setStagedEvents((curr) =>
                      curr.map((row, i) =>
                        i === idx ? { ...row, selected: e.target.checked } : row,
                      ),
                    )
                  }
                />
                <span>
                  <strong>{ev.date}</strong> — {ev.title} ({ev.event_type} · {ev.location})
                </span>
              </label>
            ))}
          </div>
        )}
      </PortalModal>

      <PortalModal
        open={Boolean(deleteTarget)}
        title="Delete calendar event"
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
          Delete calendar event <strong>{deleteTarget?.title}</strong>?
        </p>
      </PortalModal>
    </>
  );
}
