# Final Database Report — Chemistry Academic Portal

## 1. Remote Connection & Provisioning Status
- **Connected Remote Chemistry Database**: **Not yet linked/provisioned** in this environment.
- **Verified Supabase CLI State (`supabase projects list`)**:
  - Authenticated to organization `rhujnjwfrcaicodwfniw`.
  - Active free-tier projects in this org: `CoCore.Lab` (`neehjnfblnehtmataqsp`) and `workout-helper-pro` (`egefeiuyktelihsbbzyt`).
  - Inactive projects: `Critter Connect`, `Pico`.
  - None of these projects belong to Chemistry Academic Portal; they were left completely untouched, and no paid infrastructure was created.
- **Local Docker**: Not installed in this environment (`docker` command unavailable).

## 2. Version-Controlled Migrations Ready to Push (`supabase/migrations/`)

| Order | File | Contents |
|---|---|---|
| 1 | [202612030001_initial_schema.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030001_initial_schema.sql) | 13 relational tables, foreign keys, check constraints, GIN full-text & B-tree indexes, `handle_updated_at()`, `prevent_profile_privilege_escalation()`, invite/domain-enforcing `handle_new_auth_user()`, and 4 notification broadcast triggers |
| 2 | [202612030002_rls_policies.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030002_rls_policies.sql) | `is_active_user()`, `is_active_admin()`, `is_enrolled_in_course()` `SECURITY DEFINER` helpers and strict RLS policies across all 13 tables |
| 3 | [202612030003_storage_buckets.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030003_storage_buckets.sql) | 4 private buckets (`academic-resources`, `internship-attachments`, `announcement-attachments`, `calendar-attachments`) + authenticated `SELECT` and admin-only `INSERT/UPDATE/DELETE` policies |
| 4 | [202612040001_course_group_roster_rpc.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612040001_course_group_roster_rpc.sql) | `get_my_course_group_enrollments()` `SECURITY DEFINER` RPC returning shared NPTEL course group member names/years/IDs to cohort peers without exposing `profiles.email` or opening `profiles` `SELECT` RLS |

## 3. Edge Functions & Bootstrap Scripts
- [supabase/functions/admin-invite-student/index.ts](file:///C:/dev/Amrid%20Chemistry/supabase/functions/admin-invite-student/index.ts) — Verifies caller JWT belongs to an active admin profile before calling `auth.admin.inviteUserByEmail` with server-side `SUPABASE_SERVICE_ROLE_KEY`.
- [supabase/scripts/provision_first_admin.sql](file:///C:/dev/Amrid%20Chemistry/supabase/scripts/provision_first_admin.sql) — Safe SQL Editor script to assign `role = 'admin'` to the first department administrator after creating them in **Supabase Auth → Users**.

## 4. Exact Commands to Provision & Verify Live Database
Once a dedicated free-tier Supabase project is available:
```powershell
supabase link --project-ref <YOUR_PROJECT_REF>
supabase db push
supabase functions deploy admin-invite-student
```
Then execute [provision_first_admin.sql](file:///C:/dev/Amrid%20Chemistry/supabase/scripts/provision_first_admin.sql) in the Supabase SQL Editor and verify RLS policies in the SQL Editor / application using separate Student and Admin sessions.
