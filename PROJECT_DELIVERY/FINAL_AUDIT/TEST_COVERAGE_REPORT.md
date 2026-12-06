# Automated Test Coverage & Adversarial Verification Report

**Test Runners**:
- Static Types: TypeScript `5.7` (`pnpm typecheck` / `tsc --noEmit`)
- Unit, Adversarial Security & Component Integration: Vitest `4.1.12` + Testing Library + `jsdom` (`pnpm test`)
- End-to-End Browser & Responsive Viewport Verification: Playwright `1.56` Chromium (`pnpm test:e2e`)

---

## 1. Final Independent Verification Results

| Verification Check | Command | Result | Duration / Details |
| :--- | :--- | :---: | :--- |
| **TypeScript Strict Check** | `pnpm typecheck` | **PASS (`EXIT_TSC=0`)** | `0` type errors across `src/`, `__tests__/`, `e2e/` |
| **Unit, Security & Integration** | `pnpm test` | **PASS (`30 / 30`)** | `7.42s` across 3 suites (`EXIT_TEST=0`) |
| **Production Bundle Build** | `pnpm build` | **PASS (`EXIT_BUILD=0`)** | `1.02s`, 2,865 modules, fail-closed prod env |
| **Playwright E2E Journeys** | `pnpm test:e2e` | **PASS (`3 / 3`)** | `42.7s`, Chromium, zero console/page errors (`EXIT_E2E=0`) |
| **Supply-Chain Audit** | `pnpm audit` | **PASS (`EXIT_AUDIT=0`)** | `No known vulnerabilities found` (down from 23) |
| **Bundle Secret Scan** | `Select-String` (`src/`, `e2e/`, `dist/`) | **PASS (`SECRET_HITS=0`)** | Zero service-role keys, JWTs, or PATs |

---

## 2. Suite-by-Suite Breakdown

### 2.1 `src/__tests__/validation.test.ts` (19 Tests — All Passing)
- File byte formatting (`B`, `KB`, `MB`), display date formatting, relative timestamp formatting.
- Internship lifecycle phase derivation (`draft`, `archived`, `expired`, `upcoming`, `closing_soon`, `active`).
- Academic PDF validation (`.pdf` extension, `application/pdf` MIME, `25 MiB` cap, `%PDF` magic header).
- External URL protocol validation (`http:`/`https:` allowed; `javascript:` and malformed URLs blocked).
- Admin role/active guard (`canPerformAdminAction`) and NPTEL self-enrollment rules (`canSelfEnrollCourse`).
- Spotlight multi-word search filtering (`filterSearchResults`) and NPTEL course roster grouping.
- **New adversarial tests**:
  - ICS CRLF header injection neutralization (`\r\nATTENDEE:...`, `\r\nURL:...`) and RFC 5545 exclusive `+1 day` `DTEND;VALUE=DATE`.
  - Open-redirect neutralization (`//evil.example`, `/\evil.example`, `https://...`, `javascript:...`, CRLF control chars, `/login` loops).
  - Storage path segment sanitization (`../../../etc/passwd.pdf`, `..\..\windows\system32\cmd.exe`).
  - Attachment MIME spoofing + magic-byte inspection across `.pdf`, `.png`, `.jpg`/`.jpeg`, and `.ics`.
  - UG/PG `academic_program` ↔ `academic_year` Zod schema refinements.
  - Production fail-closed environment evaluation (`evaluatePortalEnv`).

### 2.2 `src/__tests__/security.test.ts` (5 Multi-Stage Adversarial Scenarios — All Passing)
- Unauthenticated caller denial across repository, announcements, and calendar APIs.
- Student read permissions vs. complete write denial across all 7 admin mutation domains + locked NPTEL self-enrollment denial.
- Full active-admin CRUD + `admin_audit_logs` verification.
- Duplicate NPTEL course-code rejection, inverted calendar timestamp rejection, invitation revocation, student assignment updates, and immediate lockout upon `setStudentActiveStatus(..., false)`.
- **New adversarial scenario**:
  - Draft internship attachment IDOR blocked for students (`PermissionDeniedError`).
  - Future-scheduled (embargoed) announcement hidden from `listAnnouncements(false)` and its attachment blocked from student download.
  - `../secret/file.pdf` traversal path rejected in `downloadBucketAttachment`.
  - Institutional `allowed_email_domains` enforcement, UG/PG mismatch rejection, and duplicate pending invitation rejection in `inviteStudent`.
  - Spoofed HTML-as-PDF magic-byte rejection in `saveAnnouncement`.
  - Orphaned attachment blob deletion and dead notification cleanup on `deleteInternship`.

### 2.3 `src/__tests__/integration.test.tsx` (6 Component Integration Tests — All Passing)
- `LoginPage` authentication transition to student home.
- `RequireAdmin` route guard blocking students from `/admin` with accessible `role="alert"`.
- `RepositoryPage` ARIA `role="tab"` academic year switching and empty-search state.
- Student invitation onboarding (`Use Invite`) + non-enumerating password reset (`Reset`).
- **New integration tests**:
  - `PortalModal` `Tab` focus cycling across focusable controls + `Escape` dismissal.
  - `ErrorBoundary` render-crash containment without leaking raw internal stack/exception strings.

### 2.4 `e2e/portal.spec.ts` (3 Full Browser E2E Journeys — All Passing)
1. **Student Journey (`14.9s`)**: Login → Dashboard → `/admin` access denial → Sidebar collapse/expand → `Ctrl+K` Spotlight Search → `pdfjs-dist` `<canvas>` PDF reader & download → Repository filters → Internships & detail view → Operation NPTEL & reminders → Calendar `Agenda` + `.ics` download → Announcements & Notification Centre `"Mark all read"` → Dark mode + `prefers-reduced-motion` + **zero horizontal overflow across `1920x1080`, `1366x768`, `768x1024`, and `390x844`** + zero console errors.
2. **Admin Journey (`12.5s`)**: Admin login → Invite student + edit student assignment → Upload valid `%PDF` document → Create internship → Create & edit NPTEL course + publish reminder → Publish & delete announcement via confirmation modal → Add calendar event → **Verify raw `invite_token` values are masked (`chem-••••••`) in Student Management**.
3. **Adversarial Security & Accessibility Journey (`6.6s`)**: Reject invalid invitation token (`wrong-token-000`) → Activate account with valid invitation token → Verify `PortalModal` `Escape` close restores keyboard focus to trigger button (`toBeFocused()`) → Verify `Sign out` clears session and redirects `/settings` to `/login`.

---

## 3. Unverified Live Cloud Tests (External Blocker)

- Live PostgreSQL RLS multi-JWT penetration tests against a remote Supabase database (`NOT VERIFIED` — free-tier org slots full; Docker not installed locally).
- Live Edge Function HTTP `405` / `403` CORS / `429` rate-limit integration against Deno Deploy (`NOT VERIFIED` — pending Supabase project link).
- Live Vercel response header check (`curl -I` for CSP & HSTS) (`NOT VERIFIED` — Vercel CLI not logged in).
