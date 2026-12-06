import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Check, Download, Megaphone, Paperclip, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { PageHeader, usePortalToast } from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { portalApi } from "../lib/api/portalApi";
import { formatDisplayDate, formatRelativeTime } from "../lib/validation";

export function AnnouncementsPage() {
  const { profile } = useAuth();
  const toast = usePortalToast();
  const queryClient = useQueryClient();
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [search, setSearch] = useState("");

  const {
    data: announcements = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["announcements", false],
    queryFn: () => portalApi.listAnnouncements(false),
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications", profile?.id],
    queryFn: () => portalApi.listNotifications(),
  });

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(announcements.map((a) => a.category)))],
    [announcements],
  );

  const notifBySource = useMemo(() => {
    const map = new Map<string, { id: string; read: boolean }>();
    for (const n of notifications) {
      map.set(n.source_id, { id: n.id, read: n.read });
    }
    return map;
  }, [notifications]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((item) => {
      if (categoryFilter !== "All" && item.category !== categoryFilter) return false;
      if (q && !`${item.title} ${item.description} ${item.category}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [announcements, categoryFilter, search]);

  const unreadCount = announcements.filter((a) => {
    const n = notifBySource.get(a.id);
    return n && !n.read;
  }).length;

  const markNoticeRead = async (announcementId: string) => {
    const n = notifBySource.get(announcementId);
    if (!n || n.read) return;
    await portalApi.markNotificationRead(n.id);
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    toast("Announcement marked as read");
  };

  const markAllRead = async () => {
    const ids = announcements
      .map((a) => notifBySource.get(a.id))
      .filter((n): n is { id: string; read: boolean } => Boolean(n && !n.read))
      .map((n) => n.id);
    if (ids.length === 0) return;
    await portalApi.markAllNotificationsRead(ids);
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    toast("All announcement notices marked as read");
  };

  return (
    <>
      <PageHeader
        title="Announcements"
        description="Department circulars, examination schedules, and important academic notices."
        action={
          <button
            className="button secondary"
            disabled={unreadCount === 0}
            onClick={() => void markAllRead()}
          >
            <Check size={16} /> Mark all read
          </button>
        }
      />

      <div className="pill-tabs" role="tablist" aria-label="Announcement categories">
        {categories.map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={categoryFilter === c}
            className={categoryFilter === c ? "active" : ""}
            onClick={() => setCategoryFilter(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="filterbar">
        <label className="search-input">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search announcements"
          />
        </label>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={3} label="Loading department announcements" />
      ) : isError ? (
        <div className="alert-banner error">
          <span>{error instanceof Error ? error.message : "Failed to load announcements."}</span>
        </div>
      ) : (
        <div className="announcement-layout">
          <div className="surface announcement-feed">
            {filtered.map((item) => {
              const notif = notifBySource.get(item.id);
              const isRead = notif ? notif.read : false;
              const symbolTone =
                item.priority === "urgent"
                  ? "amber"
                  : item.priority === "important"
                    ? "blue"
                    : "green";
              return (
                <div key={item.id} className={`announcement-card ${isRead ? "read" : ""}`}>
                  <span className={`announcement-symbol ${symbolTone}`}>
                    <Megaphone size={18} />
                  </span>
                  <div>
                    <div className="announcement-meta">
                      <span className="tag">{item.category}</span>
                      <time>{formatRelativeTime(item.published_at)}</time>
                      {item.priority !== "normal" && (
                        <i>{item.priority === "urgent" ? "Urgent" : "Important"}</i>
                      )}
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <small>
                      Published {formatDisplayDate(item.published_at)}
                      {item.expires_at
                        ? ` · Valid until ${formatDisplayDate(item.expires_at)}`
                        : ""}
                    </small>
                    <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                      {item.attachment_path && (
                        <button
                          className="button secondary small"
                          onClick={() =>
                            void portalApi
                              .downloadBucketAttachment(
                                "announcement-attachments",
                                item.attachment_path!,
                                item.title,
                              )
                              .then(() => toast("Circular downloaded"))
                          }
                        >
                          <Paperclip size={13} />
                          <span>Attachment</span>
                          <Download size={13} />
                        </button>
                      )}
                      {notif && !notif.read && (
                        <button
                          className="button secondary small"
                          onClick={() => void markNoticeRead(item.id)}
                        >
                          <Check size={13} /> Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="empty-state">
                <BellRing size={24} />
                <h3>No announcements found</h3>
                <p>No active circulars match your current filter.</p>
              </div>
            )}
          </div>

          <aside className="surface announcement-side">
            <h3>Notice summary</h3>
            <div className="mini-stat">
              <strong>{announcements.length}</strong>
              <span>Active notices</span>
            </div>
            <div className="mini-stat">
              <strong>{unreadCount}</strong>
              <span>Unread items</span>
            </div>
            <hr />
            <p>
              Official circulars are issued by Chemistry Department faculty and remain accessible
              until their expiry date.
            </p>
            <Link to="/settings">Manage notification preferences</Link>
          </aside>
        </div>
      )}
    </>
  );
}
