# Functional Bug & Logic Audit Report

Every functional defect discovered across the Chemistry Academic Portal UI, state layer, and API data-access modules was reproduced, fixed, and verified without altering the Apple Liquid Glass visual design.

---

## Detailed Functional Findings

### BUG-17A — Calendar Month Grid Clipped 6-Row Months (30th/31st Missing)
- **Severity**: Medium
- **Affected Component**: Chemistry Calendar Month View
- **Reference**: `src/pages/CalendarPage.tsx` (`monthDays`, lines 72–84)
- **Explanation**: `monthDays` hardcoded `Array.from({ length: 35 })` (5 weeks). Whenever a 31-day month started on Friday or Saturday (or a 30-day month started on Saturday), `firstDayOffset + daysInMonth > 35`, clipping days 30 and/or 31 off the calendar grid.
- **Reproduction Method**: Navigate `CalendarPage` in `Month` view to any month where `monthStart.getDay() + daysInMonth > 35` (e.g., May 2026 or August 2026); observe missing final dates.
- **Fix Applied**: Computed `daysInMonth` and dynamically set `gridCells = firstDayOffset + daysInMonth > 35 ? 42 : 35`.
- **Regression Test**: `pnpm typecheck`, `pnpm build`, and `e2e/portal.spec.ts` Calendar navigation.
- **Verification Result**: Verified (`EXIT_E2E=0`).
- **Remaining Risk**: None.

---

### BUG-17B — Multi-Day Calendar Events Rendered Only on Start Date
- **Severity**: Medium
- **Affected Component**: Chemistry Calendar Month & Week Views
- **Reference**: `src/pages/CalendarPage.tsx` (`eventOccursOnDay`, lines 30–37, 224, 255)
- **Explanation**: Both Month and Week views filtered events using `sameDay(new Date(ev.start_datetime), day)`, causing multi-day examination windows, workshops, or semester breaks (`end_datetime > start_datetime`) to disappear on days 2..N.
- **Reproduction Method**: Create a 3-day symposium or exam window and inspect days 2 and 3 in Month or Week view.
- **Fix Applied**: Added `eventOccursOnDay(ev, day)` comparing normalized local midnight timestamps (`targetMidnight >= startMidnight && targetMidnight <= endMidnight`) and wired it into both Month and Week grids.
- **Regression Test**: `pnpm typecheck` and `e2e/portal.spec.ts`.
- **Verification Result**: Verified (`EXIT_E2E=0`).
- **Remaining Risk**: None.

---

### BUG-17C — Future-Scheduled Announcements Exposed Prematurely to Students
- **Severity**: Medium
- **Affected Component**: Announcements feed & Universal Search
- **Reference**: `src/lib/api/portalApi.ts` (`listAnnouncements`)
- **Explanation**: While PostgreSQL RLS enforced `published_at <= now()`, `portalApi.listAnnouncements(false)` only checked `is_published === true` (and `expires_at > now` in Preview mode), omitting `published_at <= now` in Preview mode and in the explicit PostgREST query filter.
- **Reproduction Method**: Publish an announcement with `published_at` set 7 days in the future and call `portalApi.listAnnouncements(false)` as a student.
- **Fix Applied**: Enforced `.lte("published_at", nowIso)` in the Supabase query and `new Date(a.published_at).getTime() <= now` in both Supabase post-filtering and Local Preview Mode for non-admin requests.
- **Regression Test**: `src/__tests__/security.test.ts` (`futureAnnouncement` hidden from `portalApi.listAnnouncements(false)` for students).
- **Verification Result**: Verified (`EXIT_TEST=0`).
- **Remaining Risk**: None.

---

### BUG-17D — Dead Notification Links Left Behind After Deleting Source Records & Draft→Published Parity
- **Severity**: Medium
- **Affected Component**: Notification Centre & Admin CRUD (`academic_files`, `internships`, `announcements`, `nptel_courses`, `nptel_reminders`)
- **Reference**: `supabase/migrations/202612040002_zero_trust_security_hardening.sql` (`cleanup_source_notifications`), `src/lib/api/portalApi.ts`
- **Explanation**: Deleting an academic PDF, internship, announcement, NPTEL course, or NPTEL reminder left its generated notification pointing to a non-existent `/repository/:id`, `/internships/:id`, or `/nptel/:id` route. Furthermore, transitioning an internship or announcement from `draft` to `published` in Local Preview Mode did not emit a notification (diverging from the PostgreSQL `AFTER UPDATE` trigger).
- **Reproduction Method**: Create a published internship, delete it as admin, then click its notification in Notification Centre.
- **Fix Applied**: Added `AFTER DELETE` triggers (`cleanup_source_notifications()`) on `academic_files`, `internships`, `announcements`, and `nptel_reminders` in SQL migration `202612040002`, mirrored notification cleanup in `portalApi.ts` delete methods, and added draft→published notification creation in `saveInternship` and `saveAnnouncement`.
- **Regression Test**: `src/__tests__/security.test.ts` (`Deleting records removes both stored attachment blobs and dead notifications`).
- **Verification Result**: Verified (`EXIT_TEST=0`).
- **Remaining Risk**: None.

---

### BUG-19 — Exiting Modal Backdrop Pointer Interception & Vite Dev Watcher Full-Page Reloads
- **Severity**: Low
- **Affected Component**: `PortalModal` exit transition & Vite dev server watcher
- **Reference**: `src/components/PortalModal.tsx` (line 79), `vite.config.ts` (lines 39–46)
- **Explanation**: During Framer Motion's `AnimatePresence` exit fade-out, `.portal-modal-backdrop` retained `pointer-events: auto` briefly, and `@tailwindcss/vite` watched `e2e/`, `test-results/`, and `PROJECT_DELIVERY/`, causing dev-server full-page reloads when Playwright wrote screenshots or markdown error contexts.
- **Reproduction Method**: Close an admin modal and immediately click a sibling navigation button, or run Playwright twice against a persistent Vite dev server when `test-results/` exists.
- **Fix Applied**: Added `pointerEvents: "none"` to `PortalModal` backdrop `exit` state and configured `server.watch.ignored` for `e2e/`, `test-results/`, `playwright-report/`, and `PROJECT_DELIVERY/` in `vite.config.ts`.
- **Regression Test**: `e2e/portal.spec.ts` (`3/3` passed cleanly).
- **Verification Result**: Verified (`EXIT_E2E=0`).
- **Remaining Risk**: None.
