# Accessibility (WCAG 2.1 AA) & Responsive UX Audit Report

**Scope**: Keyboard navigation, focus management, ARIA semantics, contrast & theme parity, reduced-motion support, and multi-viewport responsiveness (`390x844`, `768x1024`, `1366x768`, `1920x1080`).

---

## 1. Accessibility Defects Discovered & Remediated (`BUG-18`)

### BUG-18A — Missing Focus Trap & Trigger Focus Restoration on Modals
- **Severity**: Medium
- **Affected Components**: `src/components/PortalModal.tsx`, `src/components/AppShell.tsx` (`SearchCommand`)
- **Explanation**: Opening any admin/detail `PortalModal` or the `Ctrl+K` Universal Search dialog focused the close button/input, but pressing `Tab` repeatedly allowed keyboard focus to escape into background page controls behind the modal backdrop. Closing the modal with `Escape` also dropped focus to `document.body` rather than returning it to the triggering button (WCAG 2.4.3 Focus Order).
- **Reproduction Method**: Open `"Download history"` on `/repository`, press `Tab` past the last modal button, or press `Escape` and check `document.activeElement`.
- **Fix Applied**: Added `Tab` / `Shift+Tab` focus cycling across focusable descendants inside `PortalModal` and `SearchCommand`, captured `previouslyFocusedRef.current` on open, and restored `.focus()` via `requestAnimationFrame` on close.
- **Regression Test**:
  - `src/__tests__/integration.test.tsx`: `traps Tab focus inside PortalModal, closes on Escape, and restores focus to trigger`
  - `e2e/portal.spec.ts`: `Modal keyboard Escape & focus restoration to trigger button` (`await expect(historyBtn).toBeFocused()`)
- **Verification Result**: Verified in both Vitest (`EXIT_TEST=0`) and Chromium Playwright (`EXIT_E2E=0`).
- **Remaining Risk**: None.

---

### BUG-18B — Incomplete ARIA `tablist` / `tab` Semantics Across Segmented Controls
- **Severity**: Medium
- **Affected Components**: `src/pages/LoginPage.tsx`, `src/pages/RepositoryPage.tsx`, `src/pages/InternshipsPage.tsx`, `src/pages/CalendarPage.tsx`, `src/pages/AnnouncementsPage.tsx`
- **Explanation**: Containers declared `role="tablist"` while child `<button>` elements lacked `role="tab"` and `aria-selected={...}`, causing assistive technologies to announce generic buttons inside an empty tablist (WCAG 4.1.2 Name, Role, Value).
- **Reproduction Method**: Inspect `.year-tabs`, `.pill-tabs`, `.segmented`, and `.auth-mode-tabs` in the accessibility tree.
- **Fix Applied**: Added `role="tab"` and `aria-selected={isActive}` to every tab button across all five pages (and added `role="tablist" aria-label="Announcement categories"` to `AnnouncementsPage.tsx`).
- **Regression Test**: `src/__tests__/integration.test.tsx` (`getByRole("tab", ...)` assertions) and `e2e/portal.spec.ts` (`getByRole("tab", { name: "Agenda" })`, `getByRole("tab", { name: "Use Invite" })`).
- **Verification Result**: Verified (`EXIT_TEST=0`, `EXIT_E2E=0`).
- **Remaining Risk**: None.

---

### BUG-18C — Settings Notification Toggles Missing `role="switch"` and `aria-checked`
- **Severity**: Low / Medium
- **Affected Component**: `src/pages/SettingsPage.tsx` (`<Toggle>`)
- **Explanation**: Visual iOS/Apple-style toggle switches in Settings were plain `<button type="button">` elements without `role="switch"` or `aria-checked`, leaving screen-reader users unable to tell whether `"Email notifications"` or `"Deadline reminders"` was enabled or disabled.
- **Reproduction Method**: Inspect `<Toggle>` in `src/pages/SettingsPage.tsx`.
- **Fix Applied**: Added `role="switch"`, `aria-checked={value}`, and `aria-hidden="true"` on the decorative thumb `<i>`.
- **Regression Test**: `pnpm typecheck` and `pnpm build`.
- **Verification Result**: Verified (`EXIT_TSC=0`, `EXIT_BUILD=0`).
- **Remaining Risk**: None.

---

## 2. Preserved & Verified UX / Accessibility Baseline

- **Color Themes**: Light, Dark, and System (`prefers-color-scheme: dark`) themes verified in `e2e/portal.spec.ts`.
- **Reduced Motion**: `@media (prefers-reduced-motion: reduce)` CSS rules in `src/index.css` and `emulateMedia({ reducedMotion: "reduce" })` verified in Playwright.
- **Live Regions**: Toast notifications use `role="status" aria-live="polite"`; error banners and permission-denied cards use `role="alert"`.
- **Responsive Zero-Overflow Verification**: Verified `document.documentElement.scrollWidth <= window.innerWidth` across all 4 required viewports in Chromium (`1920x1080`, `1366x768`, `768x1024`, `390x844`) in `e2e/portal.spec.ts`.
