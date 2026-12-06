# Next Actions & Remaining Manual Steps

## Completed Automatically
- Extracted and cleaned the repository from `Chemistry Academic Portal.make` (archived file preserved intact).
- Built the complete React 19 + TypeScript + Vite 8 + Tailwind CSS v4 frontend connected to `portalApi`.
- Wrote version-controlled PostgreSQL migrations (`initial_schema`, `rls_policies`, `storage_buckets`), `provision_first_admin.sql`, and the `admin-invite-student` Supabase Edge Function.
- Implemented real `pdfjs-dist` PDF canvas rendering, Spotlight Search (`Ctrl+K`), vertical glass Notification Center with persistent read state, Calendar Month/Week/Agenda + ICS export, and the 8-section Administration Workspace.
- Configured `vercel.json`, `.env.example`, and GitHub Actions CI (`.github/workflows/ci.yml`).
- Implemented and executed Vitest unit/security/integration tests and Playwright browser E2E tests.

## Blocked by External Account Authorization / Free-Tier Limits
1. **Create & Link a Dedicated Supabase Project**:
   - The Supabase CLI in this environment is signed in to an organization whose 2 active free-tier project slots are already occupied by unrelated projects (`CoCore.Lab` and `workout-helper-pro`), which were left untouched.
   - **Action Required**: Create a new free-tier Supabase project (or free a slot in your Supabase dashboard), then run:
     ```powershell
     supabase link --project-ref <YOUR_PROJECT_REF>
     supabase db push
     supabase functions deploy admin-invite-student
     ```
2. **Provision the First Department Administrator**:
   - **Action Required**: Create the first admin user in **Supabase Dashboard → Authentication → Users**, then edit and execute [provision_first_admin.sql](file:///C:/dev/Amrid%20Chemistry/supabase/scripts/provision_first_admin.sql) in the SQL Editor.
3. **Authenticate Vercel CLI & Deploy to Production**:
   - `vercel whoami` reported `login_required`.
   - **Action Required**: Run `vercel login`, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project Settings (or `.env.local` locally), and run `vercel --prod`.

## Requires Real Department Information
- Configure your institution's approved email domains (or keep invite-only mode) in **Administration → Settings** (`portal_settings.allowed_email_domains`).
- Upload real Chemistry Department PDFs, official College Calendar dates, NPTEL course rosters, and active internship listings using the Administration Workspace after connecting Supabase.
