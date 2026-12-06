# Security Audit & Access Control Report

## 1. Authentication & Onboarding
- **No Unrestricted Public Sign-Up**: In [202612030001_initial_schema.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030001_initial_schema.sql), `handle_new_auth_user()` rejects `auth.users` inserts unless the email matches an active `student_invitations` row or an admin-configured `portal_settings.allowed_email_domains` entry.
- **No Client-Side Role Self-Assignment**: `handle_new_auth_user()` unconditionally sets `role = 'student'`. There is no public endpoint or UI control to promote a student to administrator.
- **Inactive Account Handling**: Both `AuthContext` and database RLS (`is_active_user()`) immediately block deactivated accounts (`is_active = false`).
- **Admin Invitation Edge Function**: [supabase/functions/admin-invite-student/index.ts](file:///C:/dev/Amrid%20Chemistry/supabase/functions/admin-invite-student/index.ts) verifies the caller's JWT and `profiles.role = 'admin'` before using server-side `SUPABASE_SERVICE_ROLE_KEY`.

## 2. Database Row Level Security & Privilege Escalation Prevention
- RLS is enabled across all 13 tables in [202612030002_rls_policies.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030002_rls_policies.sql).
- `BEFORE UPDATE` trigger `prevent_profile_privilege_escalation()` prevents non-admin users from altering `role`, `is_active`, `academic_program`, `academic_year`, `student_id`, or `email`, even via direct Supabase REST API calls.
- Students can only read published/active records (`internships.status = 'published'`, published `announcements` within expiry, published `calendar_events`, non-archived `nptel_courses`).
- `notification_reads` is strictly scoped to `user_id = auth.uid()`.
- `nptel_enrollments` rejects student self-enrollment unless enabled on the course or globally by an administrator.

## 3. Storage Security
- All 4 storage buckets (`academic-resources`, `internship-attachments`, `announcement-attachments`, `calendar-attachments`) are private (`public = false`) in [202612030003_storage_buckets.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030003_storage_buckets.sql).
- Only active authenticated users may create signed download URLs (`SELECT` on `storage.objects`).
- Only active admins may upload, replace, or delete storage objects (`INSERT`/`UPDATE`/`DELETE`).
- Client-side validation (`validatePdfFile`, `validateAttachmentFile`) verifies `.pdf` extension, `application/pdf` MIME type, 25 MB limit, and `%PDF` magic bytes before upload; failed DB inserts automatically remove newly uploaded storage objects to prevent orphans.

## 4. Secret Handling
- Frontend code (`src/`) reads only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` via `import.meta.env`.
- Zero `SUPABASE_SERVICE_ROLE_KEY`, passwords, or tokens appear anywhere in `src/`, `.env.example`, or tracked files.
- `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), `*.make`, and test artifacts.

## 5. Remaining Risks / Post-Connect Verification
- Because no live Chemistry Portal Supabase project was linked in this workspace (the 2 free-tier slots in the logged-in Supabase org belong to unrelated existing apps), live PostgreSQL RLS execution against a remote Supabase instance must be verified once `supabase link && supabase db push` is run on the target project.
