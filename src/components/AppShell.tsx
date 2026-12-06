import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  Bell,
  BellRing,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  Command,
  FileText,
  FlaskConical,
  GraduationCap,
  Laptop,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAuth } from "../contexts/AuthContext";
import { portalApi } from "../lib/api/portalApi";
import { navItems } from "../lib/data";
import { pageMotion, resultItemMotion, resultListMotion, springs } from "../lib/motion";
import { filterSearchResults, formatRelativeTime, getInitials } from "../lib/validation";
import { ErrorBoundary } from "./ErrorBoundary";

type ThemeMode = "light" | "dark" | "system";

const pageNames: Record<string, string> = {
  "/": "Dashboard",
  "/repository": "Academic Repository",
  "/internships": "Internship Opportunities",
  "/nptel": "Operation NPTEL",
  "/calendar": "Chemistry Calendar",
  "/announcements": "Announcements",
  "/settings": "Settings",
  "/admin": "Administration",
};

const resultIcons: Record<string, typeof FileText> = {
  "Question Papers": FileText,
  "Study Notes": BookOpen,
  Internships: BriefcaseBusiness,
  "NPTEL Courses": GraduationCap,
  Announcements: BellRing,
  "Calendar Events": CalendarDays,
};

const notificationIcons: Record<string, typeof FileText> = {
  Academic: GraduationCap,
  "Study Materials": BookOpen,
  NPTEL: FlaskConical,
  Internship: BriefcaseBusiness,
  Events: CalendarDays,
};

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="brand" aria-label="Chemistry Portal home">
      <span className="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      {!compact && (
        <span className="brand-copy">
          <strong>Chemistry</strong>
          <small>Academic Portal</small>
        </span>
      )}
    </Link>
  );
}

function SearchCommand({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile } = useAuth();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("chem-recent-searches") || "[]");
    } catch {
      return [];
    }
  });
  const navigate = useNavigate();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const {
    data: indexItems = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["universal-search-index", profile?.id],
    queryFn: () => portalApi.getSearchIndex(),
    enabled: open,
    staleTime: 30_000,
  });

  const results = useMemo(() => filterSearchResults(indexItems, query, 9), [indexItems, query]);

  useEffect(() => {
    if (open) {
      previouslyFocusedRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      setQuery("");
      setSelected(0);
      if (previouslyFocusedRef.current && document.contains(previouslyFocusedRef.current)) {
        const target = previouslyFocusedRef.current;
        previouslyFocusedRef.current = null;
        requestAnimationFrame(() => target.focus());
      }
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (!active || active === first || !panelRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !panelRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => setSelected(0), [query]);

  const openResult = (index: number) => {
    const result = results[index];
    if (!result) return;
    const term = query.trim() || result.title;
    const next = [term, ...recent.filter((item) => item !== term)].slice(0, 4);
    setRecent(next);
    localStorage.setItem("chem-recent-searches", JSON.stringify(next));
    navigate(result.path);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={onClose}
        >
          <motion.div
            ref={panelRef}
            className="command-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Universal search"
            initial={{ opacity: 0, y: -22, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.982 }}
            transition={springs.overlay}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="command-input">
              <Search size={21} strokeWidth={1.7} />
              <input
                ref={inputRef}
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setSelected((value) => (results.length ? (value + 1) % results.length : 0));
                  }
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setSelected((value) =>
                      results.length ? (value - 1 + results.length) % results.length : 0,
                    );
                  }
                  if (event.key === "Enter") {
                    event.preventDefault();
                    openResult(selected);
                  }
                  if (event.key === "Escape") onClose();
                }}
                placeholder="Search question papers, notes, internships, NPTEL or events"
              />
              <kbd>ESC</kbd>
            </div>
            <div className="command-results">
              {!query.trim() && recent.length > 0 && (
                <div className="recent-row">
                  <span>Recent</span>
                  <div>
                    {recent.map((item) => (
                      <button key={item} onClick={() => setQuery(item)}>
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="command-label">
                {isLoading ? "Searching..." : query.trim() ? "Search results" : "Suggested"}
              </div>
              {isError ? (
                <div className="empty-search">
                  <strong>Search unavailable</strong>
                  <span>Unable to query portal records right now.</span>
                </div>
              ) : (
                <motion.div variants={resultListMotion} initial="hidden" animate="visible">
                  {results.map((item, index) => {
                    const Icon = resultIcons[item.type] || FileText;
                    return (
                      <motion.button
                        variants={resultItemMotion}
                        className={selected === index ? "selected" : ""}
                        key={`${item.type}-${item.id}`}
                        onMouseEnter={() => setSelected(index)}
                        onClick={() => openResult(index)}
                      >
                        <span className="search-result-icon">
                          <Icon size={16} strokeWidth={1.7} />
                        </span>
                        <span>
                          <strong>{item.title}</strong>
                          <small>
                            {item.type} · {item.description}
                          </small>
                        </span>
                        <span className="result-action">Open</span>
                      </motion.button>
                    );
                  })}
                </motion.div>
              )}
              {!isLoading && !isError && results.length === 0 && (
                <div className="empty-search">
                  <Search size={22} />
                  <strong>No results for “{query}”</strong>
                  <span>Try a subject, institution, course, or event.</span>
                </div>
              )}
            </div>
            <div className="command-footer">
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd> Navigate
              </span>
              <span>
                <kbd>↵</kbd> Open
              </span>
              <span>
                <kbd>esc</kbd> Close
              </span>
              <span>Universal Search</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function AppearanceControl({
  mode,
  setMode,
}: {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const icons = { light: Sun, dark: Moon, system: Laptop };
  const ActiveIcon = icons[mode];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="appearance-wrap" ref={wrapRef}>
      <button
        className="icon-button glass-control"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Appearance: ${mode}`}
        aria-expanded={open}
      >
        <ActiveIcon size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="appearance-menu"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -5, scale: 0.98 }}
            transition={springs.overlay}
          >
            <small>Appearance</small>
            {(["light", "dark", "system"] as ThemeMode[]).map((item) => {
              const Icon = icons[item];
              return (
                <button
                  className={mode === item ? "active" : ""}
                  key={item}
                  onClick={() => {
                    setMode(item);
                    setOpen(false);
                  }}
                >
                  <Icon size={16} />
                  <span>{item[0].toUpperCase() + item.slice(1)}</span>
                  {mode === item && <Check size={14} />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NotificationCenter({
  open,
  onClose,
  onUnreadChange,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onUnreadChange: (count: number) => void;
  onToast: (message: string) => void;
}) {
  const { profile } = useAuth();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["notifications", profile?.id],
    queryFn: () => portalApi.listNotifications(),
    staleTime: 30_000,
  });

  const visible = unreadOnly ? items.filter((item) => !item.read) : items;
  const unread = items.filter((item) => !item.read).length;

  useEffect(() => onUnreadChange(unread), [unread, onUnreadChange]);

  const visit = async (id: string, path: string) => {
    await portalApi.markNotificationRead(id);
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    navigate(path);
    onClose();
  };

  const markAll = async () => {
    const unreadIds = items.filter((i) => !i.read).map((i) => i.id);
    await portalApi.markAllNotificationsRead(unreadIds);
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    onToast("All notifications marked as read");
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="notification-panel"
          initial={{ opacity: 0, y: -14, scale: 0.965, transformOrigin: "top right" }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.982 }}
          transition={springs.overlay}
        >
          <div className="notification-head">
            <div>
              <strong>Notifications</strong>
              <AnimatePresence mode="popLayout">
                {unread > 0 && (
                  <motion.span
                    key={unread}
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.7 }}
                    transition={springs.micro}
                  >
                    {unread} unread
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <button onClick={markAll} disabled={unread === 0}>
              Mark all read
            </button>
          </div>
          <div className="notification-filters">
            <button className={!unreadOnly ? "active" : ""} onClick={() => setUnreadOnly(false)}>
              All
            </button>
            <button className={unreadOnly ? "active" : ""} onClick={() => setUnreadOnly(true)}>
              Unread
            </button>
          </div>
          <div className="notification-scroll">
            {isLoading ? (
              <div className="notification-empty">
                <span>Loading notifications...</span>
              </div>
            ) : (
              <AnimatePresence mode="popLayout">
                {visible.map((item) => {
                  const Icon = notificationIcons[item.category] || Bell;
                  const priorityLabel =
                    item.priority === "urgent"
                      ? "Urgent"
                      : item.priority === "important"
                        ? "Important"
                        : null;
                  return (
                    <motion.button
                      layout
                      className={`notification-item ${item.read ? "read" : ""}`}
                      key={item.id}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: item.read ? 0.68 : 1, y: 0 }}
                      exit={{ opacity: 0, x: 8 }}
                      transition={springs.smooth}
                      onClick={() => void visit(item.id, item.target_path)}
                    >
                      <span
                        className={`notification-category-icon ${item.category.toLowerCase().replace(" ", "-")}`}
                      >
                        <Icon size={16} />
                      </span>
                      <span>
                        <small>
                          {item.category} · {formatRelativeTime(item.created_at)}
                          {priorityLabel && <b>{priorityLabel}</b>}
                        </small>
                        <strong>{item.title}</strong>
                        <p>{item.description}</p>
                      </span>
                      {!item.read && <i />}
                    </motion.button>
                  );
                })}
              </AnimatePresence>
            )}
            {!isLoading && visible.length === 0 && (
              <div className="notification-empty">
                <Check size={22} />
                <strong>You’re all caught up</strong>
                <span>No unread notifications.</span>
              </div>
            )}
          </div>
          <Link to="/announcements" onClick={onClose} className="notification-settings">
            View all notifications
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Sidebar({
  collapsed,
  mobileOpen,
  onCollapse,
  onMobileClose,
}: {
  collapsed: boolean;
  mobileOpen: boolean;
  onCollapse: () => void;
  onMobileClose: () => void;
}) {
  const { profile, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();

  const items = isAdmin
    ? [...navItems, { label: "Administration", path: "/admin", icon: ShieldCheck }]
    : navItems;

  return (
    <>
      {mobileOpen && (
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="drawer-scrim"
          aria-label="Close navigation"
          onClick={onMobileClose}
        />
      )}
      <aside
        className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}
      >
        <div className="sidebar-highlight" />
        <div className="sidebar-head">
          <Brand compact={collapsed} />
          <button
            className="icon-button mobile-close"
            onClick={onMobileClose}
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>
        <nav className="sidebar-nav" aria-label="Primary navigation">
          <span className="nav-caption">{!collapsed && "Workspace"}</span>
          {items.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end={path === "/"}
              aria-label={label}
              data-tooltip={collapsed ? label : undefined}
              onClick={onMobileClose}
            >
              {({ isActive }) => (
                <>
                  <Icon size={20} strokeWidth={1.65} />
                  {!collapsed && (
                    <motion.span
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.16 }}
                    >
                      {label}
                    </motion.span>
                  )}
                  {isActive && <motion.i layoutId="nav-active" transition={springs.smooth} />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <NavLink
            to="/settings"
            className="settings-link"
            title={collapsed ? "Settings" : undefined}
            onClick={onMobileClose}
          >
            <span className="avatar">{getInitials(profile?.full_name || "CH")}</span>
            {!collapsed && (
              <span className="profile-copy">
                <strong>{profile?.full_name || "Portal User"}</strong>
                <small>{isAdmin ? "Department Admin" : profile?.academic_year || "Student"}</small>
              </span>
            )}
            {!collapsed && <ChevronDown size={16} />}
          </NavLink>
          <button
            className="sidebar-signout"
            onClick={() => {
              void signOut().then(() => navigate("/login"));
            }}
            aria-label="Sign out"
            title={collapsed ? "Sign out" : undefined}
          >
            <LogOut size={16} />
            {!collapsed && <span>Sign out</span>}
          </button>
          <button
            className="collapse-button"
            onClick={onCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <>
                <PanelLeftClose size={18} />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}

export function AppShell() {
  const { isAdmin, isPreviewMode } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [notificationCount, setNotificationCount] = useState(0);
  const [toast, setToast] = useState("");
  const [theme, setTheme] = useState<ThemeMode>(
    () => (localStorage.getItem("chem-theme") as ThemeMode) || "system",
  );
  const location = useLocation();
  const notificationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.dataset.theme = theme;
    };
    apply();
    media.addEventListener("change", apply);
    localStorage.setItem("chem-theme", theme);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setNotifications(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!notifications) return;
    const closeOutside = (event: PointerEvent) => {
      if (!notificationRef.current?.contains(event.target as Node)) setNotifications(false);
    };
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [notifications]);

  const pathRoot = `/${location.pathname.split("/")[1]}`;
  const pageName = pageNames[location.pathname] || pageNames[pathRoot] || "Chemistry Portal";

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCollapse={() => setCollapsed((value) => !value)}
        onMobileClose={() => setMobileOpen(false)}
      />
      <div className={`app-main ${collapsed ? "sidebar-collapsed" : ""}`}>
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div className="breadcrumbs">
              <span>{isAdmin ? "Department Admin" : "Student Portal"}</span>
              <b>/</b>
              <strong>{pageName}</strong>
            </div>
            {isPreviewMode && <span className="preview-pill">Local Preview</span>}
          </div>
          <div className="topbar-actions">
            <button
              className="search-trigger"
              onClick={() => setSearchOpen(true)}
              aria-label="Open search"
            >
              <Search size={16} />
              <span>Search</span>
              <kbd>
                <Command size={11} />K
              </kbd>
            </button>
            <AppearanceControl mode={theme} setMode={setTheme} />
            <div className="notification-wrap" ref={notificationRef}>
              <motion.button
                className="icon-button glass-control notification-button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setNotifications((value) => !value)}
                aria-label="Notifications"
                aria-expanded={notifications}
              >
                <motion.span
                  animate={notificationCount > 0 ? { rotate: [0, -10, 8, -4, 0] } : { rotate: 0 }}
                  transition={{ duration: 0.55, ease: "easeOut" }}
                >
                  <Bell size={18} />
                </motion.span>
                <AnimatePresence>
                  {notificationCount > 0 && (
                    <motion.i
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                      transition={springs.micro}
                    >
                      {notificationCount}
                    </motion.i>
                  )}
                </AnimatePresence>
              </motion.button>
              <NotificationCenter
                open={notifications}
                onClose={() => setNotifications(false)}
                onUnreadChange={setNotificationCount}
                onToast={setToast}
              />
            </div>
          </div>
        </header>
        <main className="content">
          <ErrorBoundary fallbackTitle="Unable to render this section">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={pageMotion.initial}
                animate={pageMotion.animate}
                exit={pageMotion.exit}
                transition={pageMotion.transition}
              >
                <Outlet context={{ onToast: setToast }} />
              </motion.div>
            </AnimatePresence>
          </ErrorBoundary>
        </main>
      </div>
      <nav className="mobile-tabs" aria-label="Quick navigation">
        {navItems.slice(0, 4).map(({ label, path, icon: Icon }) => (
          <NavLink key={path} to={path} end={path === "/"}>
            <Icon size={19} />
            <span>{label.split(" ")[0]}</span>
          </NavLink>
        ))}
      </nav>
      <SearchCommand open={searchOpen} onClose={() => setSearchOpen(false)} />
      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={springs.smooth}
          >
            <Check size={15} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
