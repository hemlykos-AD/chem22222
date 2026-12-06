# Supabase Edge Function Security Audit

**Function Audited**: `supabase/functions/admin-invite-student/index.ts`  
**UI Caller Audited**: `src/lib/api/portalApi.ts` (`inviteStudent`) & `src/pages/admin/AdminStudentsPanel.tsx`

---

## 1. Zero-Trust Threat Model for `admin-invite-student`

`admin-invite-student` is the **only** component in the architecture that accesses `SUPABASE_SERVICE_ROLE_KEY` (required to invoke `supabaseAdmin.auth.admin.inviteUserByEmail`). Consequently, any weakness in method handling, CORS, caller authentication, authorization, input validation, rate limiting, or response serialization would carry elevated blast radius.

---

## 2. Security Controls Audited & Hardened (`VULN-09`)

| Security Control | Pre-Audit State | Post-Remediation State (`index.ts`) |
| :--- | :--- | :--- |
| **HTTP Method Restriction** | Accepted `OPTIONS` + fell through for `GET`/`PUT`/`DELETE` | Strict `OPTIONS` (`204`) and `POST` only; all other methods return `405 Method Not Allowed` with `Allow: POST, OPTIONS`. |
| **CORS Policy** | Wildcard `Access-Control-Allow-Origin: *` | Origin allowlist parsed from `ALLOWED_ORIGINS` / `SITE_URL` env vars (+ `http://localhost:*` / `http://127.0.0.1:*` for local dev) with `Vary: Origin`. Disallowed browser origins receive `403`. |
| **JWT & Active Admin Check** | Checked `auth.getUser()` + `profiles` `role === "admin" && is_active` | Preserved and hardened: requires `Bearer` header, validates JWT via user-scoped anon client, then verifies `role === "admin" && is_active === true` via `supabaseAdmin`. |
| **Secret Isolation** | `SUPABASE_SERVICE_ROLE_KEY` read via `Deno.env.get` | Verified: zero service-role references outside `supabase/functions/admin-invite-student/index.ts`; returns generic `500` if env vars are missing. |
| **Rate Limiting** | None (unbounded invitation email dispatch) | DB-backed sliding-window check against `admin_audit_logs`: max **`20` `invite_student` actions per `10 minutes` per admin** (`429 Too Many Requests`). |
| **Input & UG/PG Validation** | Basic `email.includes("@")` & `fullName.length < 2` | Strict regex email validation (`<= 254` chars), `full_name` (`2..120` chars), `student_id` (`<= 40` chars, normalized to `null` when blank), enum check on `academic_program` & `academic_year`, and UG/PG consistency check (`isProgramMatchingYear`). |
| **Institutional Domain Policy** | Not checked in Edge Function | Queries `portal_settings.allowed_email_domains`; rejects unapproved email domains with `400` when domain allowlist is non-empty. |
| **Duplicate / Conflict Handling** | Relied on raw insert / Auth error | Explicit `409 Conflict` check against both existing `profiles` and pending `student_invitations`. |
| **Token & Error Redaction** | Returned raw `invitation.invite_token` and raw `insertErr.message` in JSON | Redacts `invite_token` (`""`) from HTTP response body, adds `Cache-Control: no-store`, and returns generic safe error messages on DB failures. Also masked `invite_token` in `AdminStudentsPanel.tsx`. |
| **Orphan Invite Rollback** | Marked `revoked` on `inviteErr` | Preserved: marks `student_invitations.status = 'revoked'` if `auth.admin.inviteUserByEmail` fails, and records `admin_audit_logs` entry on success. |

---

## 3. Verification Status

- **Static TypeScript / Deno Security Review**: Passed.
- **Client Parity & Adversarial Tests**: Domain restriction, UG/PG mismatch, duplicate pending invite rejection, and UI token masking verified in `src/__tests__/security.test.ts` and `e2e/portal.spec.ts` (`EXIT_TEST=0`, `EXIT_E2E=0`).
- **Live Cloud Deployment**: `NOT VERIFIED` — requires linking a dedicated Supabase project (`npx supabase functions deploy admin-invite-student`) and setting `SITE_URL` / `ALLOWED_ORIGINS` secrets.
