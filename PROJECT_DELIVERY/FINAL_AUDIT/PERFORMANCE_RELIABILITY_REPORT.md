# Performance, Bundle & Reliability Audit Report

**Target**: Chemistry Academic Portal (`C:\dev\Amrid Chemistry`)  
**Build Tooling**: Vite `8.1.7` + TypeScript `5.7` + React `19.2.3` + TanStack Query `5.90.12`

---

## 1. Production Build & Chunk Profiling (`pnpm build`)

Verified output from `vite build` (`1.02s`, `EXIT_BUILD=0`):

| Asset / Chunk | Raw Size | Gzip Size | Notes |
| :--- | ---: | ---: | :--- |
| `dist/index.html` | `1.12 kB` | `0.49 kB` | App shell HTML |
| `dist/assets/index-*.css` | `95.75 kB` | `17.92 kB` | Complete Apple Liquid Glass design tokens, dark/light themes, responsive rules |
| `dist/assets/index-*.js` | `240.66 kB` | `67.58 kB` | Core app shell, contexts, validation, API client |
| `dist/assets/vendor-react-*.js` | `277.31 kB` | `88.19 kB` | React 19 + React DOM + React Router `7.18.7` (long-term cacheable) |
| `dist/assets/vendor-supabase-*.js` | `219.13 kB` | `56.82 kB` | `@supabase/supabase-js` (isolated vendor chunk) |
| `dist/assets/vendor-motion-*.js` | `145.95 kB` | `49.14 kB` | `motion` spring physics engine |
| `dist/assets/AdminPage-*.js` | `67.37 kB` | `12.32 kB` | Lazy-loaded only for Department Administrators |
| `dist/assets/PdfViewerPage-*.js` | `6.62 kB` | `2.49 kB` | Lazy-loaded route wrapper |
| `dist/assets/vendor-pdf-*.js` | `330.16 kB` | `97.30 kB` | Lazy-loaded only when opening `/repository/:id` |
| `dist/assets/pdf.worker.min-*.mjs` | `1,375.83 kB` | *(Web Worker)* | Dedicated off-main-thread PDF worker loaded on demand |
| Route chunks (`Dashboard`, `Calendar`, `Repository`, `Internships`, `Settings`, `CourseDetail`, `Announcements`, `InternshipDetail`, `Nptel`) | `4.00–9.62 kB` each | `1.47–2.99 kB` each | Code-split per route via `React.lazy` in `src/app/routes.tsx` |

---

## 2. Performance & Reliability Defects Fixed

### 2.1 Universal Spotlight Search Per-Keystroke Query Fan-Out (`BUG-17E`)
- **Affected Component**: `SearchCommand` in `src/components/AppShell.tsx` + `src/lib/api/portalApi.ts` (`getSearchIndex`)
- **Problem**: `SearchCommand` previously used `queryKey: ["universal-search", query]` calling `portalApi.searchAll(query)` on every single keystroke. Because `searchAll` executed 5 parallel queries (`academic_files`, `internships`, `nptel_courses` + `enrollments` + `reminders` = 7 DB calls total), typing a 10-letter search term triggered up to **70 database requests**.
- **Fix Applied**: Extracted `portalApi.getSearchIndex()` cached once per modal session under `queryKey: ["universal-search-index", profile?.id]` (`staleTime: 30_000`) and computed `filterSearchResults(indexItems, query, 9)` synchronously via `useMemo` on keystrokes (`0` extra network requests while typing).
- **Verification**: Verified in `e2e/portal.spec.ts` (`Control+k` Spotlight Search) and `pnpm test`.

### 2.2 PDF.js Concurrent Canvas Render Cancellation & Memory Cleanup (`VULN-15`)
- **Affected Component**: `src/pages/PdfViewerPage.tsx`
- **Problem**: Rapidly changing zoom (`+`/`-`/`Fit width`) or pages started overlapping `pdfPage.render()` tasks on the same `<canvas>`, risking PDF.js canvas lock exceptions, and unmount cleanup only destroyed `PDFDocumentProxy` without cancelling active `RenderTask`s.
- **Fix Applied**: Stored active `RenderTask` in `renderTaskRef`, cancelled prior tasks before starting a new render and in `useEffect` cleanup, ignored `RenderingCancelledException`, and preserved `pdfDoc.destroy()` + `URL.revokeObjectURL` cleanup.

### 2.3 Fault Isolation via Multi-Level React Error Boundaries (`VULN-16`)
- **Affected Component**: `src/components/ErrorBoundary.tsx`, `src/app/App.tsx`, `src/components/AppShell.tsx`
- **Problem**: Any unhandled render error crashed the entire SPA to a white screen.
- **Fix Applied**: Wrapped both the root `<App />` and `<Outlet />` inside `<AppShell />` with `ErrorBoundary`, preserving sidebar navigation, search, notifications, and a one-click `"Try again"` recovery button if an individual route throws.

### 2.4 Stale Auth Request Cancellation (`VULN-11`)
- **Affected Component**: `src/contexts/AuthContext.tsx`
- **Fix Applied**: Added monotonic `requestSeqRef` tracking in `loadSupabaseProfile` so slow network responses from a superseded session cannot overwrite current user state.
