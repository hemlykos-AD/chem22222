# OWASP Top 10 & ASVS Security Checklist

**Standard**: OWASP Top 10 (2021) + OWASP Application Security Verification Standard (ASVS v4.0.3 L2 applicable web controls)  
**Target**: Chemistry Academic Portal (`C:\dev\Amrid Chemistry`)

---

## OWASP Top 10 Assessment Matrix

| OWASP Category | Code Status | Local Test Status | Live Cloud Status | Key Controls & Remediations |
| :--- | :---: | :---: | :---: | :--- |
| **A01:2021 — Broken Access Control** | **PASS** | **PASS** | `NOT VERIFIED` | Protected routes (`RequireAuth`, `RequireAdmin`), API fail-fast admin checks (`assertSupabaseAdmin` / `assertPreviewAdmin`), RLS on all 10 tables, `storage.objects` published-record `EXISTS` binding (`VULN-06`), `downloadBucketAttachment` ownership check (`VULN-10`), `sanitizeInternalRedirect` (`VULN-07`), immutable `admin_audit_logs` (`VULN-13`). |
| **A02:2021 — Cryptographic Failures** | **PASS** | **PASS** | `NOT VERIFIED` | HSTS (`max-age=63072000; includeSubDomains; preload`) in `vercel.json`, HTTPS-only Supabase URL enforcement (`url.startsWith("https://")`), short-lived signed storage URLs (`180s`–`300s`), zero secrets in repo/bundle (`SECRET_HITS=0`), masked invite tokens in UI (`VULN-09`). |
| **A03:2021 — Injection** | **PASS** | **PASS** | `NOT VERIFIED` | Zero `dangerouslySetInnerHTML`, zero `eval()` / `new Function()`, `pdfjs-dist` `isEvalSupported: false` (`VULN-15`), parameterized PostgREST / RPC queries (no raw SQL string concatenation), CRLF header injection neutralized in `.ics` generator (`VULN-14`), strict `Content-Security-Policy` (`VULN-16`). |
| **A04:2021 — Insecure Design** | **PASS** | **PASS** | `NOT VERIFIED` | Invite-only student onboarding with token verification (`VULN-05`), safe two-step first-admin bootstrap (`VULN-03`), fail-closed production environment guard (`VULN-08`), per-admin invitation rate limiting (`20 / 10 min` in Edge Function). |
| **A05:2021 — Security Misconfiguration** | **PASS** | **PASS** | `NOT VERIFIED` | CSP, HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` in `vercel.json`; origin-allowlist CORS & `Cache-Control: no-store` on Edge Function (`VULN-09`); `SECURITY DEFINER` `search_path = public` + `REVOKE ALL FROM PUBLIC` (`VULN-13`); source maps disabled in prod (`sourcemap: isDev ? "inline" : false`). |
| **A06:2021 — Vulnerable and Outdated Components** | **PASS** | **PASS** | N/A | Upgraded `react-router` (`7.13.1` → `7.18.7`) and `vitest` (`3.2.7` → `4.1.12`), removed 4 unused packages (`VULN-01`, `VULN-02`). `pnpm audit` reports `0` known vulnerabilities across all severities. |
| **A07:2021 — Identification and Authentication Failures** | **PASS** | **PASS** | `NOT VERIFIED` | Eliminated password-reset email enumeration (`VULN-12`), enforced `QueryClient.clear()` on sign-out/switch (`VULN-11`), immediate session revocation on `is_active = false` including window focus re-validation (`AuthContext.tsx`). |
| **A08:2021 — Software and Data Integrity Failures** | **PASS** | **PASS** | `NOT VERIFIED` | Lockfile integrity (`pnpm-lock.yaml`), MIME + magic-byte file verification (`%PDF`, PNG, JPEG, `BEGIN:VCALENDAR`) before upload (`VULN-10`), database `CHECK` constraints for UG/PG consistency (`VULN-04`), append-only audit log trigger (`VULN-13`). |
| **A09:2021 — Security Logging and Monitoring Failures** | **PASS** | **PASS** | `NOT VERIFIED` | Every admin mutation writes to `admin_audit_logs` with `actor_id = auth.uid()` and `prevent_audit_log_mutation()` trigger; redacted raw DB errors and invite tokens from Edge Function responses and UI (`VULN-09`); `ErrorBoundary` suppresses stack trace leaks (`VULN-16`). External SIEM/Sentry recommended post-launch. |
| **A10:2021 — Server-Side Request Forgery (SSRF)** | **PASS** | **PASS** | `NOT VERIFIED` | Edge Function (`admin-invite-student`) makes zero user-controlled outbound HTTP requests; only communicates with fixed `Deno.env.get("SUPABASE_URL")`. External internship URLs are validated with `^https?://` and rendered as client-side `<a rel="noopener noreferrer">`. |

---

## Granular Control Checklist

- [x] **No hardcoded credentials, tokens, or service-role keys** in `src/`, `e2e/`, `supabase/`, or `dist/` (`SECRET_HITS=0`).
- [x] **No client-side trust for authorization**: every write operation is enforced by PostgreSQL RLS and Edge Function JWT + `profiles.role = 'admin' AND is_active = true`.
- [x] **Fail-closed production mode**: missing `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` blocks access instead of falling back to mock preview accounts.
- [x] **Private storage buckets**: all 4 buckets (`academic-resources`, `internship-attachments`, `announcement-attachments`, `calendar-attachments`) have `public = false` and time-limited signed URLs (`180s`–`300s`).
- [x] **File upload defense-in-depth**: extension + MIME type + byte size + magic-byte header signature + sanitized path segments + bucket `file_size_limit` & `allowed_mime_types`.
- [x] **Session isolation**: TanStack `QueryClient` cache cleared on every sign-in, invite activation, sign-out, and account deactivation.
- [ ] **Live cloud penetration verification**: Pending dedicated Supabase project provisioning and Vercel deployment (`NOT VERIFIED`).
