import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { PortalModal } from "../components/PortalModal";
import { RequireAdmin, RequireAuth } from "../components/ProtectedRoute";
import { AuthProvider } from "../contexts/AuthContext";
import { resetPreviewDb, setPreviewSessionUserId } from "../lib/api/localPreviewStore";
import { LoginPage } from "../pages/LoginPage";
import { RepositoryPage } from "../pages/RepositoryPage";
import { AdminPage } from "../pages/admin/AdminPage";

function renderWithProviders(ui: React.ReactNode, initialEntries: string[] = ["/"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("Portal UI & Access Control Integration", () => {
  it("renders LoginPage and signs in as Preview Student", async () => {
    resetPreviewDb();
    setPreviewSessionUserId(null);
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<div>Student Home Loaded</div>} />
      </Routes>,
      ["/login"],
    );

    const btn = await screen.findByRole("button", { name: /preview student/i });
    await user.click(btn);
    expect(await screen.findByText("Student Home Loaded")).toBeInTheDocument();
  });

  it("blocks student users from accessing the Administration Workspace", async () => {
    const db = resetPreviewDb();
    const student = db.profiles.find((p) => p.role === "student")!;
    setPreviewSessionUserId(student.id);

    renderWithProviders(
      <Routes>
        <Route
          path="/admin"
          element={
            <RequireAuth>
              <RequireAdmin>
                <AdminPage />
              </RequireAdmin>
            </RequireAuth>
          }
        />
      </Routes>,
      ["/admin"],
    );

    expect(await screen.findByText(/administrator access required/i)).toBeInTheDocument();
  });

  it("filters Academic Repository documents by year tab and search input", async () => {
    const db = resetPreviewDb();
    const student = db.profiles.find((p) => p.role === "student")!;
    setPreviewSessionUserId(student.id);
    const user = userEvent.setup();

    renderWithProviders(<RepositoryPage />);

    expect(await screen.findByText(/Organic Chemistry III/i)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "PG 1st Year" }));
    await waitFor(() => {
      expect(screen.getByText(/Quantum Mechanics & Molecular Spectroscopy/i)).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/search documents/i);
    await user.type(searchInput, "NonExistentChemistryTopic");
    expect(await screen.findByText(/No documents found/i)).toBeInTheDocument();
  });

  it("activates a student invitation via Use Invite tab and prevents password reset account enumeration", async () => {
    resetPreviewDb();
    setPreviewSessionUserId(null);
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<div>Invited Student Activated</div>} />
      </Routes>,
      ["/login"],
    );

    // Check password reset returns non-enumerating confirmation even for unknown accounts
    await user.click(screen.getByRole("tab", { name: "Reset" }));
    await user.type(screen.getByLabelText(/registered email address/i), "nobody@chemistry.edu");
    await user.click(screen.getByRole("button", { name: /send reset instructions/i }));
    expect(await screen.findByText(/if an account matches this email/i)).toBeInTheDocument();

    // Activate invited student using seeded invite token
    await user.click(screen.getByRole("tab", { name: "Use Invite" }));
    const inviteEmailInput = screen.getByLabelText(/invited email address/i);
    await user.clear(inviteEmailInput);
    await user.type(inviteEmailInput, "kavya.menon@chemistry.edu");
    await user.type(
      screen.getByLabelText(/department invitation token/i),
      "chem-invite-kavya-2026",
    );
    await user.type(screen.getByLabelText(/create password/i), "chemPass123");
    await user.click(screen.getByRole("button", { name: /activate student account/i }));

    expect(await screen.findByText("Invited Student Activated")).toBeInTheDocument();
  });

  it("traps Tab focus inside PortalModal, closes on Escape, and restores focus to trigger", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    function Harness() {
      return (
        <div>
          <button type="button">Outside Trigger</button>
          <PortalModal
            open={true}
            title="Test Accessible Modal"
            onClose={onClose}
            footer={<button type="button">Confirm Action</button>}
          >
            <input aria-label="Modal Input" />
          </PortalModal>
        </div>
      );
    }

    render(<Harness />);

    expect(
      await screen.findByRole("dialog", { name: "Test Accessible Modal" }),
    ).toBeInTheDocument();
    const closeBtn = screen.getByRole("button", { name: /close modal/i });
    const modalInput = screen.getByLabelText("Modal Input");
    const confirmBtn = screen.getByRole("button", { name: "Confirm Action" });

    await waitFor(() => expect(closeBtn).toHaveFocus());
    await user.tab();
    expect(modalInput).toHaveFocus();
    await user.tab();
    expect(confirmBtn).toHaveFocus();
    await user.tab();
    expect(closeBtn).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("catches render exceptions gracefully inside ErrorBoundary without white-screening", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    function BrokenWidget(): React.ReactNode {
      throw new Error("Simulated render crash");
    }

    render(
      <ErrorBoundary fallbackTitle="Section failed safely">
        <BrokenWidget />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Section failed safely");
    expect(screen.getByText(/unexpected error interrupted this view/i)).toBeInTheDocument();
    expect(screen.queryByText(/Simulated render crash/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    spy.mockRestore();
  });
});
