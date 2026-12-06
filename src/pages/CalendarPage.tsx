import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, Download, MapPin, Paperclip } from "lucide-react";
import { useMemo, useState } from "react";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { PageHeader, usePortalToast } from "../components/PageHeader";
import { PortalModal } from "../components/PortalModal";
import { portalApi, triggerBlobDownload } from "../lib/api/portalApi";
import type { CalendarEvent } from "../lib/types";
import { formatDisplayDate, formatDisplayDateTime, generateIcsContent } from "../lib/validation";

type CalendarView = "Month" | "Week" | "Agenda";

function eventTone(ev: CalendarEvent): "red" | "blue" | "green" | "amber" | "violet" {
  const t = ev.event_type.toLowerCase();
  if (t.includes("exam")) return "red";
  if (t.includes("holiday")) return "amber";
  if (t.includes("workshop")) return "violet";
  if (t.includes("nptel")) return "blue";
  return ev.source === "college" ? "blue" : "green";
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function eventOccursOnDay(ev: CalendarEvent, day: Date): boolean {
  const start = new Date(ev.start_datetime);
  const end = new Date(ev.end_datetime);
  const targetMidnight = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const startMidnight = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const endMidnight = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
  return targetMidnight >= startMidnight && targetMidnight <= endMidnight;
}

export function CalendarPage() {
  const toast = usePortalToast();
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [view, setView] = useState<CalendarView>("Month");
  const [sourceFilter, setSourceFilter] = useState<"all" | "college" | "chemistry_department">(
    "all",
  );
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const {
    data: events = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["calendar-events", false],
    queryFn: () => portalApi.listCalendarEvents(false),
  });

  const categories = useMemo(
    () => ["all", ...Array.from(new Set(events.map((e) => e.event_type)))],
    [events],
  );

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (sourceFilter !== "all" && ev.source !== sourceFilter) return false;
      if (categoryFilter !== "all" && ev.event_type !== categoryFilter) return false;
      return true;
    });
  }, [events, sourceFilter, categoryFilter]);

  const monthStart = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
  const daysInMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 0).getDate();
  const firstDayOffset = monthStart.getDay();
  const gridCells = firstDayOffset + daysInMonth > 35 ? 42 : 35;
  const gridStart = new Date(monthStart);
  gridStart.setDate(monthStart.getDate() - firstDayOffset);

  const monthDays = Array.from({ length: gridCells }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });

  const weekStart = new Date(cursorDate);
  weekStart.setDate(cursorDate.getDate() - cursorDate.getDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d;
  });

  const shiftPeriod = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (view === "Week") next.setDate(next.getDate() + dir * 7);
    else next.setMonth(next.getMonth() + dir);
    setCursorDate(next);
  };

  const handleExportIcs = (list: CalendarEvent[], filename: string) => {
    if (list.length === 0) {
      toast("No events to export");
      return;
    }
    const content = generateIcsContent(list);
    triggerBlobDownload(new Blob([content], { type: "text/calendar;charset=utf-8" }), filename);
    toast(`Exported ${list.length} event${list.length === 1 ? "" : "s"} as ICS`);
  };

  const handleDownloadAttachment = async (ev: CalendarEvent) => {
    if (!ev.attachment_path) return;
    try {
      await portalApi.downloadBucketAttachment(
        "calendar-attachments",
        ev.attachment_path,
        ev.title,
      );
      toast("Calendar attachment downloaded");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to download attachment");
    }
  };

  const today = new Date();
  const upcoming = filteredEvents
    .filter((e) => new Date(e.end_datetime).getTime() >= Date.now() - 86_400_000)
    .slice(0, 6);

  return (
    <>
      <PageHeader
        title="Chemistry Calendar"
        description="Combined academic schedule integrating College Calendar dates and Chemistry Department events."
        action={
          <button
            className="button secondary"
            onClick={() => handleExportIcs(filteredEvents, "chemistry-calendar.ics")}
          >
            <Download size={16} /> Export ICS
          </button>
        }
      />

      <div className="calendar-toolbar">
        <div className="calendar-nav">
          <button className="button secondary today" onClick={() => setCursorDate(new Date())}>
            Today
          </button>
          <button
            className="icon-button"
            aria-label="Previous period"
            onClick={() => shiftPeriod(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <button className="icon-button" aria-label="Next period" onClick={() => shiftPeriod(1)}>
            <ChevronRight size={18} />
          </button>
          <h2>{cursorDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <select
            className="filter-select"
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as "all" | "college" | "chemistry_department")
            }
          >
            <option value="all">All sources</option>
            <option value="chemistry_department">Chemistry Department</option>
            <option value="college">College Calendar</option>
          </select>

          <select
            className="filter-select"
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === "all" ? "All categories" : c}
              </option>
            ))}
          </select>

          <div className="segmented" role="tablist" aria-label="Calendar view">
            {(["Month", "Week", "Agenda"] as CalendarView[]).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                className={view === v ? "active" : ""}
                onClick={() => setView(v)}
              >
                <span>{v}</span>
                {view === v && <i />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} label="Loading academic calendar" />
      ) : isError ? (
        <div className="alert-banner error">
          <span>{error instanceof Error ? error.message : "Failed to load calendar events."}</span>
        </div>
      ) : (
        <div className="calendar-layout">
          <div className="surface calendar-panel">
            {view === "Month" && (
              <>
                <div className="calendar-week">
                  {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((day) => (
                    <span key={day}>{day}</span>
                  ))}
                </div>
                <div className="calendar-grid">
                  {monthDays.map((day) => {
                    const dayEvents = filteredEvents.filter((ev) => eventOccursOnDay(ev, day));
                    const inMonth = day.getMonth() === cursorDate.getMonth();
                    const isToday = sameDay(day, today);
                    return (
                      <div
                        className={`calendar-day ${inMonth ? "" : "muted"}`}
                        key={day.toISOString()}
                      >
                        <span className={`calendar-date ${isToday ? "today-date" : ""}`}>
                          {day.getDate()}
                        </span>
                        {dayEvents.map((ev) => (
                          <button
                            key={ev.id}
                            className={`calendar-event ${eventTone(ev)}`}
                            onClick={() => setSelectedEvent(ev)}
                          >
                            <i />
                            <span>
                              {ev.title}
                              {ev.source === "college" ? " · College" : ""}
                            </span>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {view === "Week" && (
              <div className="calendar-week-grid">
                {weekDays.map((day) => {
                  const dayEvents = filteredEvents.filter((ev) => eventOccursOnDay(ev, day));
                  return (
                    <div className="calendar-week-col" key={day.toISOString()}>
                      <header>
                        <strong>{day.toLocaleDateString("en-IN", { weekday: "short" })}</strong>
                        <span>{day.getDate()}</span>
                      </header>
                      {dayEvents.map((ev) => (
                        <button
                          key={ev.id}
                          className={`calendar-event ${eventTone(ev)}`}
                          onClick={() => setSelectedEvent(ev)}
                        >
                          <i />
                          <span>{ev.title}</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}

            {view === "Agenda" && (
              <div className="calendar-agenda">
                {filteredEvents.length === 0 ? (
                  <div className="empty-state">
                    <CalendarDays size={24} />
                    <h3>No calendar events match your filters</h3>
                  </div>
                ) : (
                  filteredEvents.map((ev) => (
                    <button
                      key={ev.id}
                      className="agenda-item"
                      onClick={() => setSelectedEvent(ev)}
                    >
                      <div className="date-tile">
                        <strong>
                          {String(new Date(ev.start_datetime).getDate()).padStart(2, "0")}
                        </strong>
                        <span>
                          {new Date(ev.start_datetime)
                            .toLocaleDateString("en-IN", { month: "short" })
                            .toUpperCase()}
                        </span>
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          <span className={`event-category ${eventTone(ev)}`}>{ev.event_type}</span>
                          <span className="status-pill neutral">
                            {ev.source === "college" ? "College Calendar" : "Chemistry Dept"}
                          </span>
                        </div>
                        <strong style={{ display: "block", marginTop: 4, fontSize: 13 }}>
                          {ev.title}
                        </strong>
                        <p style={{ marginTop: 3, color: "var(--text-2)", fontSize: 11 }}>
                          {ev.all_day
                            ? `${formatDisplayDate(ev.start_datetime)} (All day)`
                            : formatDisplayDateTime(ev.start_datetime)}
                          {ev.location ? ` · ${ev.location}` : ""}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <aside className="surface upcoming-panel">
            <div className="section-heading">
              <h2>Upcoming events</h2>
            </div>
            {upcoming.map((ev) => {
              const d = new Date(ev.start_datetime);
              return (
                <button
                  key={ev.id}
                  className="upcoming-event"
                  style={{ width: "100%", textAlign: "left" }}
                  onClick={() => setSelectedEvent(ev)}
                >
                  <div className="date-tile">
                    <strong>{String(d.getDate()).padStart(2, "0")}</strong>
                    <span>{d.toLocaleDateString("en-IN", { month: "short" }).toUpperCase()}</span>
                  </div>
                  <div>
                    <span className={`event-category ${eventTone(ev)}`}>
                      {ev.event_type} · {ev.source === "college" ? "College" : "Department"}
                    </span>
                    <strong>{ev.title}</strong>
                    <small>{ev.location || formatDisplayDate(ev.start_datetime)}</small>
                  </div>
                </button>
              );
            })}
            {upcoming.length === 0 && (
              <p style={{ color: "var(--text-2)", fontSize: 11 }}>No upcoming events.</p>
            )}
          </aside>
        </div>
      )}

      <PortalModal
        open={Boolean(selectedEvent)}
        title={selectedEvent?.title || "Event details"}
        onClose={() => setSelectedEvent(null)}
        footer={
          selectedEvent && (
            <>
              <button
                className="button secondary"
                onClick={() =>
                  handleExportIcs([selectedEvent], `event-${selectedEvent.id.slice(0, 8)}.ics`)
                }
              >
                <Download size={15} /> Export ICS
              </button>
              <button className="button primary" onClick={() => setSelectedEvent(null)}>
                Close
              </button>
            </>
          )
        }
      >
        {selectedEvent && (
          <>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span className="status-pill blue">{selectedEvent.event_type}</span>
              <span className="status-pill neutral">
                {selectedEvent.source === "college"
                  ? "Official College Calendar"
                  : "Chemistry Department"}
              </span>
            </div>
            <p style={{ color: "var(--text-2)", fontSize: 12, lineHeight: 1.6 }}>
              {selectedEvent.description || "No additional notes provided."}
            </p>
            <div style={{ display: "grid", gap: 8, fontSize: 11, color: "var(--text-2)" }}>
              <div>
                <CalendarDays
                  size={14}
                  style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }}
                />
                {selectedEvent.all_day
                  ? `${formatDisplayDate(selectedEvent.start_datetime)} (All day)`
                  : `${formatDisplayDateTime(selectedEvent.start_datetime)} — ${formatDisplayDateTime(selectedEvent.end_datetime)}`}
              </div>
              {selectedEvent.location && (
                <div>
                  <MapPin
                    size={14}
                    style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }}
                  />
                  {selectedEvent.location}
                </div>
              )}
            </div>
            {selectedEvent.attachment_path && (
              <button
                className="attachment"
                onClick={() => void handleDownloadAttachment(selectedEvent)}
              >
                <Paperclip size={16} />
                <span>
                  <strong>Download Calendar Attachment</strong>
                  <small>{selectedEvent.attachment_path.split("/").pop()}</small>
                </span>
                <Download size={15} />
              </button>
            )}
          </>
        )}
      </PortalModal>
    </>
  );
}
