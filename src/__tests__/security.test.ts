import { describe, expect, it } from "vitest";
import {
  loadPreviewDb,
  resetPreviewDb,
  setPreviewSessionUserId,
} from "../lib/api/localPreviewStore";
import { portalApi } from "../lib/api/portalApi";
import { buildPdfBytes } from "../lib/samplePdf";
import { PermissionDeniedError, ValidationError } from "../lib/validation";

function makePdfFile(name = "test.pdf"): File {
  const bytes = buildPdfBytes({
    title: "Test PDF",
    subtitle: "Unit Test",
    subject: "Organic Chemistry",
    semester: "Semester V",
    year: "UG 3rd Year",
    description: "Test document",
  });
  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  return new File([ab], name, { type: "application/pdf" });
}

describe("Role-based access & security enforcement", () => {
  it("blocks unauthenticated visitors from reading or mutating portal data", async () => {
    resetPreviewDb();
    setPreviewSessionUserId(null);

    await expect(portalApi.listAcademicFiles()).rejects.toThrow(PermissionDeniedError);
    await expect(portalApi.listAnnouncements(false)).rejects.toThrow(PermissionDeniedError);
    await expect(portalApi.listCalendarEvents(false)).rejects.toThrow(PermissionDeniedError);
  });

  it("allows students to read published resources and mark their own notifications read, while blocking ALL admin writes", async () => {
    const db = resetPreviewDb();
    const student = db.profiles.find((p) => p.role === "student")!;
    setPreviewSessionUserId(student.id);

    // Permitted student reads
    const files = await portalApi.listAcademicFiles();
    expect(files.length).toBeGreaterThan(0);

    const notifs = await portalApi.listNotifications();
    expect(notifs.length).toBeGreaterThan(0);
    await portalApi.markNotificationRead(notifs[0].id);
    const updatedNotifs = await portalApi.listNotifications();
    expect(updatedNotifs.find((n) => n.id === notifs[0].id)?.read).toBe(true);

    // Forbidden student writes
    await expect(
      portalApi.uploadAcademicFile({
        title: "Unauthorized Upload",
        description: "Should fail",
        category: "study_note",
        program: "UG",
        academic_year: "UG 3rd Year",
        semester: "Semester V",
        subject: "Organic Chemistry",
        file: makePdfFile(),
      }),
    ).rejects.toThrow(PermissionDeniedError);

    await expect(portalApi.deleteAcademicFile(files[0].id)).rejects.toThrow(PermissionDeniedError);

    await expect(
      portalApi.saveAnnouncement({
        title: "Unauthorized Circular",
        description: "Students must not publish",
        category: "Academic",
        priority: "urgent",
        published_at: new Date().toISOString(),
        expires_at: null,
        is_published: true,
      }),
    ).rejects.toThrow(PermissionDeniedError);

    await expect(
      portalApi.saveInternship({
        title: "Fake Internship",
        institution: "IIT",
        description: "Unauthorized internship creation",
        eligibility: "UG",
        programme_type: "Research",
        application_url: "https://example.org",
        application_start: null,
        application_deadline: "2026-12-30",
        location: "Chennai",
        duration: "8 weeks",
        stipend: "None",
        featured: false,
        status: "published",
      }),
    ).rejects.toThrow(PermissionDeniedError);

    await expect(
      portalApi.saveCalendarEvent({
        title: "Unauthorized Holiday",
        description: "Should fail",
        event_type: "Holiday",
        start_datetime: new Date().toISOString(),
        end_datetime: new Date().toISOString(),
        all_day: true,
        source: "chemistry_department",
        location: "Campus",
        is_published: true,
      }),
    ).rejects.toThrow(PermissionDeniedError);

    await expect(
      portalApi.createNptelReminder({
        course_id: db.nptelCourses[0].id,
        title: "Fake Reminder",
        description: "Should fail",
        reminder_type: "assignment",
        deadline: new Date().toISOString(),
        is_published: true,
      }),
    ).rejects.toThrow(PermissionDeniedError);

    await expect(portalApi.setStudentActiveStatus(student.id, false)).rejects.toThrow(
      PermissionDeniedError,
    );

    // Student cannot self-enroll in a course where self-enrollment is disabled
    const lockedCourse = db.nptelCourses.find((c) => !c.allow_self_enroll)!;
    await expect(portalApi.enrollStudentInCourse(lockedCourse.id, student.id)).rejects.toThrow(
      PermissionDeniedError,
    );
  });

  it("allows active admins to perform full CRUD across repository, internships, NPTEL, announcements, calendar, and accounts", async () => {
    const db = resetPreviewDb();
    const admin = db.profiles.find((p) => p.role === "admin")!;
    const student = db.profiles.find((p) => p.role === "student")!;
    setPreviewSessionUserId(admin.id);

    const uploaded = await portalApi.uploadAcademicFile({
      title: "Pericyclic Reactions Lecture Pack",
      description: "Woodward-Hoffmann rules",
      category: "study_note",
      program: "UG",
      academic_year: "UG 3rd Year",
      semester: "Semester VI",
      subject: "Organic Chemistry",
      file: makePdfFile("pericyclic.pdf"),
    });
    expect(uploaded.title).toBe("Pericyclic Reactions Lecture Pack");

    const updated = await portalApi.updateAcademicFile(uploaded.id, {
      title: "Pericyclic Reactions — Updated",
    });
    expect(updated.title).toBe("Pericyclic Reactions — Updated");

    const internship = await portalApi.saveInternship({
      title: "Summer Catalysis Fellowship",
      institution: "IIT Kanpur",
      description: "Catalytic synthesis and characterization programme.",
      eligibility: "UG 3rd Year",
      programme_type: "Research Internship",
      application_url: "https://iitk.ac.in/chem",
      application_start: "2026-12-01",
      application_deadline: "2026-12-28",
      location: "Kanpur",
      duration: "8 weeks",
      stipend: "INR 10,000",
      featured: false,
      status: "published",
    });
    expect(internship.institution).toBe("IIT Kanpur");

    const course = await portalApi.saveNptelCourse({
      course_code: "CY99",
      course_name: "Supramolecular Chemistry",
      institution: "IIT Delhi",
      instructor: "Prof. R. Gupta",
      description: "Host-guest chemistry",
      enrollment_start: null,
      enrollment_deadline: null,
      course_start: "2026-12-01",
      course_end: "2027-02-28",
      exam_date: "2027-03-10",
      exam_fee_deadline: "2027-02-15",
      exam_fee: 1000,
      allow_self_enroll: false,
      status: "active",
    });
    expect(course.course_code).toBe("CY99");

    const enrollment = await portalApi.enrollStudentInCourse(course.id, student.id);
    expect(enrollment.course_id).toBe(course.id);

    const reminder = await portalApi.createNptelReminder({
      course_id: course.id,
      title: "Assignment 1 Due",
      description: "Complete module 1",
      reminder_type: "assignment",
      deadline: "2026-12-20T23:59:00Z",
      is_published: true,
    });
    expect(reminder.course_id).toBe(course.id);

    const ann = await portalApi.saveAnnouncement({
      title: "Lab Instrument Maintenance",
      description: "NMR spectrometer scheduled check.",
      category: "Laboratory",
      priority: "important",
      published_at: new Date().toISOString(),
      expires_at: null,
      is_published: true,
    });
    expect(ann.is_published).toBe(true);

    const ev = await portalApi.saveCalendarEvent({
      title: "Annual Chemistry Symposium",
      description: "Student poster presentations.",
      event_type: "Department",
      start_datetime: "2026-12-22T09:30:00Z",
      end_datetime: "2026-12-22T17:00:00Z",
      all_day: false,
      source: "chemistry_department",
      location: "Main Auditorium",
      is_published: true,
    });
    expect(ev.source).toBe("chemistry_department");

    const toggled = await portalApi.setStudentActiveStatus(student.id, false);
    expect(toggled.is_active).toBe(false);

    // Verify audit trail recorded operations
    const freshDb = loadPreviewDb();
    expect(freshDb.auditLogs.length).toBeGreaterThanOrEqual(7);
  });

  it("enforces data integrity validation, invitation revocation, assignment updates, and inactive account lockouts", async () => {
    const db = resetPreviewDb();
    const admin = db.profiles.find((p) => p.role === "admin")!;
    const student = db.profiles.find((p) => p.role === "student")!;

    // Student cannot revoke invitations, update student assignments, or delete NPTEL courses
    setPreviewSessionUserId(student.id);
    await expect(portalApi.revokeInvitation(db.invitations[0].id)).rejects.toThrow(
      PermissionDeniedError,
    );
    await expect(
      portalApi.updateStudentAcademicAssignment(student.id, {
        academic_program: "PG",
        academic_year: "PG 2nd Year",
      }),
    ).rejects.toThrow(PermissionDeniedError);
    await expect(portalApi.deleteNptelCourse(db.nptelCourses[0].id)).rejects.toThrow(
      PermissionDeniedError,
    );

    // Admin validation checks & authorized mutations
    setPreviewSessionUserId(admin.id);

    // Duplicate course code rejected
    await expect(
      portalApi.saveNptelCourse({
        course_code: db.nptelCourses[0].course_code,
        course_name: "Duplicate Course",
        institution: "IIT",
        instructor: "Prof. X",
        description: "",
        enrollment_start: null,
        enrollment_deadline: null,
        course_start: null,
        course_end: null,
        exam_date: null,
        exam_fee_deadline: null,
        exam_fee: null,
        allow_self_enroll: false,
        status: "active",
      }),
    ).rejects.toThrow(ValidationError);

    // Invalid calendar date order rejected
    await expect(
      portalApi.saveCalendarEvent({
        title: "Invalid Dates",
        description: "",
        event_type: "Department",
        start_datetime: "2026-12-20T12:00:00Z",
        end_datetime: "2026-12-20T09:00:00Z",
        all_day: false,
        source: "chemistry_department",
        location: "Lab",
        is_published: true,
      }),
    ).rejects.toThrow(ValidationError);

    // Update student assignment & revoke pending invitation
    const updatedStudent = await portalApi.updateStudentAcademicAssignment(student.id, {
      academic_program: "PG",
      academic_year: "PG 1st Year",
      student_id: "CHEM-PG-001",
    });
    expect(updatedStudent.academic_year).toBe("PG 1st Year");

    await portalApi.revokeInvitation(db.invitations[0].id);
    expect(loadPreviewDb().invitations[0].status).toBe("revoked");

    // Deactivated student loses access immediately
    await portalApi.setStudentActiveStatus(student.id, false);
    setPreviewSessionUserId(student.id);
    await expect(portalApi.listAcademicFiles()).rejects.toThrow(PermissionDeniedError);
  });

  it("prevents attachment IDOR on unpublished/draft records, blocks path traversal, enforces invite domain/duplicate/UG-PG rules, and cleans up orphaned blobs & dead notifications", async () => {
    const db = resetPreviewDb();
    const admin = db.profiles.find((p) => p.role === "admin")!;
    const student = db.profiles.find((p) => p.role === "student")!;
    setPreviewSessionUserId(admin.id);

    // 1. Admin creates a DRAFT internship with an attachment and a future-scheduled announcement
    const draftInternship = await portalApi.saveInternship(
      {
        title: "Confidential Draft Fellowship",
        institution: "IISc Bengaluru",
        description: "Unpublished draft fellowship details for internal review.",
        eligibility: "PG 1st Year",
        programme_type: "Fellowship",
        application_url: "https://iisc.ac.in/fellowship",
        application_start: "2026-12-10",
        application_deadline: "2026-12-30",
        location: "Bengaluru",
        duration: "10 weeks",
        stipend: "INR 15,000",
        featured: false,
        status: "draft",
      },
      undefined,
      makePdfFile("draft-brochure.pdf"),
    );
    expect(draftInternship.attachment_path).toBeTruthy();

    const futureIso = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const futureAnnouncement = await portalApi.saveAnnouncement(
      {
        title: "Embargoed Exam Notice",
        description: "Scheduled for next week.",
        category: "Examinations",
        priority: "urgent",
        published_at: futureIso,
        expires_at: null,
        is_published: true,
      },
      undefined,
      makePdfFile("embargoed.pdf"),
    );
    expect(futureAnnouncement.attachment_path).toBeTruthy();

    // 2. Student cannot list future announcement or download draft/embargoed attachments or traverse '..'
    setPreviewSessionUserId(student.id);
    const visibleAnnouncements = await portalApi.listAnnouncements(false);
    expect(visibleAnnouncements.some((a) => a.id === futureAnnouncement.id)).toBe(false);

    await expect(
      portalApi.downloadBucketAttachment(
        "internship-attachments",
        draftInternship.attachment_path!,
        "Draft",
      ),
    ).rejects.toThrow(PermissionDeniedError);

    await expect(
      portalApi.downloadBucketAttachment(
        "announcement-attachments",
        futureAnnouncement.attachment_path!,
        "Embargoed",
      ),
    ).rejects.toThrow(PermissionDeniedError);

    await expect(
      portalApi.downloadBucketAttachment(
        "internship-attachments",
        "../secret/file.pdf",
        "Traversal",
      ),
    ).rejects.toThrow(PermissionDeniedError);

    // 3. Admin domain allowlist, duplicate invite, and UG/PG mismatch enforcement
    setPreviewSessionUserId(admin.id);
    await portalApi.updatePortalSettings({ allowed_email_domains: ["chemistry.edu"] });

    await expect(
      portalApi.inviteStudent({
        full_name: "External User",
        email: "outsider@gmail.com",
        academic_program: "UG",
        academic_year: "UG 1st Year",
      }),
    ).rejects.toThrow(ValidationError);

    await expect(
      portalApi.inviteStudent({
        full_name: "Mismatched Year",
        email: "mismatch@chemistry.edu",
        academic_program: "UG",
        academic_year: "PG 2nd Year",
      }),
    ).rejects.toThrow(ValidationError);

    const validInvite = await portalApi.inviteStudent({
      full_name: "Neha Kulkarni",
      email: "neha.kulkarni@chemistry.edu",
      academic_program: "UG",
      academic_year: "UG 2nd Year",
    });
    expect(validInvite.status).toBe("pending");

    await expect(
      portalApi.inviteStudent({
        full_name: "Neha Duplicate",
        email: "neha.kulkarni@chemistry.edu",
        academic_program: "UG",
        academic_year: "UG 2nd Year",
      }),
    ).rejects.toThrow(ValidationError);

    // 4. Reject spoofed attachment magic bytes in API layer
    const spoofedPdf = new File(["<html>not a pdf</html>"], "malicious.pdf", {
      type: "application/pdf",
    });
    await expect(
      portalApi.saveAnnouncement(
        {
          title: "Spoofed Upload",
          description: "Should fail header validation.",
          category: "Academic",
          priority: "normal",
          published_at: new Date().toISOString(),
          expires_at: null,
          is_published: true,
        },
        undefined,
        spoofedPdf,
      ),
    ).rejects.toThrow(ValidationError);

    // 5. Deleting records removes both stored attachment blobs and dead notifications
    const publishedInternship = await portalApi.saveInternship(
      {
        title: "Temporary Fellowship",
        institution: "CSIR NCL",
        description: "Temporary fellowship for cleanup verification.",
        eligibility: "UG 3rd Year",
        programme_type: "Summer Research",
        application_url: "https://ncl-india.org",
        application_start: "2026-12-01",
        application_deadline: "2026-12-29",
        location: "Pune",
        duration: "8 weeks",
        stipend: "INR 12,000",
        featured: true,
        status: "published",
      },
      undefined,
      makePdfFile("temp-fellowship.pdf"),
    );
    const blobKey = publishedInternship.attachment_path!;
    expect(loadPreviewDb().fileBlobs[blobKey]).toBeDefined();
    expect(loadPreviewDb().notifications.some((n) => n.source_id === publishedInternship.id)).toBe(
      true,
    );

    await portalApi.deleteInternship(publishedInternship.id);
    expect(loadPreviewDb().fileBlobs[blobKey]).toBeUndefined();
    expect(loadPreviewDb().notifications.some((n) => n.source_id === publishedInternship.id)).toBe(
      false,
    );
  });
});
