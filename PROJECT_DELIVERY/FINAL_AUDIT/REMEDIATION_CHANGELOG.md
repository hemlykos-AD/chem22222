# Remediation Changelog

Complete record of every file created or modified during the Zero-Trust Engineering, Security & Quality Audit and the exact engineering rationale for each change.

---

## 1. Dependencies, Build & Deployment Configuration

| File | Action | Rationale |
| :--- | :---: | :--- |
| `package.json` & `pnpm-lock.yaml` | Modified | Upgraded `react-router` (`7.13.1` → `^7.18.7`) and `vitest` (`^3.2.4` → `^4.1.12`) to remediate all 23 `pnpm audit` CVEs (`VULN-01`, `VULN-02`); pinned `@testing-library/jest-dom` to `6.9.1` + `@testing-library/dom@^10.4.0`; removed 4 unused runtime dependencies (`@hookform/resolvers`, `react-hook-form`, `clsx`, `tailwind-merge`). |
| `vercel.json` | Modified | Added `Strict-Transport-Security` (`max-age=63072000; includeSubDomains; preload`) and a strict `Content-Security-Policy` (`VULN-16`). |
| `playwright.config.ts` | Modified | Switched `webServer.command` to `npx vite --port 4173 --host 127.0.0.1` so `pnpm build` outputs a pure fail-closed production bundle in `dist/` without preview flags (`VULN-08`). |
| `vite.config.ts` | Modified | Added `server.watch.ignored` for `e2e/`, `test-results/`, `playwright-report/`, and `PROJECT_DELIVERY/` to prevent spurious dev full-page reloads during E2E runs (`BUG-19`). |

---

## 2. Database Migrations, Scripts & Edge Functions

| File | Action | Rationale |
| :--- | :---: | :--- |
| `supabase/migrations/202612040002_zero_trust_security_hardening.sql` | **Created** | Pinned `search_path` on `handle_updated_at()`; added UG/PG consistency & non-empty `student_id` `CHECK` constraints + `idx_unique_pending_invite_email` (`VULN-04`, `VULN-13`); hardened `handle_new_auth_user()` for bootstrap admin, `NULL` empty `student_id`, and `invite_token` verification (`VULN-03`, `VULN-04`, `VULN-05`); revoked `PUBLIC` execute on `SECURITY DEFINER` helpers (`VULN-13`); restricted archived-course `nptel_reminders`; bound `admin_audit_logs` `actor_id = auth.uid()` + append-only trigger `prevent_audit_log_mutation()` (`VULN-13`); added `cleanup_source_notifications()` `AFTER DELETE` triggers (`BUG-17D`); hardened `storage.objects` `SELECT`/`INSERT`/`UPDATE` policies (`VULN-06`). |
| `supabase/scripts/provision_first_admin.sql` | Modified | Replaced single-update script with safe idempotent two-step bootstrap pre-seeding `student_invitations` before sign-up and promoting the account to `admin` (`VULN-03`). |
| `supabase/functions/admin-invite-student/index.ts` | Modified | Enforced `POST`-only (`405`), origin allowlist CORS, full UG/PG & field validation, `allowed_email_domains` check, `409 Conflict` duplicate checks, DB-backed per-admin rate limit (`20 / 10 min` → `429`), `Cache-Control: no-store`, and redacted `invite_token` + raw DB error messages (`VULN-09`). |

---

## 3. Frontend Core, Security & UI Modules

| File | Action | Rationale |
| :--- | :---: | :--- |
| `src/lib/supabase.ts` | Modified | Added `evaluatePortalEnv()`, `isLocalPreviewAllowed`, and `isMisconfiguredProduction` fail-closed production guard (`VULN-08`). |
| `src/lib/validation.ts` | Modified | Added `isProgramMatchingYear`, `sanitizeInternalRedirect` (`VULN-07`), `sanitizeStorageSegment` (`VULN-10`), UG/PG `.refine` on `inviteStudentSchema` & `academicFileSchema` (`VULN-04`), MIME + magic-byte checks in `validateAttachmentFile` (`VULN-10`), and CRLF-safe + exclusive all-day `DTEND` in `generateIcsContent` (`VULN-14`). |
| `src/lib/api/portalApi.ts` | Modified | Enforced `assertPreviewModeAllowed()` across all preview branches (`VULN-08`); added 32-byte `readFileHeaderBytes` + fail-fast admin checks before file reads (`VULN-10`); enforced invite domain/duplicate/UG-PG checks; added attachment ownership & `..` checks in `downloadBucketAttachment` and `getAcademicFileBytes` (`VULN-10`); cleaned up replaced/deleted attachments and dead notifications (`VULN-10`, `BUG-17D`); filtered future-scheduled announcements (`BUG-17C`); extracted `getSearchIndex()` (`BUG-17E`). |
| `src/contexts/AuthContext.tsx` | Modified | Added `queryClient.clear()` on all auth transitions, `requestSeqRef` stale-request cancellation, `focus`/`visibilitychange` active-status re-validation (`VULN-11`), `invite_token` metadata on `signUp` (`VULN-05`), non-enumerating `requestPasswordReset` (`VULN-12`), and `isMisconfiguredProduction` guard (`VULN-08`). |
| `src/components/ErrorBoundary.tsx` | **Created** | Safe fault-isolation boundary without stack-trace leakage (`VULN-16`). |
| `src/app/App.tsx` | Modified | Wrapped application root in `<ErrorBoundary>` (`VULN-16`). |
| `src/components/AppShell.tsx` | Modified | Switched `SearchCommand` to cached `getSearchIndex()` + `useMemo` filtering (`BUG-17E`), added focus trap & restoration (`BUG-18A`), scoped notification/search query keys by `profile?.id` (`VULN-11`), and wrapped `<Outlet />` in `<ErrorBoundary>` (`VULN-16`). |
| `src/components/PortalModal.tsx` | Modified | Added `Tab`/`Shift+Tab` focus trap, trigger focus restoration (`BUG-18A`), and `pointerEvents: "none"` on exit backdrop (`BUG-19`). |
| `src/pages/LoginPage.tsx` | Modified | Applied `sanitizeInternalRedirect` (`VULN-07`), fail-closed `Portal Configuration Required` view (`VULN-08`), `inviteToken` validation (`VULN-05`), and `role="tab"`/`aria-selected` (`BUG-18B`). |
| `src/pages/PdfViewerPage.tsx` | Modified | Set `isEvalSupported: false` and added `RenderTask.cancel()` lifecycle management (`VULN-15`). |
| `src/pages/CalendarPage.tsx` | Modified | Dynamic 35/42-cell month grid (`BUG-17A`), multi-day `eventOccursOnDay` (`BUG-17B`), and `role="tab"`/`aria-selected` (`BUG-18B`). |
| `src/pages/RepositoryPage.tsx` | Modified | Added `role="tab"` and `aria-selected` to year folder tabs (`BUG-18B`). |
| `src/pages/InternshipsPage.tsx` | Modified | Added `role="tab"` and `aria-selected` to institution filter tabs (`BUG-18B`). |
| `src/pages/AnnouncementsPage.tsx` | Modified | Scoped `["notifications", profile?.id]` query key and added `role="tablist"` / `role="tab"` / `aria-selected` (`VULN-11`, `BUG-18B`). |
| `src/pages/SettingsPage.tsx` | Modified | Added `role="switch"` and `aria-checked` on `<Toggle>` (`BUG-18C`). |
| `src/pages/admin/AdminStudentsPanel.tsx` | Modified | Masked raw `invite_token` in table, toast, and revoke confirmation dialog (`VULN-09`). |

---

## 4. Automated Test Suites

| File | Action | Rationale |
| :--- | :---: | :--- |
| `src/__tests__/validation.test.ts` | Modified | Expanded from 14 to 19 tests covering CRLF ICS injection, open redirects, path traversal, attachment magic-byte spoofing, UG/PG refinements, and `evaluatePortalEnv`. |
| `src/__tests__/security.test.ts` | Modified | Expanded from 4 to 5 multi-stage suites covering draft/embargoed attachment IDOR, path traversal, domain/duplicate/UG-PG invite rules, spoofed file upload rejection, and orphan/notification cleanup. |
| `src/__tests__/integration.test.tsx` | Modified | Expanded from 5 to 6 integration tests verifying non-enumerating password reset, `role="tab"` controls, `PortalModal` `Tab` focus trapping, and `ErrorBoundary` containment. |
| `e2e/portal.spec.ts` | Modified | Expanded from 2 to 3 E2E browser journeys covering all 4 viewports (`1920x1080`, `1366x768`, `768x1024`, `390x844`), masked invite tokens, invite-token onboarding rejection/acceptance, modal focus restoration, and sign-out session isolation. |
