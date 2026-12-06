# Deployment & Hosting Guide

## Architecture
- **Frontend Hosting**: Vercel (`dist/` static SPA with React Router fallback configured in [vercel.json](file:///C:/dev/Amrid%20Chemistry/vercel.json))
- **Backend Platform**: Supabase (PostgreSQL 17, Auth, RLS, Private Storage, Edge Functions)
- **CI Pipeline**: GitHub Actions ([ci.yml](file:///C:/dev/Amrid%20Chemistry/.github/workflows/ci.yml))

## Step 1 — Supabase Setup
1. Create a dedicated Supabase project for the Chemistry Academic Portal (free tier).
2. Run migrations and deploy the Edge Function:
   ```powershell
   supabase link --project-ref <YOUR_PROJECT_REF>
   supabase db push
   supabase functions deploy admin-invite-student
   ```
3. In **Supabase Dashboard → Authentication → URL Configuration**, set:
   - **Site URL**: `https://<your-vercel-domain>.vercel.app`
   - **Redirect URLs**: `https://<your-vercel-domain>.vercel.app/login`, `http://127.0.0.1:5173/login`
4. Provision the first administrator using [provision_first_admin.sql](file:///C:/dev/Amrid%20Chemistry/supabase/scripts/provision_first_admin.sql).

## Step 2 — Local Environment Configuration
Copy [.env.example](file:///C:/dev/Amrid%20Chemistry/.env.example) to `.env.local` (never commit `.env*`):

```env
VITE_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<YOUR_SUPABASE_ANON_KEY>
```

When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are absent, the application runs in **Local Preview Mode** (explicitly badged in the UI) so features can be inspected locally without mocking a live Supabase connection. When configured, it connects directly to Supabase Auth, PostgreSQL, and Storage.

## Step 3 — Vercel Deployment
1. Authenticate the Vercel CLI (or import the GitHub repository in the Vercel dashboard):
   ```powershell
   vercel login
   ```
2. Set the public environment variables in Vercel Project Settings (Production & Preview):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Deploy:
   ```powershell
   vercel --prod
   ```

[vercel.json](file:///C:/dev/Amrid%20Chemistry/vercel.json) already configures:
- `installCommand`: `pnpm install --frozen-lockfile`
- `buildCommand`: `pnpm run build`
- `outputDirectory`: `dist`
- SPA catch-all rewrite (`/(.*) -> /index.html`)
- Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`)
