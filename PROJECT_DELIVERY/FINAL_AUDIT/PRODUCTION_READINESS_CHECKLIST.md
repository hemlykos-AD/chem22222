# Production Readiness Checklist & Cloud Provisioning Runbook

**Overall Codebase Status**: **READY FOR PRODUCTION PROVISIONING**  
**Cloud Live Status**: **PENDING EXTERNAL SUPABASE PROJECT SLOT & VERCEL AUTHENTICATION**

---

## 1. Pre-Deployment Engineering Gates (Verified Locally)

- [x] **TypeScript Strict Mode (`pnpm typecheck`)**: `0` errors (`EXIT_TSC=0`).
- [x] **Unit, Security & Integration Suite (`pnpm test`)**: `30 / 30` passed (`EXIT_TEST=0`).
- [x] **Production Bundle (`pnpm build`)**: `EXIT_BUILD=0` (`1.02s`), lazy-split chunks, source maps disabled in prod.
- [x] **End-to-End Browser Journeys (`pnpm test:e2e`)**: `3 / 3` passed across `1920x1080`, `1366x768`, `768x1024`, and `390x844` (`EXIT_E2E=0`).
- [x] **Dependency Vulnerability Audit (`pnpm audit`)**: `0` known vulnerabilities (`EXIT_AUDIT=0`).
- [x] **Secret & Bundle Hygiene Scan**: `0` service-role keys, JWTs, or PATs in `src/`, `e2e/`, `supabase/`, or `dist/` (`SECRET_HITS=0`).
- [x] **Fail-Closed Production Guard**: Verified `evaluatePortalEnv()` disables `Local Preview Mode` in `PROD` when env vars are missing unless `VITE_ENABLE_LOCAL_PREVIEW=true` is explicitly set.
- [x] **Security Headers (`vercel.json`)**: HSTS, CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` configured.

---

## 2. Exact External Blockers

1. **Supabase Free-Tier Project Quota**:
   - Authenticated Supabase CLI organization `rhujnjwfrcaicodwfniw` currently has both free-tier active project slots occupied by unrelated projects (`CoCore.Lab`, `workout-helper-pro`).
   - Per strict safety rules, unrelated projects were never modified or linked.
2. **Vercel CLI Authentication**:
   - `vercel whoami` reports no active CLI credentials (`vercel login` required).

---

## 3. Step-by-Step Production Launch Runbook (For Operator)

Once a dedicated Supabase project (`<PROJECT_REF>`) is created (either by freeing/pausing an unused project slot or creating a project in the Chemistry Department's organization) and Vercel CLI is authenticated:

### Step 1 — Link Dedicated Supabase Project & Push All 3 Migrations
```powershell
npx supabase link --project-ref <PROJECT_REF>
npx supabase db push
```
*(Applies `202612030001_initial_chemistry_portal.sql`, `202612040001_security_hardening.sql`, and `202612040002_zero_trust_security_hardening.sql` in exact chronological order.)*

### Step 2 — Configure Edge Function Secrets & Deploy `admin-invite-student`
```powershell
npx supabase secrets set SITE_URL="https://<your-production-domain>" ALLOWED_ORIGINS="https://<your-production-domain>"
npx supabase functions deploy admin-invite-student
```

### Step 3 — Bootstrap the First Department Administrator
1. Open the Supabase SQL Editor for `<PROJECT_REF>`.
2. Edit `v_admin_email` and `v_admin_name` in `supabase/scripts/provision_first_admin.sql` and run it once (pre-seeds the admin invitation).
3. Sign up with that email via the portal (or create the user in **Authentication -> Users**), then run `provision_first_admin.sql` a second time to promote `role = 'admin'`.

### Step 4 — Configure Supabase Auth Dashboard Settings
- Keep **Confirm email** enabled under **Authentication -> Providers -> Email**.
- Configure custom institutional SMTP (e.g., Resend / SES / institutional relay) so invitation and password-reset emails deliver reliably beyond Supabase's default dev rate limit.
- Set **Site URL** to `https://<your-production-domain>`.

### Step 5 — Deploy Frontend to Vercel
```powershell
npx vercel login
npx vercel link
# Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel Project Environment Variables (Production + Preview)
# Do NOT set VITE_ENABLE_LOCAL_PREVIEW in Production, and NEVER add SUPABASE_SERVICE_ROLE_KEY to Vercel!
npx vercel --prod
```

### Step 6 — Post-Deploy Live Verification Gate
- [ ] Run `curl -I https://<your-production-domain>` and confirm `Strict-Transport-Security`, `Content-Security-Policy`, and `X-Frame-Options: DENY` headers are present.
- [ ] Sign in as a real Student account and verify `POST`/`DELETE` against PostgREST `academic_files`, `internships`, and `student_invitations` return `403`/RLS denial.
- [ ] Sign in as Department Administrator, invite a test student via `admin-invite-student`, upload a sample PDF, preview it in `/repository/:id`, and verify the `admin_audit_logs` entry.
