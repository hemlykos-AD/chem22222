# Final Deployment Report — Chemistry Academic Portal

## 1. Deployment Status
- **Live Production URL**: **Not deployed yet** (intentional compliance with safety rules).
- **Why Deployment Was Held**:
  1. `vercel whoami` returns `login_required` (`A new login is required. Run vercel login to continue.`).
  2. No dedicated Chemistry Academic Portal Supabase project has been linked yet (the logged-in Supabase organization's 2 active free-tier slots belong to `CoCore.Lab` and `workout-helper-pro`, which were not modified).
  3. Per engineering requirements: *"Never deploy an application that falsely appears production-ready while using Local Preview Mode."*

## 2. Hosting & CI Readiness Verified
- [vercel.json](file:///C:/dev/Amrid%20Chemistry/vercel.json) configures:
  - `installCommand`: `pnpm install --frozen-lockfile`
  - `buildCommand`: `pnpm run build`
  - `outputDirectory`: `dist`
  - SPA fallback rewrite (`/(.*) -> /index.html`) for direct route navigation (`/repository/:id`, `/nptel/:id`, `/internships/:id`, `/admin`, `/login`)
  - Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`)
- [.env.example](file:///C:/dev/Amrid%20Chemistry/.env.example) documents `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (and separates server-side `SUPABASE_SERVICE_ROLE_KEY`).
- [.github/workflows/ci.yml](file:///C:/dev/Amrid%20Chemistry/.github/workflows/ci.yml) runs `typecheck`, `test`, and `build` on push/PR to `main`.

## 3. Exact Production Deployment Steps (Run Once External Auth Is Provided)

### Step A — Provision & Configure Supabase Backend
1. Create a free-tier Supabase project (after freeing an active slot or using a dedicated organization).
2. Link and push migrations + Edge Function:
   ```powershell
   supabase link --project-ref <YOUR_PROJECT_REF>
   supabase db push
   supabase functions deploy admin-invite-student
   ```
3. Create the first admin in **Supabase Dashboard → Authentication → Users** and execute [provision_first_admin.sql](file:///C:/dev/Amrid%20Chemistry/supabase/scripts/provision_first_admin.sql) in the SQL Editor.
4. Configure **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL**: `https://<your-vercel-domain>.vercel.app`
   - **Redirect URLs**: `https://<your-vercel-domain>.vercel.app/login`, `http://127.0.0.1:5173/login`

### Step B — Deploy Frontend to Vercel
1. Authenticate Vercel CLI:
   ```powershell
   vercel login
   ```
2. Set environment variables in Vercel Project Settings (`Production` & `Preview`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Deploy production build:
   ```powershell
   vercel --prod
   ```
4. Verify live routes (`/login`, `/`, `/repository`, `/internships`, `/nptel`, `/calendar`, `/announcements`, `/settings`, `/admin`), Supabase Auth login, PDF upload/signed-URL preview, and zero browser console/network errors.
