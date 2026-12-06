import { expect, test } from "@playwright/test";

test.describe("Chemistry Academic Portal — Full Student & Admin E2E Journeys", () => {
  test("Student end-to-end journey across all modules, Spotlight search, PDF viewer, ICS export, notifications, themes, and responsive viewports", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // 1. Login as Student
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
    await page.screenshot({ path: "e2e/screenshots/01-login.png", fullPage: true });

    await page.getByRole("button", { name: /preview student/i }).click();
    await expect(page.getByRole("heading", { name: /arjun/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Active NPTEL courses" })).toBeVisible();
    await page.screenshot({ path: "e2e/screenshots/02-dashboard.png", fullPage: true });

    // Student must NOT see Administration link and must be denied /admin directly
    await expect(page.getByRole("link", { name: "Administration" })).toHaveCount(0);
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: /administrator access required/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: /return to dashboard/i }).click();
    await expect(page.getByRole("heading", { name: /arjun/i })).toBeVisible();

    // Sidebar collapse & expand toggle
    await page.getByRole("button", { name: /collapse sidebar/i }).click();
    await expect(page.locator("aside.sidebar")).toHaveClass(/collapsed/);
    await page.getByRole("button", { name: /expand sidebar/i }).click();
    await expect(page.locator("aside.sidebar")).not.toHaveClass(/collapsed/);

    // 2. Spotlight Search (Ctrl+K)
    await page.keyboard.press("Control+k");
    const searchDialog = page.getByRole("dialog", { name: /universal search/i });
    await expect(searchDialog).toBeVisible();
    await searchDialog.locator("input").fill("Coordination");
    await expect(searchDialog.getByText(/Coordination Chemistry/i).first()).toBeVisible();
    await page.keyboard.press("Enter");

    // 3. Real PDF Viewer (pdfjs-dist canvas) & Download
    await expect(page).toHaveURL(/\/repository\/.+/);
    await expect(page.locator("canvas.pdf-canvas-frame")).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: "e2e/screenshots/03-pdf-viewer.png", fullPage: true });

    const nextPageBtn = page.getByRole("button", { name: /next page/i });
    if (await nextPageBtn.isEnabled()) {
      await nextPageBtn.click();
    }
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /download/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

    // 4. Repository browsing & filters
    await page.getByRole("link", { name: "Academic Repository" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Academic Repository" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Previous Year Questions" }).click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: "e2e/screenshots/04-repository.png", fullPage: true });

    // 5. Internship opportunities & real Manage alerts link
    await page.getByRole("link", { name: "Internship Help Desk" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Internship Opportunities" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /manage alerts/i })).toHaveAttribute(
      "href",
      "/settings",
    );
    await page.waitForTimeout(350);
    await page.screenshot({ path: "e2e/screenshots/05-internships.png", fullPage: true });
    await page.locator(".featured-opportunity").click();
    await expect(
      page.getByRole("heading", { level: 1, name: /summer student programme 2026/i }),
    ).toBeVisible();

    // 6. Operation NPTEL & Reminders
    await page.getByRole("link", { name: "Operation NPTEL" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Operation NPTEL" })).toBeVisible();
    await page.waitForTimeout(350);
    await page.screenshot({ path: "e2e/screenshots/06-nptel.png", fullPage: true });
    await page.locator(".course-card").first().click();
    await expect(page.getByText(/Assignment 4 Submission/i).first()).toBeVisible();

    // 7. Chemistry Calendar (Month, Week, Agenda + ICS export)
    await page.getByRole("link", { name: "Chemistry Calendar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Chemistry Calendar" })).toBeVisible();
    await page.getByRole("tab", { name: "Agenda" }).click();
    const icsDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /export ics/i }).click();
    const icsDownload = await icsDownloadPromise;
    expect(icsDownload.suggestedFilename()).toBe("chemistry-calendar.ics");
    await page.screenshot({ path: "e2e/screenshots/07-calendar.png", fullPage: true });

    // 8. Announcements & Notification Center
    await page.getByRole("link", { name: "Announcements" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Announcements" })).toBeVisible();

    await page.getByRole("button", { name: "Notifications" }).click();
    const markAllBtn = page.getByRole("banner").getByRole("button", { name: "Mark all read" });
    await expect(markAllBtn).toBeVisible();
    await markAllBtn.click();

    // 9. Dark mode toggle, reduced motion, and all 4 required responsive viewports (1920x1080, 1366x768, 768x1024, 390x844)
    await page.getByRole("button", { name: /appearance:/i }).click();
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const vp of [
      { width: 1920, height: 1080 },
      { width: 1366, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow, `Horizontal overflow at ${vp.width}x${vp.height}`).toBe(false);
    }

    expect(consoleErrors).toEqual([]);
  });

  test("Admin end-to-end journey: invite & edit student, PDF upload, internship, NPTEL create/edit + reminder, announcement + delete confirm, calendar", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/login");
    await page.getByRole("button", { name: /preview admin/i }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Administration Workspace" }),
    ).toBeVisible();
    await page.screenshot({ path: "e2e/screenshots/08-admin-overview.png", fullPage: true });

    // 1. Invite Student & Edit Student Assignment
    await page.getByRole("button", { name: "Student Management" }).click();
    await page.getByRole("button", { name: /invite student/i }).click();
    await page.getByLabel("Full name").fill("Diya Kulkarni");
    await page.getByLabel("Institutional email").fill("diya.kulkarni@chemistry.edu");
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByText("diya.kulkarni@chemistry.edu", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Edit Rohan Das" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Save assignment" }).click();
    await expect(page.getByText(/Updated academic assignment for Rohan Das/i)).toBeVisible();

    // 2. Upload PDF
    await page.getByRole("button", { name: "Academic Repository" }).click();
    await page.getByRole("button", { name: /upload pdf/i }).click();
    await page.getByLabel("Document title").fill("Photochemistry E2E Notes");
    const validPdfBuffer = Buffer.from(
      "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj\ntrailer << /Size 4 /Root 1 0 R >>\n%%EOF",
      "utf-8",
    );
    await page.locator('input[type="file"]').setInputFiles({
      name: "photochemistry-e2e.pdf",
      mimeType: "application/pdf",
      buffer: validPdfBuffer,
    });
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /upload pdf/i })
      .click();
    await expect(page.getByText("Photochemistry E2E Notes", { exact: true })).toBeVisible();

    // 3. Create Internship
    await page.getByRole("button", { name: "Internship Management" }).click();
    await page.getByRole("button", { name: /new internship/i }).click();
    await page.getByLabel("Opportunity title").fill("Catalysis Winter School");
    await page.getByLabel("Institution").fill("IIT Guwahati");
    await page
      .getByLabel("Description")
      .fill("Hands-on catalysis and organometallic synthesis winter school.");
    await page.getByLabel("Application URL").fill("https://iitg.ac.in/chem");
    await page.getByRole("button", { name: "Save opportunity" }).click();
    await expect(page.getByText("Catalysis Winter School", { exact: true })).toBeVisible();

    // 4. Create & Edit NPTEL Course + Reminder
    await page.getByRole("button", { name: "NPTEL Management" }).click();
    await page.getByRole("button", { name: /new course/i }).click();
    await page.getByLabel("Course code").fill("CY55");
    await page.getByLabel("Course name").fill("Bioinorganic Chemistry");
    await page.getByLabel("Instructor").fill("Prof. S. Verma");
    await page.getByRole("button", { name: "Create course" }).click();
    await expect(page.getByText("CY55: Bioinorganic Chemistry", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Edit CY55" }).click();
    await page.getByLabel("Instructor").fill("Prof. S. Verma (IITM)");
    await page.getByRole("button", { name: "Save course" }).click();
    await expect(page.getByText("Prof. S. Verma (IITM)", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: /add reminder/i }).click();
    await page.getByLabel("Reminder title").fill("CY55 Registration Check");
    await page.getByRole("dialog").getByRole("button", { name: "Publish reminder" }).click();
    await expect(page.getByText("CY55 Registration Check", { exact: true })).toBeVisible();

    // 5. Publish Announcement & Verify Delete Confirmation Modal
    await page.getByRole("button", { name: "Announcements" }).click();
    await page.getByRole("button", { name: /publish announcement/i }).click();
    await page.getByLabel("Title").fill("E2E Laboratory Orientation");
    await page.getByLabel("Message").fill("Mandatory safety briefing for new semester students.");
    await page.getByRole("button", { name: "Save announcement" }).click();
    await expect(page.getByText("E2E Laboratory Orientation", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Delete E2E Laboratory Orientation" }).click();
    await expect(page.getByRole("dialog", { name: "Delete announcement" })).toBeVisible();
    await page.getByRole("button", { name: "Confirm delete" }).click();
    await expect(page.getByText("E2E Laboratory Orientation", { exact: true })).toHaveCount(0);

    // 6. Add Calendar Event
    await page.getByRole("button", { name: "Calendar Management" }).click();
    await page.getByRole("button", { name: /add event/i }).click();
    await page.getByLabel("Event title").fill("Department Colloquium E2E");
    await page.getByRole("button", { name: "Save event" }).click();
    await expect(page.getByText("Department Colloquium E2E", { exact: true })).toBeVisible();

    // Verify raw invite tokens are masked in Student Management table
    await page.getByRole("button", { name: "Student Management" }).click();
    await expect(page.getByText("chem-invite-kavya-2026")).toHaveCount(0);
    await expect(page.getByLabel("Masked invitation token").first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test("Adversarial security & accessibility E2E: student invite onboarding, modal focus restoration, and sign-out session isolation", async ({
    page,
  }) => {
    await page.goto("/login");

    // 1. Invite-based onboarding rejects invalid token, then succeeds with valid token
    await page.getByRole("tab", { name: "Use Invite" }).click();
    await page.getByLabel(/invited email address/i).fill("kavya.menon@chemistry.edu");
    await page.getByLabel(/department invitation token/i).fill("wrong-token-000");
    await page.getByLabel(/create password/i).fill("chemPass123!");
    await page.getByRole("button", { name: /activate student account/i }).click();
    await expect(page.getByText(/invitation token or email is invalid/i)).toBeVisible();

    await page.getByLabel(/department invitation token/i).fill("chem-invite-kavya-2026");
    await page.getByRole("button", { name: /activate student account/i }).click();
    await expect(page.getByRole("heading", { name: /kavya/i })).toBeVisible();

    // 2. Modal keyboard Escape & focus restoration to trigger button
    await page.getByRole("link", { name: "Academic Repository", exact: true }).click();
    const historyBtn = page.getByRole("button", { name: /download history/i });
    await historyBtn.focus();
    await historyBtn.click();
    await expect(page.getByRole("dialog", { name: /download history/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: /download history/i })).toHaveCount(0);
    await expect(historyBtn).toBeFocused();

    // 3. Sign out clears session and protects routes
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  });
});
