# Final Security Audit — Chemistry Academic Portal

## 1. Authentication, Onboarding & Session Enforcement
- **Controlled Onboarding**: [202612030001_initial_schema.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030001_initial_schema.sql) enforces `handle_new_auth_user()` on `auth.users` inserts — rejecting sign-ups unless a matching active `student_invitations` row exists or the email domain is in `portal_settings.allowed_email_domains`.
- **Immutable Default Role**: `handle_new_auth_user()` always inserts `role = 'student'`. Admin promotion requires explicit server/SQL provisioning via [provision_first_admin.sql](file:///C:/dev/Amrid%20Chemistry/supabase/scripts/provision_first_admin.sql).
- **Inactive Account Lockout**: `AuthContext` checks `profile.is_active` and signs out deactivated users; database helper `is_active_user()` denies RLS queries to inactive accounts.
- **Server-Side Admin Invite Function**: [admin-invite-student](file:///C:/dev/Amrid%20Chemistry/supabase/functions/admin-invite-student/index.ts) authenticates the caller's JWT and verifies `profiles.role = 'admin' AND is_active = true` before invoking `auth.admin.inviteUserByEmail` with `SUPABASE_SERVICE_ROLE_KEY`.

## 2. Database RLS & Privilege-Escalation Prevention
- **RLS Enabled on All 13 Tables** ([202612030002_rls_policies.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030002_rls_policies.sql)).
- **Escalation Guard Trigger**: `prevent_profile_privilege_escalation()` prevents non-admin callers from updating `role`, `is_active`, `academic_program`, `academic_year`, `student_id`, or `email`.
- **Course Group Roster Privacy Fix**: [202612040001_course_group_roster_rpc.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612040001_course_group_roster_rpc.sql) introduces `get_my_course_group_enrollments()` so enrolled cohort peers can view classmate names, programme, year, and student code inside shared NPTEL course groups without opening `profiles` `SELECT` RLS or exposing classmate email addresses.
- **Role-Scoped Reads & Writes**:
  - Students cannot read `draft`/`archived` internships, unpublished/expired announcements, unpublished calendar events, `student_invitations`, or `admin_audit_logs`.
  - Students cannot upload/edit/delete repository PDFs, internships, NPTEL courses/reminders, announcements, calendar events, invitations, or portal settings.
  - `notification_reads` is strictly scoped to `user_id = auth.uid()`.

## 3. Private Storage & Upload Safety
- All 4 buckets (`academic-resources`, `internship-attachments`, `announcement-attachments`, `calendar-attachments`) set `public = false` ([202612030003_storage_buckets.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030003_storage_buckets.sql)).
- Downloads/previews require authenticated `createSignedUrl` access; uploads/updates/deletes require `is_active_admin()`.
- Client-side validation checks `.pdf` extension, `application/pdf` MIME, 25 MB limit, and `%PDF` magic bytes; failed database inserts delete newly uploaded storage objects to avoid orphans.

## 4. Secret Hygiene & Security Headers
- Frontend `src/` scan for `SERVICE_ROLE`, `service_role`, `eyJhbGci`, `sk_live` returned **0 matches**.
- [vercel.json](file:///C:/dev/Amrid%20Chemistry/vercel.json) enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.

## 5. Verification Boundary
- Application-layer role enforcement (`PermissionDeniedError`), route guards (`<RequireAdmin>`), escalation rejections, and inactive account lockouts are verified in [security.test.ts](file:///C:/dev/Amrid%20Chemistry/src/__tests__/security.test.ts) and [portal.spec.ts](file:///C:/dev/Amrid%20Chemistry/e2e/portal.spec.ts).
- Live remote PostgreSQL RLS execution remains to be verified once `supabase db push` is run against a dedicated Supabase project.
