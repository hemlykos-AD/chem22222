# Supabase Database, Triggers & Row-Level Security (RLS) Audit

**Migrations Audited**:
1. `supabase/migrations/202612030001_initial_chemistry_portal.sql`
2. `supabase/migrations/202612040001_security_hardening.sql`
3. `supabase/migrations/202612040002_zero_trust_security_hardening.sql` *(Created in this audit)*
4. `supabase/scripts/provision_first_admin.sql` *(Hardened in this audit)*

> [!WARNING]
> **Verification Boundary**: All SQL migrations, constraints, triggers, `SECURITY DEFINER` functions, and RLS policies have been statically audited line-by-line for PostgreSQL 15+/Supabase compatibility. Because the authenticated Supabase organization (`rhujnjwfrcaicodwfniw`) has no free project slots and Docker is not installed locally, **live execution against a running PostgreSQL instance is `NOT VERIFIED`** until a dedicated Supabase project is linked.

---

## 1. Table-by-Table RLS & Constraint Matrix (All 10 Public Tables)

| Table | RLS Enabled | `anon` Access | Active Student (`role='student', is_active=true`) | Active Admin (`role='admin', is_active=true`) | Deactivated User (`is_active=false`) | Hardening Added in `202612040002` |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `portal_settings` | Yes | None | `SELECT` row `id = 1` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | None | Singleton `CHECK (id = 1)` preserved |
| `profiles` | Yes | None | `SELECT` own row; `UPDATE` own `notification_preferences` only (column/value locked trigger/WITH CHECK prevents `role`, `is_active`, `email`, `student_id`, `academic_*` tampering) | `SELECT` all; `UPDATE` all | None (`is_active_user()` returns `false`) | `profiles_student_id_nonempty_chk` + `profiles_program_year_consistency_chk` |
| `student_invitations` | Yes | None | None (`0` policies for students — token secrets protected) | `ALL` (`is_active_admin()`) | None | `idx_unique_pending_invite_email`, `invitations_student_id_nonempty_chk`, `invitations_program_year_consistency_chk` |
| `academic_files` | Yes | None | `SELECT` (`is_active_user()`) | `ALL` (`is_active_admin()`) | None | `academic_files_program_year_consistency_chk`, `academic_files_storage_path_safe_chk` (`position('..' in storage_path) = 0`) |
| `internships` | Yes | None | `SELECT` where `status = 'published'` | `ALL` (`is_active_admin()`) | None | `AFTER DELETE` notification cleanup trigger |
| `nptel_courses` | Yes | None | `SELECT` where `status <> 'archived'` | `ALL` (`is_active_admin()`) | None | Unique `course_code`, date check |
| `nptel_enrollments` | Yes | None | `SELECT` own rows (`student_id = auth.uid()`) + RPC `get_my_course_group_enrollments()` for peer roster without leaking emails; `INSERT` own row only when `canSelfEnroll` | `ALL` (`is_active_admin()`) | None | Verified `SECURITY DEFINER` RPC `REVOKE PUBLIC` in `202612040001` |
| `nptel_reminders` | Yes | None | `SELECT` where `is_published = true` **AND parent course `status <> 'archived'`** | `ALL` (`is_active_admin()`) | None | Restricted archived-course reminders (`VULN-13`) + `AFTER DELETE` notification cleanup |
| `announcements` | Yes | None | `SELECT` where `is_published = true AND published_at <= now() AND (expires_at IS NULL OR expires_at > now())` | `ALL` (`is_active_admin()`) | None | `AFTER DELETE` notification cleanup trigger |
| `calendar_events` | Yes | None | `SELECT` where `is_published = true` | `ALL` (`is_active_admin()`) | None | End >= start `CHECK` preserved |
| `notifications` | Yes | None | `SELECT` where `target_course_id IS NULL OR is_enrolled_in_course(target_course_id)` | `ALL` (`is_active_admin()`) | None | Cleaned up automatically via `cleanup_source_notifications()` triggers |
| `notification_reads` | Yes | None | `SELECT`, `INSERT`, `DELETE` where `user_id = auth.uid() AND is_active_user()` | Own `user_id = auth.uid()` | None | Composite PK `(notification_id, user_id)` |
| `admin_audit_logs` | Yes | None | None | `SELECT` (`is_active_admin()`); `INSERT` (`is_active_admin() AND actor_id = auth.uid()`); **`UPDATE`/`DELETE` blocked by trigger** | None | Bound `actor_id = auth.uid()` + `prevent_audit_log_mutation()` (`VULN-13`) |

---

## 2. `SECURITY DEFINER` & Trigger Security Audit

| Function | `SECURITY DEFINER` | `search_path` Pinned | `PUBLIC` Execute Revoked | Audit Finding & Remediation |
| :--- | :---: | :---: | :---: | :--- |
| `public.handle_updated_at()` | No (`INVOKER`) | **Yes (`SET search_path = public`)** | N/A (Trigger) | Fixed mutable `search_path` warning (`VULN-13`). |
| `public.is_active_user()` | Yes | Yes (`public`) | **Yes (`authenticated` only)** | Revoked `PUBLIC` execution in `202612040002` (`VULN-13`). |
| `public.is_active_admin()` | Yes | Yes (`public`) | **Yes (`authenticated` only)** | Revoked `PUBLIC` execution in `202612040002` (`VULN-13`). |
| `public.is_enrolled_in_course(uuid)` | Yes | Yes (`public`) | **Yes (`authenticated` only)** | Revoked `PUBLIC` execution in `202612040002` (`VULN-13`). |
| `public.get_my_course_group_enrollments()` | Yes | Yes (`public`) | Yes (`authenticated` only) | Verified safe in `202612040001`: omits student emails for non-admins. |
| `public.handle_new_auth_user()` | Yes | Yes (`public`) | N/A (`auth.users` trigger) | Fixed bootstrap deadlock (`VULN-03`), blank `student_id` unique crash (`VULN-04`), and direct sign-up `invite_token` bypass (`VULN-05`). |
| `public.prevent_audit_log_mutation()` | No (`INVOKER`) | Yes (`public`) | N/A (`BEFORE UPDATE OR DELETE` trigger) | Added in `202612040002` to make `admin_audit_logs` tamper-evident / append-only. |
| `public.cleanup_source_notifications()` | Yes | Yes (`public`) | N/A (`AFTER DELETE` trigger) | Added in `202612040002` so deleting files, internships, announcements, or reminders removes dead notification rows. |

---

## 3. Database Security Findings Summary

1. **VULN-03 (Critical — Fixed)**: First-admin bootstrap deadlock in `handle_new_auth_user()` resolved via `raw_app_meta_data.bootstrap_admin` support + two-step `provision_first_admin.sql`.
2. **VULN-04 (High — Fixed)**: Empty-string `student_id` `UNIQUE` collision resolved via `nullif(btrim(...), '')`; UG/PG consistency `CHECK` constraints added across `profiles`, `student_invitations`, and `academic_files`.
3. **VULN-05 (High — Fixed)**: Direct `auth.signUp` without `invited_at` now strictly requires `raw_user_meta_data ->> 'invite_token'` to match a pending non-expired `student_invitations.invite_token` (unless domain allowlist explicitly permits open institutional domain onboarding).
4. **VULN-06 (High — Fixed)**: `storage.objects` `SELECT` restricted to published/non-expired parent records for students; `..` traversal blocked on `INSERT`/`UPDATE`.
5. **VULN-13 (Medium — Fixed)**: Revoked `PUBLIC` execute on helper functions, pinned `search_path` on `handle_updated_at()`, enforced `actor_id = auth.uid()` and append-only immutability on `admin_audit_logs`, added `idx_unique_pending_invite_email`, and filtered archived-course `nptel_reminders`.
