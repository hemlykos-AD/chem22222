# Automated Test & Verification Report

## Summary

| Check | Command | Result | Scope & Notes |
|---|---|---|---|
| TypeScript Check | `pnpm typecheck` (`tsc --noEmit`) | **PASS (0 errors)** | Strict mode across `src/` and `vite.config.ts` |
| Production Build | `pnpm build` (`vite build`) | **PASS (961 ms)** | Code-split chunks (`dist/`), `pdfjs-dist` worker bundled |
| Unit, Security & Integration Tests | `pnpm test` (`vitest run`) | **PASS (19 / 19)** | 3 test suites (`validation`, `security`, `integration`) |
| End-to-End Browser Suite | `pnpm test:e2e` (`playwright test`) | **PASS (2 / 2, 24.2 s)** | Chromium against `vite preview` in Local Preview Mode |
| Frontend Secret Scan | PowerShell `Select-String` on `src/` | **PASS (0 matches)** | No service-role keys or hardcoded secrets in `src/` |

---

## 1. Vitest Suite Details (19 / 19 Passed)
- [src/__tests__/validation.test.ts](file:///C:/dev/Amrid%20Chemistry/src/__tests__/validation.test.ts) — **13 passed**:
  - File size, date, and relative timestamp formatting
  - Internship lifecycle phase derivation (`draft`, `archived`, `expired`, `upcoming`, `closing_soon`, `active`)
  - PDF extension, MIME, 25 MB size, and `%PDF` magic-byte header validation
  - External URL scheme validation (blocks `javascript:` / malformed URLs)
  - Admin action and NPTEL self-enrollment permission helpers
  - NPTEL enrollment grouping, multi-word Spotlight search filtering, and `.ics` export generation
- [src/__tests__/security.test.ts](file:///C:/dev/Amrid%20Chemistry/src/__tests__/security.test.ts) — **3 passed**:
  - Blocks unauthenticated visitors from reading or mutating portal data (`PermissionDeniedError`)
  - Permits active students to read published resources and persist their own notification read states while rejecting all admin writes (repository upload/delete, announcements, internships, calendar events, NPTEL reminders, account activation, locked NPTEL self-enrollment)
  - Verifies active admin CRUD across repository, internships, NPTEL courses/enrollments/reminders, announcements, calendar events, account status, and `admin_audit_logs`
- [src/__tests__/integration.test.tsx](file:///C:/dev/Amrid%20Chemistry/src/__tests__/integration.test.tsx) — **3 passed**:
  - Student login flow via `LoginPage` + `AuthProvider`
  - `<RequireAdmin>` blocking students from `/admin`
  - `RepositoryPage` year-tab switching and live search filtering

## 2. Playwright E2E Browser Verification (2 / 2 Passed, 0 Console Errors)
Tested via [e2e/portal.spec.ts](file:///C:/dev/Amrid%20Chemistry/e2e/portal.spec.ts) against `vite preview` (`http://127.0.0.1:4173`):
1. **Student Journey (7.4 s)**:
   - Login -> Dashboard -> verified `Administration` link hidden for students
   - Universal Spotlight Search (`Ctrl+K`) -> keyboard `Enter` navigation to document
   - Real `pdfjs-dist` canvas rendering (`canvas.pdf-canvas-frame` visible), page navigation, and real `.pdf` file download
   - Repository browsing & category filter -> Internships & detail view -> Operation NPTEL & reminder view -> Chemistry Calendar Agenda view -> Announcements & Notification Center `Mark all read`
   - Dark mode toggle (`html.dark`) and mobile `390x844` viewport check (`scrollWidth <= innerWidth`, zero horizontal overflow)
2. **Admin Journey (10.8 s)**:
   - Admin login -> Administration Workspace Overview
   - Student Management: issued invitation for `diya.kulkarni@chemistry.edu`
   - Academic Repository: uploaded valid binary `.pdf` (`photochemistry-e2e.pdf`)
   - Internship Management: created published internship
   - NPTEL Management: created course `CY55` and published course reminder
   - Announcements: published department circular
   - Calendar Management: added department calendar event

## 3. Visual Inspection & Fixes Applied
Screenshots captured in `e2e/screenshots/` were inspected directly:
- Verified Liquid Glass surfaces, typography, PDF canvas rendering, calendar layout, and Admin Overview metrics.
- Caught and fixed two issues surfaced during verification:
  1. `Blob.slice().arrayBuffer()` jsdom fallback in `readFileHeaderBytes` (`src/lib/api/portalApi.ts`) plus fail-fast admin check before file header inspection.
  2. Mobile notification dropdown right-offset overflow (`right: 0 !important` and `overflow-x: clip` on `.app-shell, .app-main` in `src/index.css`) so mobile viewports (`390x844`) have zero horizontal overflow.

## 4. Scope Boundary
- Live remote Supabase RLS execution and live Vercel deployment verification were **not** executed because no dedicated Chemistry Portal Supabase project was linked (existing free-tier slots in the user's Supabase org belong to unrelated apps) and `vercel login` requires interactive authentication.
