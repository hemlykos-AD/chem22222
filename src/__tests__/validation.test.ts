import { describe, expect, it } from "vitest";
import { evaluatePortalEnv } from "../lib/supabase";
import type { CalendarEvent, NptelCourse, NptelEnrollment, SearchResultItem } from "../lib/types";
import {
  MAX_PDF_BYTES,
  academicFileSchema,
  canPerformAdminAction,
  canSelfEnrollCourse,
  deriveInternshipPhase,
  filterSearchResults,
  formatDisplayDate,
  formatFileSize,
  formatRelativeTime,
  generateIcsContent,
  groupNptelByCourse,
  inviteStudentSchema,
  isProgramMatchingYear,
  sanitizeInternalRedirect,
  sanitizeStorageSegment,
  validateAttachmentFile,
  validateExternalUrl,
  validatePdfFile,
} from "../lib/validation";

describe("Date, size & relative formatting", () => {
  it("formats file sizes across B, KB, and MB", () => {
    expect(formatFileSize(0)).toBe("0 B");
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB");
  });

  it("formats display dates and handles invalid/empty inputs", () => {
    expect(formatDisplayDate(null)).toBe("Not specified");
    expect(formatDisplayDate("not-a-date")).toBe("Invalid date");
    expect(formatDisplayDate("2026-03-15T10:00:00Z")).toContain("2026");
  });

  it("formats relative timestamps cleanly", () => {
    const now = new Date("2026-12-03T12:00:00Z");
    expect(formatRelativeTime("2026-12-03T11:59:45Z", now)).toBe("Just now");
    expect(formatRelativeTime("2026-12-03T11:45:00Z", now)).toBe("15 min");
    expect(formatRelativeTime("2026-12-03T09:00:00Z", now)).toBe("3 hr");
    expect(formatRelativeTime("2026-12-02T09:00:00Z", now)).toBe("Yesterday");
  });
});

describe("Internship deadline phase derivation", () => {
  const now = new Date("2026-12-03T10:00:00");

  it("derives draft and archived directly from status", () => {
    expect(
      deriveInternshipPhase(
        { status: "draft", application_start: null, application_deadline: "2026-12-20" },
        now,
      ),
    ).toBe("draft");
    expect(
      deriveInternshipPhase(
        { status: "archived", application_start: null, application_deadline: "2026-12-20" },
        now,
      ),
    ).toBe("archived");
  });

  it("marks past deadlines as expired", () => {
    expect(
      deriveInternshipPhase(
        { status: "published", application_start: null, application_deadline: "2026-12-01" },
        now,
      ),
    ).toBe("expired");
  });

  it("marks future application_start as upcoming", () => {
    expect(
      deriveInternshipPhase(
        {
          status: "published",
          application_start: "2026-12-10",
          application_deadline: "2026-12-30",
        },
        now,
      ),
    ).toBe("upcoming");
  });

  it("distinguishes closing_soon vs active", () => {
    expect(
      deriveInternshipPhase(
        {
          status: "published",
          application_start: "2026-12-01",
          application_deadline: "2026-12-06",
        },
        now,
      ),
    ).toBe("closing_soon");
    expect(
      deriveInternshipPhase(
        {
          status: "published",
          application_start: "2026-12-01",
          application_deadline: "2026-12-25",
        },
        now,
      ),
    ).toBe("active");
  });
});

describe("File, URL, permission, search, grouping & ICS helpers", () => {
  it("validates PDF extension, MIME type, size limit, and magic header", () => {
    const validHeader = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF
    expect(
      validatePdfFile({ name: "notes.pdf", type: "application/pdf", size: 1024 }, validHeader)
        .valid,
    ).toBe(true);
    expect(validatePdfFile({ name: "notes.txt", type: "text/plain", size: 1024 }).valid).toBe(
      false,
    );
    expect(
      validatePdfFile({ name: "huge.pdf", type: "application/pdf", size: MAX_PDF_BYTES + 1 }).valid,
    ).toBe(false);
    expect(
      validatePdfFile(
        { name: "fake.pdf", type: "application/pdf", size: 100 },
        new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
      ).valid,
    ).toBe(false);
  });

  it("validates external application URLs safely", () => {
    expect(validateExternalUrl("https://www.iiserpune.ac.in/apply")).toBe(true);
    expect(validateExternalUrl("javascript:alert(1)")).toBe(false);
    expect(validateExternalUrl("not a url")).toBe(false);
  });

  it("checks admin action and NPTEL self-enrollment permissions", () => {
    expect(canPerformAdminAction({ role: "admin", is_active: true })).toBe(true);
    expect(canPerformAdminAction({ role: "admin", is_active: false })).toBe(false);
    expect(canPerformAdminAction({ role: "student", is_active: true })).toBe(false);

    expect(
      canSelfEnrollCourse(
        { allow_self_enroll: false, status: "active" },
        { allow_student_nptel_self_enroll: false },
      ),
    ).toBe(false);
    expect(
      canSelfEnrollCourse(
        { allow_self_enroll: true, status: "active" },
        { allow_student_nptel_self_enroll: false },
      ),
    ).toBe(true);
  });

  it("groups active NPTEL enrollments by course", () => {
    const courses = [{ id: "c1" }, { id: "c2" }] as NptelCourse[];
    const enrollments = [
      {
        id: "e1",
        course_id: "c1",
        student_id: "s1",
        enrollment_status: "enrolled",
        enrolled_at: "",
      },
      {
        id: "e2",
        course_id: "c1",
        student_id: "s2",
        enrollment_status: "dropped",
        enrolled_at: "",
      },
    ] as NptelEnrollment[];
    const grouped = groupNptelByCourse(courses, enrollments);
    expect(grouped.get("c1")?.length).toBe(1);
    expect(grouped.get("c2")?.length).toBe(0);
  });

  it("filters multi-word Spotlight search results", () => {
    const items: SearchResultItem[] = [
      {
        id: "1",
        title: "Organic Chemistry III",
        type: "Question Papers",
        description: "UG 3rd Year",
        path: "/repository/1",
      },
      {
        id: "2",
        title: "Polymer Chemistry",
        type: "NPTEL Courses",
        description: "IIT Kharagpur",
        path: "/nptel/2",
      },
    ];
    expect(filterSearchResults(items, "organic 3rd").map((i) => i.id)).toEqual(["1"]);
    expect(filterSearchResults(items, "nonexistent")).toEqual([]);
  });

  it("generates standards-compliant ICS content", () => {
    const events: CalendarEvent[] = [
      {
        id: "ev1",
        title: "Green Catalysis Seminar",
        description: "Guest lecture",
        event_type: "Seminar",
        start_datetime: "2026-12-10T10:30:00.000Z",
        end_datetime: "2026-12-10T12:00:00.000Z",
        all_day: false,
        source: "chemistry_department",
        location: "Seminar Hall B",
        attachment_path: null,
        is_published: true,
        created_by: null,
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
      },
    ];
    const ics = generateIcsContent(events);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("SUMMARY:Green Catalysis Seminar");
    expect(ics).toContain("LOCATION:Seminar Hall B");
    expect(ics).toContain("END:VCALENDAR");
  });

  it("neutralizes CRLF header injection and enforces RFC 5545 exclusive DTEND on all-day ICS events", () => {
    const events: CalendarEvent[] = [
      {
        id: "ev-crlf",
        title: "Exam\r\nATTENDEE;CN=Attacker:mailto:evil@example.com",
        description: "Line 1\rLine 2\r\nLine 3",
        event_type: "Examination",
        start_datetime: "2026-12-31T00:00:00.000Z",
        end_datetime: "2026-12-31T23:59:00.000Z",
        all_day: true,
        source: "college",
        location: "Hall A\r\nURL:https://evil.example",
        attachment_path: null,
        is_published: true,
        created_by: null,
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
      },
    ];
    const ics = generateIcsContent(events);
    const lines = ics.split("\r\n");
    expect(lines.some((line) => line.startsWith("ATTENDEE"))).toBe(false);
    expect(lines.some((line) => line.startsWith("URL:"))).toBe(false);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231");
    expect(ics).toContain("DTEND;VALUE=DATE:20270101");
  });
});

describe("Zero-trust adversarial input, redirect, storage, and environment guards", () => {
  it("blocks open redirects, protocol-relative URLs, backslash tricks, control characters, and /login loops", () => {
    expect(sanitizeInternalRedirect("/repository/doc-1?tab=notes")).toBe(
      "/repository/doc-1?tab=notes",
    );
    expect(sanitizeInternalRedirect("//evil.example/phish")).toBe("/");
    expect(sanitizeInternalRedirect("/\\evil.example/phish")).toBe("/");
    expect(sanitizeInternalRedirect("https://evil.example")).toBe("/");
    expect(sanitizeInternalRedirect("javascript:alert(1)")).toBe("/");
    expect(sanitizeInternalRedirect("/repository\r\nSet-Cookie:x=1")).toBe("/");
    expect(sanitizeInternalRedirect("/login")).toBe("/");
    expect(sanitizeInternalRedirect("/login?next=x")).toBe("/");
    expect(sanitizeInternalRedirect(null)).toBe("/");
    expect(sanitizeInternalRedirect({ pathname: "//evil" })).toBe("/");
  });

  it("sanitizes storage path segments against ../ traversal, slashes, and null/special chars", () => {
    const cleaned = sanitizeStorageSegment("../../../etc/passwd.pdf");
    expect(cleaned).not.toContain("..");
    expect(cleaned).not.toContain("/");
    expect(cleaned).not.toContain("\\");
    expect(sanitizeStorageSegment("..\\..\\windows\\system32\\cmd.exe")).not.toContain("..");
    expect(sanitizeStorageSegment("...")).toBe("document");
  });

  it("rejects attachment MIME spoofing and invalid magic-byte headers across PDF, PNG, JPEG, and ICS", () => {
    const htmlHeader = new TextEncoder().encode("<!DOCTYPE html><script>alert(1)</script>");
    expect(
      validateAttachmentFile(
        { name: "brochure.pdf", type: "application/pdf", size: 128 },
        [".pdf"],
        htmlHeader,
      ).valid,
    ).toBe(false);
    expect(
      validateAttachmentFile(
        { name: "poster.png", type: "image/png", size: 128 },
        [".png"],
        htmlHeader,
      ).valid,
    ).toBe(false);
    expect(
      validateAttachmentFile(
        { name: "photo.jpg", type: "image/jpeg", size: 128 },
        [".jpg"],
        htmlHeader,
      ).valid,
    ).toBe(false);
    expect(
      validateAttachmentFile(
        { name: "schedule.ics", type: "text/calendar", size: 128 },
        [".ics"],
        htmlHeader,
      ).valid,
    ).toBe(false);
    expect(
      validateAttachmentFile(
        { name: "brochure.pdf", type: "text/html", size: 128 },
        [".pdf"],
        new Uint8Array([0x25, 0x50, 0x44, 0x46]),
      ).valid,
    ).toBe(false);

    // Valid PNG, JPEG, and ICS headers succeed
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(
      validateAttachmentFile(
        { name: "poster.png", type: "image/png", size: 128 },
        [".png"],
        validPng,
      ).valid,
    ).toBe(true);
    const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    expect(
      validateAttachmentFile(
        { name: "poster.jpeg", type: "image/jpeg", size: 128 },
        [".jpeg"],
        validJpeg,
      ).valid,
    ).toBe(true);
    const validIcs = new TextEncoder().encode("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR");
    expect(
      validateAttachmentFile(
        { name: "academic.ics", type: "text/calendar", size: 128 },
        [".ics"],
        validIcs,
      ).valid,
    ).toBe(true);
  });

  it("enforces UG/PG academic_program <-> academic_year consistency in Zod schemas", () => {
    expect(isProgramMatchingYear("UG", "UG 2nd Year")).toBe(true);
    expect(isProgramMatchingYear("UG", "PG 1st Year")).toBe(false);
    expect(isProgramMatchingYear("PG", "UG 3rd Year")).toBe(false);

    expect(
      inviteStudentSchema.safeParse({
        full_name: "Test Student",
        email: "student@chemistry.edu",
        academic_program: "UG",
        academic_year: "PG 1st Year",
      }).success,
    ).toBe(false);

    expect(
      academicFileSchema.safeParse({
        title: "Quantum Notes",
        description: "Test",
        category: "study_note",
        program: "PG",
        academic_year: "UG 1st Year",
        semester: "Semester I",
        subject: "Physical Chemistry",
      }).success,
    ).toBe(false);
  });

  it("fails closed in production when Supabase env vars are missing unless VITE_ENABLE_LOCAL_PREVIEW=true", () => {
    const unconfiguredProd = evaluatePortalEnv({
      supabaseUrl: "",
      supabaseAnonKey: "",
      isDev: false,
      mode: "production",
      enableLocalPreview: undefined,
    });
    expect(unconfiguredProd.isSupabaseConfigured).toBe(false);
    expect(unconfiguredProd.isLocalPreviewAllowed).toBe(false);
    expect(unconfiguredProd.isMisconfiguredProduction).toBe(true);

    const explicitPreviewProd = evaluatePortalEnv({
      supabaseUrl: "",
      supabaseAnonKey: "",
      isDev: false,
      mode: "production",
      enableLocalPreview: "true",
    });
    expect(explicitPreviewProd.isLocalPreviewAllowed).toBe(true);
    expect(explicitPreviewProd.isMisconfiguredProduction).toBe(false);

    const configuredProd = evaluatePortalEnv({
      supabaseUrl: "https://exampleproject.supabase.co",
      supabaseAnonKey: "anon-public-jwt-placeholder",
      isDev: false,
      mode: "production",
    });
    expect(configuredProd.isSupabaseConfigured).toBe(true);
    expect(configuredProd.isLocalPreviewAllowed).toBe(false);
    expect(configuredProd.isMisconfiguredProduction).toBe(false);
  });
});
