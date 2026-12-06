# Authentication & Authorization Security Audit

**Components Audited**:
- `src/lib/supabase.ts` (`evaluatePortalEnv`, `isSupabaseConfigured`, `isLocalPreviewAllowed`, `isMisconfiguredProduction`)
- `src/contexts/AuthContext.tsx` (`AuthProvider`, `signIn`, `signInPreviewRole`, `acceptInvitation`, `requestPasswordReset`, `signOut`, `refreshProfile`)
- `src/components/ProtectedRoute.tsx` (`RequireAuth`, `RequireAdmin`)
- `src/pages/LoginPage.tsx`
- `src/pages/SettingsPage.tsx`
- `src/lib/api/portalApi.ts` (`getSupabaseActorProfile`, `assertSupabaseAdmin`, `assertPreviewModeAllowed`)
- `supabase/migrations/202612040002_zero_trust_security_hardening.sql` (`handle_new_auth_user`)

---

## 1. Authentication Architecture & Zero-Trust Controls

| Control Area | Implementation & Verification |
| :--- | :--- |
| **Production Environment Fail-Closed (`VULN-08`)** | `evaluatePortalEnv()` disables `Local Preview Mode` in `PROD` builds unless `VITE_ENABLE_LOCAL_PREVIEW === "true"`. Missing Supabase credentials render `Portal Configuration Required` on `/login` and throw `PermissionDeniedError` in `portalApi.ts`. |
| **Student Invite Onboarding (`VULN-05`)** | `LoginPage.tsx` and `AuthContext.acceptInvitation` require a valid email, password (`>= 8` chars), and invitation token (`>= 6` chars), passing `invite_token` in `supabase.auth.signUp` metadata verified by `handle_new_auth_user()`. |
| **Open Redirect Defense (`VULN-07`)** | `LoginPage.tsx` passes `location.state?.from` through `sanitizeInternalRedirect()`, rejecting `//evil.com`, `/\evil.com`, `https://...`, `javascript:...`, CRLF/control chars, and `/login` loops. |
| **Account Enumeration Prevention (`VULN-12`)** | `requestPasswordReset()` validates email syntax and returns an identical confirmation string for both registered and unregistered addresses. |
| **Session Cache Isolation (`VULN-11`)** | `queryClient.clear()` executes on `signIn`, `signInPreviewRole`, `acceptInvitation`, `signOut`, `onAuthStateChange(null)`, and account deactivation. |
| **Deactivated User Lockout** | Checked at login (`signIn`), session restore (`init`), window `focus` / `visibilitychange` (`refreshProfile`), every API call (`getSupabaseActorProfile` / `assertPreviewActiveUser`), and every PostgreSQL RLS policy (`public.is_active_user()`). |
| **Stale Async Profile Guard (`VULN-11`)** | `requestSeqRef` monotonic sequence counter discards out-of-order `loadSupabaseProfile` responses if auth state changes mid-flight. |

---

## 2. Authorization Boundary Matrix

| Action / Resource | Unauthenticated | Active Student | Deactivated Student | Active Admin | Deactivated Admin |
| :--- | :---: | :---: | :---: | :---: | :---: |
| View `/`, `/repository`, `/internships`, `/nptel`, `/calendar`, `/announcements`, `/settings` | Redirect `/login` | Allowed | Locked out + signed out | Allowed | Locked out + signed out |
| View `/admin` UI (`RequireAdmin`) | Redirect `/login` | Blocked (`403` alert card) | Redirect `/login` | Allowed | Redirect `/login` |
| Read published PDFs, internships, active NPTEL, live announcements, calendar | Denied | Allowed | Denied | Allowed | Denied |
| Read future-scheduled or expired announcements | Denied | Denied (`BUG-17`) | Denied | Allowed (in Admin view) | Denied |
| Download attachment of `draft` internship or unpublished announcement/event | Denied | **Denied (`VULN-06`, `VULN-10`)** | Denied | Allowed | Denied |
| Upload/Update/Delete academic PDFs, internships, NPTEL, announcements, calendar | Denied | **Denied** (API + RLS) | Denied | Allowed + Audited | Denied |
| Self-enroll in NPTEL course (`allow_self_enroll = true`) | Denied | Own `student_id` only | Denied | Any student | Denied |
| Self-enroll in locked NPTEL course (`allow_self_enroll = false` & global false) | Denied | **Denied** | Denied | Allowed (Admin override) | Denied |
| Invite / Revoke / Activate / Deactivate students | Denied | **Denied** | Denied | Allowed (cannot self-deactivate) | Denied |
| Mutate own `role` or `is_active` on `profiles` | Denied | **Denied** (RLS `WITH CHECK`) | Denied | Cannot self-deactivate | Denied |

---

## 3. Findings Remediated in This Domain

- **VULN-03 (Critical)**: Fixed first-admin trigger deadlock in `handle_new_auth_user()` and `provision_first_admin.sql`.
- **VULN-05 (High)**: Enforced `invite_token` verification on direct `supabase.auth.signUp`.
- **VULN-07 (High)**: Blocked open redirects on `/login` via `sanitizeInternalRedirect`.
- **VULN-08 (High)**: Disabled implicit `Local Preview Mode` in unconfigured production builds.
- **VULN-11 (Medium)**: Cleared `QueryClient` cache on all auth transitions, added stale profile sequence cancellation, and added focus-based active-status re-verification.
- **VULN-12 (Medium)**: Eliminated password-reset account enumeration.
