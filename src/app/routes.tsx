import { Suspense, lazy } from "react";
import { createBrowserRouter } from "react-router";
import { AppShell } from "../components/AppShell";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { RequireAdmin, RequireAuth } from "../components/ProtectedRoute";
import { LoginPage } from "../pages/LoginPage";

const DashboardPage = lazy(() =>
  import("../pages/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const RepositoryPage = lazy(() =>
  import("../pages/RepositoryPage").then((m) => ({ default: m.RepositoryPage })),
);
const PdfViewerPage = lazy(() =>
  import("../pages/PdfViewerPage").then((m) => ({ default: m.PdfViewerPage })),
);
const InternshipsPage = lazy(() =>
  import("../pages/InternshipsPage").then((m) => ({ default: m.InternshipsPage })),
);
const InternshipDetailPage = lazy(() =>
  import("../pages/InternshipDetailPage").then((m) => ({ default: m.InternshipDetailPage })),
);
const NptelPage = lazy(() => import("../pages/NptelPage").then((m) => ({ default: m.NptelPage })));
const CourseDetailPage = lazy(() =>
  import("../pages/CourseDetailPage").then((m) => ({ default: m.CourseDetailPage })),
);
const CalendarPage = lazy(() =>
  import("../pages/CalendarPage").then((m) => ({ default: m.CalendarPage })),
);
const AnnouncementsPage = lazy(() =>
  import("../pages/AnnouncementsPage").then((m) => ({ default: m.AnnouncementsPage })),
);
const SettingsPage = lazy(() =>
  import("../pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);
const AdminPage = lazy(() =>
  import("../pages/admin/AdminPage").then((m) => ({ default: m.AdminPage })),
);
const NotFoundPage = lazy(() =>
  import("../pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage })),
);

function LazyPage({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={4} label="Loading view" />}>{children}</Suspense>
  );
}

export const router = createBrowserRouter([
  {
    path: "/login",
    Component: LoginPage,
  },
  {
    path: "/",
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      {
        index: true,
        element: (
          <LazyPage>
            <DashboardPage />
          </LazyPage>
        ),
      },
      {
        path: "repository",
        element: (
          <LazyPage>
            <RepositoryPage />
          </LazyPage>
        ),
      },
      {
        path: "repository/:id",
        element: (
          <LazyPage>
            <PdfViewerPage />
          </LazyPage>
        ),
      },
      {
        path: "internships",
        element: (
          <LazyPage>
            <InternshipsPage />
          </LazyPage>
        ),
      },
      {
        path: "internships/:id",
        element: (
          <LazyPage>
            <InternshipDetailPage />
          </LazyPage>
        ),
      },
      {
        path: "nptel",
        element: (
          <LazyPage>
            <NptelPage />
          </LazyPage>
        ),
      },
      {
        path: "nptel/:id",
        element: (
          <LazyPage>
            <CourseDetailPage />
          </LazyPage>
        ),
      },
      {
        path: "calendar",
        element: (
          <LazyPage>
            <CalendarPage />
          </LazyPage>
        ),
      },
      {
        path: "announcements",
        element: (
          <LazyPage>
            <AnnouncementsPage />
          </LazyPage>
        ),
      },
      {
        path: "settings",
        element: (
          <LazyPage>
            <SettingsPage />
          </LazyPage>
        ),
      },
      {
        path: "admin",
        element: (
          <RequireAdmin>
            <LazyPage>
              <AdminPage />
            </LazyPage>
          </RequireAdmin>
        ),
      },
      {
        path: "*",
        element: (
          <LazyPage>
            <NotFoundPage />
          </LazyPage>
        ),
      },
    ],
  },
]);
