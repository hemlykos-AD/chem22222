# Complete Zero-Trust Security Audit Report

Every security vulnerability discovered during the zero-trust codebase audit is documented below with its severity, affected component, exact file/function/table/policy reference, technical explanation, reproduction method, fix applied, regression test, verification result, and remaining risk.

---

## Finding Index

- **Critical**: `VULN-01`, `VULN-02` (Supply Chain), `VULN-03` (DB Bootstrap Deadlock)
- **High**: `VULN-04`, `VULN-05`, `VULN-06`, `VULN-07`, `VULN-08`, `VULN-09`, `VULN-10`
- **Medium**: `VULN-11`, `VULN-12`, `VULN-13`, `VULN-14`, `VULN-15`, `VULN-16`

---

## Detailed Security Findings

### VULN-01 — Critical Prototype Pollution / RCE in Dev Test Runner (`vitest` / `tinypool`)
- **Severity**: Critical
- **Affected Component**: Test runner dependency tree (`vitest`, `@vitest/mocker`, `tinypool`)
- **Reference**: `package.json` (`devDependencies.vitest: "^3.2.4"`), `pnpm-lock.yaml` (`tinypool@1.1.1`)
- **Explanation**: `tinypool@1.1.1` pulled by `vitest@3.2.7` contained 2 Critical RCE Prototype Pollution advisories (`GHSA-5gmw-xhrv-c9v3`, `GHSA-85c8-ppgw-ccpr`) plus 3 Moderate `vitest`/`@vitest/mocker` advisories.
- **Reproduction Method**: Run `pnpm audit` on baseline lockfile; observe 5 advisories (2 Critical, 3 Moderate) in the `vitest` dependency graph.
- **Fix Applied**: Upgraded `vitest` to `^4.1.12` (resolving `4.1.12` without vulnerable `tinypool@1.1.1`), pinned `@testing-library/jest-dom` to non-deprecated `6.9.1`, and added explicit peer `@testing-library/dom@^10.4.0`.
- **Regression Test**: `pnpm audit` in CI and local verification pipeline.
- **Verification Result**: `pnpm audit` exits `0` with `No known vulnerabilities found`; `pnpm test` runs on `vitest v4.1.12` (`30/30` passed).
- **Remaining Risk**: None in current lockfile; schedule periodic `pnpm audit` runs in CI.

---

### VULN-02 — High/Critical Advisories in `react-router@7.13.1` & Unused Runtime Attack Surface
- **Severity**: High (9 High, 8 Moderate, 1 Low CVEs)
- **Affected Component**: Client router runtime (`react-router`) & unused dependencies
- **Reference**: `package.json` (`dependencies.react-router: "7.13.1"`, `@hookform/resolvers`, `react-hook-form`, `clsx`, `tailwind-merge`)
- **Explanation**: `react-router@7.13.1` carried 18 known advisories including `turbo-stream` prototype pollution / RCE, open-redirect edge cases, ReDoS, and XSS vectors. Four unused runtime libraries also inflated the supply-chain surface.
- **Reproduction Method**: Run `pnpm audit` on baseline repository; observe 18 advisories attributed to `react-router@7.13.1`. Search `src/` for `react-hook-form`, `clsx`, and `tailwind-merge` (`0` imports).
- **Fix Applied**: Upgraded `react-router` to `^7.18.7` (resolved `7.18.7`) and removed the 4 unused runtime dependencies.
- **Regression Test**: `pnpm audit`, `src/__tests__/integration.test.tsx`, and `e2e/portal.spec.ts`.
- **Verification Result**: `pnpm audit` reports `0` vulnerabilities; all routes and guards verified in Vitest (`6/6`) and Playwright (`3/3`).
- **Remaining Risk**: None.

---

### VULN-03 — First-Administrator Bootstrap Deadlock in `handle_new_auth_user()`
- **Severity**: Critical (Operational / Auth Blocker)
- **Affected Component**: PostgreSQL `auth.users` `AFTER INSERT` trigger
- **Reference**: `supabase/migrations/202612030001_initial_chemistry_portal.sql` (`public.handle_new_auth_user()`) & `supabase/scripts/provision_first_admin.sql`
- **Explanation**: Default `portal_settings.allowed_email_domains` is `'{}'`, and `student_invitations` starts empty (`invited_by` references `profiles(id)`). When creating the very first user in Supabase Auth Dashboard so `provision_first_admin.sql` could promote them, `handle_new_auth_user()` saw no pending invitation and empty `allowed_email_domains`, raising `RAISE EXCEPTION 'Onboarding requires a valid Chemistry Department invitation...'` and rolling back user creation.
- **Reproduction Method**: Trace `INSERT INTO auth.users` on a fresh database migrated only with `202612030001_initial_chemistry_portal.sql`: `v_invite` is `NULL`, `cardinality(v_domains) = 0`, `NEW.invited_at IS NULL` → trigger aborts transaction.
- **Fix Applied**: Replaced `public.handle_new_auth_user()` in `supabase/migrations/202612040002_zero_trust_security_hardening.sql` to honor server-only `NEW.raw_app_meta_data ->> 'bootstrap_admin' = 'true'` (which clients cannot forge — Supabase Auth restricts `raw_app_meta_data` to `service_role`) and updated `supabase/scripts/provision_first_admin.sql` to safely pre-seed a pending `student_invitations` row (`invited_by = NULL`) before sign-up and promote the resulting profile to `admin`.
- **Regression Test**: Static SQL verification of `202612040002_zero_trust_security_hardening.sql` and `provision_first_admin.sql`.
- **Verification Result**: Code-level SQL verified; live remote PostgreSQL execution `NOT VERIFIED` pending dedicated Supabase project.
- **Remaining Risk**: Low; administrator must run `provision_first_admin.sql` in SQL Editor during initial setup.

---

### VULN-04 — Empty-String `UNIQUE (student_id)` Collision & Missing UG/PG `CHECK` Constraints
- **Severity**: High
- **Affected Component**: Database schema & auth trigger (`profiles`, `student_invitations`, `academic_files`)
- **Reference**: `supabase/migrations/202612030001_initial_chemistry_portal.sql` (`profiles.student_id text unique`), `supabase/migrations/202612040002_zero_trust_security_hardening.sql`, `src/lib/validation.ts` (`isProgramMatchingYear`)
- **Explanation**: `handle_new_auth_user()` evaluated `coalesce(v_invite.student_id, NEW.raw_user_meta_data ->> 'student_id')`. When two students signed up with `student_id: ""` (empty string rather than `NULL`), PostgreSQL `UNIQUE (student_id)` rejected the second student with a unique constraint violation. Additionally, tables lacked `CHECK` constraints preventing contradictory pairs such as `academic_program = 'UG'` with `academic_year = 'PG 2nd Year'`.
- **Reproduction Method**: Pass `student_id: ""` for two users or submit `{ academic_program: "UG", academic_year: "PG 1st Year" }` to `inviteStudentSchema`.
- **Fix Applied**: Normalized blank `student_id` via `nullif(btrim(...), '')` in `handle_new_auth_user()` and `portalApi.ts`; added `profiles_student_id_nonempty_chk`, `profiles_program_year_consistency_chk`, `invitations_program_year_consistency_chk`, and `academic_files_program_year_consistency_chk` in migration `202612040002`; added `.refine` checks to `inviteStudentSchema` and `academicFileSchema`.
- **Regression Test**: `src/__tests__/validation.test.ts` (`enforces UG/PG academic_program <-> academic_year consistency`) and `src/__tests__/security.test.ts`.
- **Verification Result**: Verified in Vitest (`30/30` passed); SQL constraints ready in migration `202612040002`.
- **Remaining Risk**: None in code; apply migration on live DB provisioning.

---

### VULN-05 — Invitation Token Verification Bypass on Direct `supabase.auth.signUp`
- **Severity**: High
- **Affected Component**: Student onboarding (`handle_new_auth_user()` & `AuthContext.acceptInvitation`)
- **Reference**: `supabase/migrations/202612040002_zero_trust_security_hardening.sql` (lines 110–145), `src/contexts/AuthContext.tsx` (lines 244–265)
- **Explanation**: Previously, `handle_new_auth_user()` matched `student_invitations` solely by `lower(email) = lower(NEW.email) AND status = 'pending'` without verifying `invite_token` when `NEW.invited_at IS NULL` (direct client `signUp` rather than server `inviteUserByEmail`). Anyone who guessed an invited student's email before they onboarded could call `supabase.auth.signUp` without knowing the secret `invite_token` (relying only on email confirmation if enabled, or gaining immediate access if email confirmation was disabled).
- **Reproduction Method**: Inspect `202612030001_initial_chemistry_portal.sql` lines 250–266 and `AuthContext.tsx` `acceptInvitation`: `invite_token` was never sent in `options.data` or checked in SQL.
- **Fix Applied**: Updated `AuthContext.acceptInvitation` to require `inviteToken.trim().length >= 6` and pass `options: { data: { invite_token: trimmedToken } }` to `supabase.auth.signUp`. Updated `handle_new_auth_user()` so when `NEW.invited_at IS NULL`, `v_invite` is only matched if `v_meta_token <> '' AND i.invite_token = v_meta_token`.
- **Regression Test**: `e2e/portal.spec.ts` (`Adversarial security & accessibility E2E: student invite onboarding`) and `src/__tests__/integration.test.tsx`.
- **Verification Result**: Verified in Vitest and Playwright (`wrong-token-000` rejected; valid token activates account). Live DB trigger `NOT VERIFIED` pending remote Supabase link.
- **Remaining Risk**: Ensure Supabase Auth `"Confirm email"` remains enabled in production Auth settings as a second factor of email ownership.

---

### VULN-06 — Over-Broad `storage.objects` `SELECT` Policy & Missing Path Traversal Constraint
- **Severity**: High
- **Affected Component**: Supabase Storage RLS (`storage.objects`)
- **Reference**: `supabase/migrations/202612030001_initial_chemistry_portal.sql` (`Active users read portal storage objects`), replaced in `supabase/migrations/202612040002_zero_trust_security_hardening.sql` (lines 222–268)
- **Explanation**: The initial `storage.objects` `SELECT` policy checked only `bucket_id IN (...) AND public.is_active_user()`, allowing an authenticated student who knew or guessed a storage object path to request a signed URL for an attachment belonging to a `draft`/`archived` internship, an unpublished/future/expired announcement, or an unpublished calendar event. `INSERT`/`UPDATE` policies also lacked `..` path checks.
- **Reproduction Method**: Compare `storage.objects` `SELECT` policy against table RLS on `internships` (`status = 'published'`) and `announcements` (`is_published = true`).
- **Fix Applied**: Dropped `Active users read portal storage objects`, created separate `Admins read all portal storage objects` and `Active students read published portal storage objects` policies binding each `storage.objects.name` via `EXISTS (...)` to a published, non-expired parent row, and enforced `position('..' in name) = 0 AND left(name, 1) <> '/'` on `INSERT`/`UPDATE`.
- **Regression Test**: API-layer counterpart verified in `src/__tests__/security.test.ts` (`prevents attachment IDOR on unpublished/draft records`); SQL policy audited in `SUPABASE_RLS_AUDIT.md`.
- **Verification Result**: API parity verified (`EXIT_TEST=0`); live Supabase Storage RLS `NOT VERIFIED` pending remote DB.
- **Remaining Risk**: Low once migration `202612040002` is applied to remote Supabase.

---

### VULN-07 — Open Redirect Vulnerability via Unvalidated `location.state.from`
- **Severity**: High
- **Affected Component**: Authentication redirect flow
- **Reference**: `src/pages/LoginPage.tsx` (`redirectTarget`), `src/lib/validation.ts` (`sanitizeInternalRedirect`)
- **Explanation**: `LoginPage.tsx` read `(location.state as { from?: string })?.from || "/"` and passed it directly to `navigate(from, { replace: true })` after login, without blocking protocol-relative (`//evil.example`), backslash (`/\evil.example`), full external URLs, control characters, or `/login` redirect loops.
- **Reproduction Method**: Pass `//evil.example/phish` or `/\evil.example` to redirect logic.
- **Fix Applied**: Implemented `sanitizeInternalRedirect(target)` in `src/lib/validation.ts` and enforced it in `src/pages/LoginPage.tsx`.
- **Regression Test**: `src/__tests__/validation.test.ts` (`blocks open redirects, protocol-relative URLs, backslash tricks, control characters, and /login loops`).
- **Verification Result**: `10/10` adversarial redirect vectors blocked (`EXIT_TEST=0`).
- **Remaining Risk**: None.

---

### VULN-08 — Silent Production Fallback to Local Preview Mode (Authentication Bypass Risk on Misconfigured Deploy)
- **Severity**: High
- **Affected Component**: Environment & Supabase client initialization
- **Reference**: `src/lib/supabase.ts` (`evaluatePortalEnv`), `src/contexts/AuthContext.tsx`, `src/pages/LoginPage.tsx`, `src/lib/api/portalApi.ts` (`assertPreviewModeAllowed`)
- **Explanation**: Previously, whenever `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` was unset — even in `import.meta.env.PROD` — the portal silently enabled `Local Preview Mode`, displaying one-click `Preview Student` and `Preview Admin` buttons in production builds.
- **Reproduction Method**: Run `pnpm build` without `.env` variables; inspect bundle behavior when `mode === "production"` and `VITE_ENABLE_LOCAL_PREVIEW` is unset.
- **Fix Applied**: Added `evaluatePortalEnv()` in `src/lib/supabase.ts`. In production builds (`!isDev && mode !== "test"`), missing Supabase credentials set `isMisconfiguredProduction = true` and `isLocalPreviewAllowed = false` unless `VITE_ENABLE_LOCAL_PREVIEW === "true"` is explicitly opted in. `LoginPage.tsx` renders a fail-closed `Portal Configuration Required` screen, and every preview branch in `AuthContext.tsx` and `portalApi.ts` enforces `assertPreviewModeAllowed()`.
- **Regression Test**: `src/__tests__/validation.test.ts` (`fails closed in production when Supabase env vars are missing unless VITE_ENABLE_LOCAL_PREVIEW=true`).
- **Verification Result**: Verified in Vitest (`EXIT_TEST=0`) and production `vite build` (`EXIT_BUILD=0`).
- **Remaining Risk**: Operators must never set `VITE_ENABLE_LOCAL_PREVIEW=true` in a real production environment.

---

### VULN-09 — Edge Function Security Gaps & Plaintext Invite Token Exposure
- **Severity**: High
- **Affected Component**: Supabase Edge Function & Admin Student Management UI
- **Reference**: `supabase/functions/admin-invite-student/index.ts`, `src/pages/admin/AdminStudentsPanel.tsx`
- **Explanation**: `admin-invite-student` accepted any HTTP method, used wildcard `Access-Control-Allow-Origin: *`, lacked rate limiting, skipped `portal_settings.allowed_email_domains` and UG/PG consistency checks, lacked `409` duplicate checks, and returned raw `invite_token` + raw PostgreSQL error messages in JSON responses. `AdminStudentsPanel.tsx` also displayed raw `invite_token` values in table cells, toasts, and revoke dialogs (shoulder-surfing / screen-share leak).
- **Reproduction Method**: Inspect `supabase/functions/admin-invite-student/index.ts` and `AdminStudentsPanel.tsx` lines 65, 263, 487.
- **Fix Applied**: Rewrote `admin-invite-student/index.ts` with `POST`-only (`405`), strict origin allowlist CORS (`ALLOWED_ORIGINS` / `SITE_URL` + localhost dev), full payload & UG/PG validation, `allowed_email_domains` enforcement, `409 Conflict` checks on existing profiles/pending invites, DB-backed per-admin rate limiting (`20` invites / `10 min` → `429`), `Cache-Control: no-store`, and redacted `invite_token` (`""`) and internal DB errors. Masked tokens in `AdminStudentsPanel.tsx` (`chem-••••••` with explicit `Copy` button in preview mode, or `Sent via email` when empty).
- **Regression Test**: `src/__tests__/security.test.ts` (domain/duplicate/UG-PG checks) and `e2e/portal.spec.ts` (`Verify raw invite tokens are masked in Student Management table`).
- **Verification Result**: Verified in Vitest and Playwright (`EXIT_E2E=0`); live Deno deployment `NOT VERIFIED` pending remote Supabase project.
- **Remaining Risk**: Configure `SITE_URL` / `ALLOWED_ORIGINS` secrets when deploying the Edge Function to production.

---

### VULN-10 — Attachment MIME/Magic-Byte Spoofing, Path Traversal, Attachment IDOR & Orphaned Storage Blobs
- **Severity**: High
- **Affected Component**: File validation & attachment storage API
- **Reference**: `src/lib/validation.ts` (`validateAttachmentFile`, `sanitizeStorageSegment`), `src/lib/api/portalApi.ts` (`saveInternship`, `deleteInternship`, `saveAnnouncement`, `deleteAnnouncement`, `saveCalendarEvent`, `deleteCalendarEvent`, `downloadBucketAttachment`)
- **Explanation**: `validateAttachmentFile` previously checked only filename extension and byte size (allowing HTML/JS files renamed `.pdf`/`.png`/`.jpg`/`.ics`). `sanitizeFilename` did not collapse `..`. `downloadBucketAttachment` did not check whether non-admin callers were requesting an attachment belonging to a `draft` internship or future/unpublished announcement/event. Updating or deleting internships, announcements, or calendar events left orphaned files in storage buckets.
- **Reproduction Method**: Pass an HTML buffer named `malicious.pdf` to `saveAnnouncement`, or call `downloadBucketAttachment("internship-attachments", draftInternship.attachment_path, "Draft")` as a student.
- **Fix Applied**: Added MIME allowlist + magic-byte signature verification (`%PDF`, PNG `89 50 4E 47...`, JPEG `FF D8 FF`, `BEGIN:VCALENDAR`) to `validateAttachmentFile`; hardened `sanitizeStorageSegment`; added fail-fast admin checks before file reads; enforced published-record ownership & `..` rejection in `downloadBucketAttachment` and `getAcademicFileBytes`; added replaced/deleted attachment cleanup across all buckets.
- **Regression Test**: `src/__tests__/validation.test.ts` and `src/__tests__/security.test.ts`.
- **Verification Result**: All spoofed files, traversal paths, IDOR attempts, and orphan leaks caught and verified (`30/30` passed).
- **Remaining Risk**: None in code.

---

### VULN-11 — Cross-Session `QueryClient` Cache Bleed & Stale Profile Race Condition
- **Severity**: Medium
- **Affected Component**: Session lifecycle & TanStack Query cache
- **Reference**: `src/contexts/AuthContext.tsx`, `src/components/AppShell.tsx`, `src/pages/AnnouncementsPage.tsx`
- **Explanation**: Signing out of an Admin session and signing into a Student session in the same tab retained cached React Query entries (`["notifications"]`, `["universal-search"]`, `["admin-overview"]`), risking transient cross-user metadata visibility. Concurrent auth events could also resolve out of order.
- **Reproduction Method**: Sign out without reloading the page and inspect `QueryClient` cache entries.
- **Fix Applied**: Added `queryClient.clear()` across `signIn`, `signInPreviewRole`, `acceptInvitation`, `signOut`, `onAuthStateChange` sign-out, and account deactivation; added `requestSeqRef` monotonic cancellation in `loadSupabaseProfile`; added `focus`/`visibilitychange` active-status re-validation; scoped notification and search query keys by `profile?.id`.
- **Regression Test**: `e2e/portal.spec.ts` (`sign-out session isolation`) and `src/__tests__/integration.test.tsx`.
- **Verification Result**: Verified (`EXIT_TEST=0`, `EXIT_E2E=0`).
- **Remaining Risk**: None.

---

### VULN-12 — Password Reset Institutional Email Enumeration
- **Severity**: Medium
- **Affected Component**: Password reset flow
- **Reference**: `src/contexts/AuthContext.tsx` (`requestPasswordReset`), `src/pages/LoginPage.tsx`
- **Explanation**: `requestPasswordReset` previously threw `"No portal account found for that email address."` when an email did not exist, allowing unauthenticated attackers to enumerate valid Chemistry Department student and faculty emails.
- **Reproduction Method**: Submit `nobody@chemistry.edu` on the `Reset` tab on `/login`.
- **Fix Applied**: Removed existence-revealing errors from `requestPasswordReset` (validates email syntax only, then always displays `"If an account matches this email, password reset instructions have been sent."`).
- **Regression Test**: `src/__tests__/integration.test.tsx` (`prevents password reset account enumeration`).
- **Verification Result**: Verified (`EXIT_TEST=0`).
- **Remaining Risk**: Ensure Supabase Auth rate limits on `/recover` remain enabled in production.

---

### VULN-13 — `SECURITY DEFINER` Privilege Hardening & Append-Only Audit Logs
- **Severity**: Medium
- **Affected Component**: PostgreSQL helper functions, `admin_audit_logs`, `student_invitations`, `nptel_reminders`
- **Reference**: `supabase/migrations/202612040002_zero_trust_security_hardening.sql`
- **Explanation**: `is_active_user()`, `is_active_admin()`, and `is_enrolled_in_course(uuid)` lacked `REVOKE ALL FROM PUBLIC`; `handle_updated_at()` lacked `SET search_path = public`; `admin_audit_logs` `INSERT` policy did not enforce `actor_id = auth.uid()` and had no `BEFORE UPDATE OR DELETE` immutability trigger; `student_invitations` lacked a partial unique index on `lower(email) WHERE status = 'pending'`; `nptel_reminders` `SELECT` did not hide reminders for archived courses.
- **Reproduction Method**: Audit `202612030001_initial_chemistry_portal.sql` function grants, trigger definitions, and RLS policies.
- **Fix Applied**: Remediated all five items in `supabase/migrations/202612040002_zero_trust_security_hardening.sql` (including `prevent_audit_log_mutation()` trigger and `idx_unique_pending_invite_email`).
- **Regression Test**: `src/__tests__/security.test.ts` + SQL audit in `SUPABASE_RLS_AUDIT.md`.
- **Verification Result**: Code/SQL verified; live DB execution `NOT VERIFIED` pending remote Supabase link.
- **Remaining Risk**: None once migration is applied.

---

### VULN-14 — ICS Calendar Export CRLF Header Injection & All-Day `DTEND` Off-By-One
- **Severity**: Medium
- **Affected Component**: RFC 5545 `.ics` calendar generator
- **Reference**: `src/lib/validation.ts` (`escapeIcsText`, `generateIcsContent`)
- **Explanation**: `escapeIcsText` replaced `\n` but not `\r`, allowing `\r\nATTENDEE:...` or `\r\nURL:...` sequences to inject arbitrary iCalendar properties. All-day events also emitted `DTEND;VALUE=DATE` on the same date instead of RFC 5545 exclusive `+1 day`.
- **Reproduction Method**: Pass `title: "Exam\r\nATTENDEE;CN=Attacker:mailto:evil@example.com"` and `all_day: true` on `2026-12-31` to `generateIcsContent`.
- **Fix Applied**: Updated `escapeIcsText` to replace `/\r\n|\r|\n/g` with `\\n` and strip remaining control chars; computed exclusive `+1 UTC day` for `DTEND;VALUE=DATE`.
- **Regression Test**: `src/__tests__/validation.test.ts` (`neutralizes CRLF header injection and enforces RFC 5545 exclusive DTEND on all-day ICS events`).
- **Verification Result**: Verified (`EXIT_TEST=0`).
- **Remaining Risk**: None.

---

### VULN-15 — PDF.js `isEvalSupported` Hardening & Concurrent Canvas Render Cancellation
- **Severity**: Medium
- **Affected Component**: Embedded PDF Reader
- **Reference**: `src/pages/PdfViewerPage.tsx` (lines 40–145)
- **Explanation**: `pdfjsLib.getDocument` did not disable `isEvalSupported` (`true` by default in PDF.js font/function evaluators, which conflicts with strict CSP and defense-in-depth), and rapid zoom/page changes invoked `pdfPage.render()` on the same `<canvas>` without cancelling the previous `RenderTask`, risking `"Cannot use the same canvas during multiple render() operations"` exceptions.
- **Reproduction Method**: Rapidly click Zoom In / Next Page while a page render is in flight in `PdfViewerPage.tsx`.
- **Fix Applied**: Set `isEvalSupported: false` in `pdfjsLib.getDocument(...)`, tracked `renderTaskRef`, cancelled in-flight renders before new renders and on unmount, and suppressed expected `RenderingCancelledException`.
- **Regression Test**: `e2e/portal.spec.ts` (PDF viewer canvas render, pagination, and download) + `pnpm typecheck`.
- **Verification Result**: Verified (`EXIT_E2E=0`, zero console errors).
- **Remaining Risk**: None.

---

### VULN-16 — Missing React Error Boundary Isolation & CSP / HSTS Response Headers
- **Severity**: Medium
- **Affected Component**: Application shell resilience & HTTP security headers
- **Reference**: `src/components/ErrorBoundary.tsx`, `src/app/App.tsx`, `src/components/AppShell.tsx`, `vercel.json`
- **Explanation**: An unexpected runtime error in any child component would unmount the entire React tree to a blank screen, and `vercel.json` lacked `Strict-Transport-Security` and `Content-Security-Policy` headers.
- **Reproduction Method**: Throw an exception inside a route component; inspect `vercel.json` headers array.
- **Fix Applied**: Created `ErrorBoundary.tsx` (without leaking stack traces) wrapping both `App.tsx` and `<Outlet />` inside `AppShell.tsx`; added HSTS (`max-age=63072000; includeSubDomains; preload`) and a strict CSP (`default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; worker-src 'self' blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co`) to `vercel.json`.
- **Regression Test**: `src/__tests__/integration.test.tsx` (`catches render exceptions gracefully inside ErrorBoundary without white-screening`).
- **Verification Result**: Verified in Vitest (`EXIT_TEST=0`); live Vercel HTTP response headers `NOT VERIFIED` pending deployment.
- **Remaining Risk**: Verify CSP compatibility with custom Supabase domain if a vanity URL is used instead of `*.supabase.co`.
