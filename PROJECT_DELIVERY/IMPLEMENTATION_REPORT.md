# Implementation Report — Chemistry Academic Portal

## 1. Executive Summary
The Chemistry Academic Portal has been engineered from the initial static Figma Make UI archive ([Chemistry Academic Portal.make](file:///C:/dev/Amrid%20Chemistry/Chemistry%20Academic%20Portal.make), preserved untouched) into a full-featured, role-enforced React + TypeScript + Supabase application. All original Apple-inspired Liquid Glass styling, spring animations, light/dark/system appearance modes, Spotlight search (`Ctrl+K` / `Cmd+K`), and vertical glass Notification Center dropdown have been preserved and connected to a real async service layer.

## 2. Architecture & Key Decisions
- **Frontend Stack**: React 19, Vite 8, TypeScript 5.9 (`strict: true`), Tailwind CSS v4, React Router 7 (lazy route code-splitting), TanStack Query 5, `motion`, `lucide-react`, `zod`, `pdfjs-dist`.
- **Backend & Database**: Complete Supabase PostgreSQL 17 schema, Row Level Security policies, 4 private storage buckets, server-side triggers, and `admin-invite-student` Edge Function.
- **Clean Separation of Live vs Local Preview Mode**:
  - When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured in `.env.local` or Vercel, [portalApi.ts](file:///C:/dev/Amrid%20Chemistry/src/lib/api/portalApi.ts) and [AuthContext.tsx](file:///C:/dev/Amrid%20Chemistry/src/contexts/AuthContext.tsx) execute exclusively against live Supabase Auth, PostgreSQL, Storage, and Edge Functions.
  - When those environment variables are absent, the app enters an explicitly badged **Local Preview Mode** backed by [localPreviewStore.ts](file:///C:/dev/Amrid%20Chemistry/src/lib/api/localPreviewStore.ts) (`localStorage`) that enforces identical role checks (`PermissionDeniedError` for student writes) and renders real binary PDFs generated via [samplePdf.ts](file:///C:/dev/Amrid%20Chemistry/src/lib/samplePdf.ts).

## 3. Modules & Files Implemented

### Database & Edge Functions
- [supabase/config.toml](file:///C:/dev/Amrid%20Chemistry/supabase/config.toml)
- [supabase/migrations/202612030001_initial_schema.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030001_initial_schema.sql)
- [supabase/migrations/202612030002_rls_policies.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030002_rls_policies.sql)
- [supabase/migrations/202612030003_storage_buckets.sql](file:///C:/dev/Amrid%20Chemistry/supabase/migrations/202612030003_storage_buckets.sql)
- [supabase/scripts/provision_first_admin.sql](file:///C:/dev/Amrid%20Chemistry/supabase/scripts/provision_first_admin.sql)
- [supabase/functions/admin-invite-student/index.ts](file:///C:/dev/Amrid%20Chemistry/supabase/functions/admin-invite-student/index.ts)

### Core Libraries, Auth & Shell
- [src/lib/types.ts](file:///C:/dev/Amrid%20Chemistry/src/lib/types.ts) — Domain types & academic constants (`UG 1st Year`–`PG 2nd Year`).
- [src/lib/supabase.ts](file:///C:/dev/Amrid%20Chemistry/src/lib/supabase.ts) — Public Supabase client initialization.
- [src/lib/validation.ts](file:///C:/dev/Amrid%20Chemistry/src/lib/validation.ts) — Zod schemas, PDF magic-byte/size validation, URL validation, deadline phase derivation, ICS calendar generator, search filtering, NPTEL course grouping.
- [src/lib/samplePdf.ts](file:///C:/dev/Amrid%20Chemistry/src/lib/samplePdf.ts) — Self-contained multi-page PDF generator for preview mode.
- [src/lib/api/localPreviewStore.ts](file:///C:/dev/Amrid%20Chemistry/src/lib/api/localPreviewStore.ts) & [src/lib/api/portalApi.ts](file:///C:/dev/Amrid%20Chemistry/src/lib/api/portalApi.ts) — Unified backend/preview data layer with orphan storage cleanup.
- [src/contexts/AuthContext.tsx](file:///C:/dev/Amrid%20Chemistry/src/contexts/AuthContext.tsx) & [src/components/ProtectedRoute.tsx](file:///C:/dev/Amrid%20Chemistry/src/components/ProtectedRoute.tsx) — Session persistence, invite activation, password reset, inactive account enforcement, and admin route protection.
- [src/components/AppShell.tsx](file:///C:/dev/Amrid%20Chemistry/src/components/AppShell.tsx) — Sidebar with conditional Admin link, Spotlight universal search (`Ctrl+K`), vertical glass Notification Center with persistent read states, and Light/Dark/System appearance control.

### Application Pages
- [src/pages/LoginPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/LoginPage.tsx) — Sign in, invite activation, password reset, and preview role switcher.
- [src/pages/DashboardPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/DashboardPage.tsx) — Personalized greeting, today's schedule, aggregated deadlines, recent announcements, and recent PDFs.
- [src/pages/RepositoryPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/RepositoryPage.tsx) & [src/pages/PdfViewerPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/PdfViewerPage.tsx) — 5 academic year tabs, PYQ/Notes subfolders, semester/subject/sort filters, list/grid views, download history, and `pdfjs-dist` canvas viewer (pagination, zoom, fit-width, fullscreen, download).
- [src/pages/InternshipsPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/InternshipsPage.tsx) & [src/pages/InternshipDetailPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/InternshipDetailPage.tsx) — Auto-derived active/upcoming/closing-soon/expired status, institution & eligibility filters, attachment downloads.
- [src/pages/NptelPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/NptelPage.tsx) & [src/pages/CourseDetailPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/CourseDetailPage.tsx) — Coordinated courses, cohort group membership, exam & fee deadlines, course reminders, admin-gated self-enrollment.
- [src/pages/CalendarPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/CalendarPage.tsx) — Month, Week, and Agenda views; College vs Chemistry Department distinction; overlapping event support; ICS export; attachment downloads.
- [src/pages/AnnouncementsPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/AnnouncementsPage.tsx) & [src/pages/SettingsPage.tsx](file:///C:/dev/Amrid%20Chemistry/src/pages/SettingsPage.tsx) — Circular feed with read tracking and user settings.
- [src/pages/admin/](file:///C:/dev/Amrid%20Chemistry/src/pages/admin/AdminPage.tsx) — 8-panel Administration Workspace (Overview, Student Management, Academic Repository, Internship Management, NPTEL Management, Calendar Management with Assisted College Calendar Import, Announcements, Portal Settings).

### Hosting, CI & Tests
- [vercel.json](file:///C:/dev/Amrid%20Chemistry/vercel.json), [.env.example](file:///C:/dev/Amrid%20Chemistry/.env.example), [.github/workflows/ci.yml](file:///C:/dev/Amrid%20Chemistry/.github/workflows/ci.yml)
- [src/__tests__/](file:///C:/dev/Amrid%20Chemistry/src/__tests__/validation.test.ts) & [e2e/portal.spec.ts](file:///C:/dev/Amrid%20Chemistry/e2e/portal.spec.ts)
