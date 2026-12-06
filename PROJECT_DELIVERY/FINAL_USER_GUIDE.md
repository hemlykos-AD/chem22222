# Final User & Administrator Guide — Chemistry Academic Portal

## 1. Student Guide

### Signing In & Activating an Account
1. Open the portal URL (`/login`).
2. **Existing Account**: Enter your institutional email and password under **Sign in**.
3. **Invited Student**: Click **Use Invite**, enter your invited institutional email, your department invitation token, and choose a password (minimum 6 characters).
4. **Forgot Password**: Click **Reset**, enter your registered email, and follow the emailed recovery link.

### Dashboard & Universal Search (`Ctrl + K` / `Cmd + K`)
- Your dashboard displays your programme & academic year, today's scheduled department commitments, quick-access cards, latest circulars, upcoming deadlines, **Active NPTEL courses**, and recently uploaded PDFs.
- Press `Ctrl + K` (Windows/Linux) or `Cmd + K` (macOS) anywhere in the portal to open **Universal Search** across question papers, study notes, internships, NPTEL courses, announcements, and calendar events. Use `↑` / `↓` and `Enter` to jump straight to any result, or `Esc` to close.

### Academic Repository & PDF Reader
- Browse by academic year (`UG 1st Year`, `UG 2nd Year`, `UG 3rd Year`, `PG 1st Year`, `PG 2nd Year`) and subfolder (**Previous Year Questions** or **Notes (PDFs)**).
- Filter by semester or subject, sort by date or title, toggle list/grid view, or view your **Download history**.
- Opening any PDF launches the in-app PDF reader with page navigation, zoom (`60%`–`200%`), **Fit width**, **Full screen**, and **Download**.

### Internship Help Desk, Operation NPTEL & Chemistry Calendar
- **Internships**: Filter opportunities by institution (`IIT`, `IISER`, `IACS`, `CSIR`, `Universities`), eligibility, and live phase (`Active & closing soon`, `Upcoming`, `Closed`). Open any listing to view details, download attached brochures, or open the official application link.
- **Operation NPTEL**: Inspect course dates, exam dates, fee deadlines, cohort group rosters, and course-specific reminders. Self-enrollment appears only if enabled by the department coordinator.
- **Chemistry Calendar**: Switch between **Month**, **Week**, and **Agenda** views; filter between **Official College Calendar** and **Chemistry Department** events; export single events or the full filtered schedule as `.ics`.

### Notifications, Appearance & Settings
- Click the bell icon in the top bar to filter **All / Unread** notifications, open linked items, or **Mark all read**.
- Click the theme icon in the top bar to switch between **Light**, **Dark**, and **System** appearance.
- Visit **Settings** (bottom of the sidebar) to review your profile, toggle notification preferences, update your password (when connected to Supabase), or sign out.

---

## 2. Administrator Guide

Administrators see an **Administration** workspace link in the sidebar (`/admin`):

1. **Overview**: Live database counts (students, repository PDFs, active internships, active NPTEL courses, upcoming reminders) and the immutable `admin_audit_logs` activity trail.
2. **Student Management**: Search/filter students by programme and year, **Invite student** (issues onboarding invite + token), **Edit assignment** (update UG/PG year and student ID), **Activate / Deactivate** student accounts, and **Revoke** pending invitations.
3. **Academic Repository**: Upload PDFs (`.pdf` only, max 25 MB, validated by MIME and `%PDF` header), edit metadata, replace PDFs safely, or delete documents with confirmation.
4. **Internship Management**: Create, edit, publish/draft/archive listings, attach brochures, and validate external URLs and deadlines.
5. **NPTEL Management**: Create/edit courses, configure self-enrollment, manage course cohort rosters (**Manage group**), publish/delete reminders (`assignment`, `exam_fee`, `registration`, `general`), and delete courses with confirmation.
6. **Calendar Management**: Create/edit/delete College and Department events, attach official calendar PDFs/ICS files, or use **Assisted College Import** to review parsed entries before publishing.
7. **Announcements**: Publish, edit, archive, expire, and delete department circulars with optional attachments.
8. **Settings**: Configure department/college name, approved institutional email domains (leave blank for invite-only onboarding), and global NPTEL self-enrollment policy.
