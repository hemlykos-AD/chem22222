import { z } from "zod";
import type {
  AcademicProgram,
  AcademicYear,
  CalendarEvent,
  Internship,
  InternshipPhase,
  NptelCourse,
  NptelEnrollment,
  PortalSettings,
  Profile,
  SearchResultItem,
} from "./types";

export const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MiB
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MiB

export class PermissionDeniedError extends Error {
  constructor(message = "Permission denied: administrator privileges are required.") {
    super(message);
    this.name = "PermissionDeniedError";
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function isProgramMatchingYear(program: AcademicProgram, year: AcademicYear): boolean {
  return (
    (program === "UG" && year.startsWith("UG ")) || (program === "PG" && year.startsWith("PG "))
  );
}

export function sanitizeInternalRedirect(target: unknown): string {
  if (typeof target !== "string") return "/";
  const trimmed = target.trim();
  if (!trimmed.startsWith("/")) return "/";
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return "/";
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return "/";
  if (trimmed.includes("://") || trimmed.includes("\\")) return "/";
  const pathnameOnly = trimmed.split(/[?#]/)[0];
  if (pathnameOnly === "/login") return "/";
  return trimmed;
}

export function sanitizeStorageSegment(name: string): string {
  const cleaned = name
    .replace(/[/\\]+/g, "-")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^[-.]+|[-.]+$/g, "")
    .toLowerCase()
    .slice(0, 96);
  return cleaned || "document";
}

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid institutional email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export const inviteStudentSchema = z
  .object({
    full_name: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
    email: z.string().trim().email("Enter a valid email address.").max(254),
    student_id: z.string().trim().max(40, "Student ID is too long.").optional().or(z.literal("")),
    academic_program: z.enum(["UG", "PG"]),
    academic_year: z.enum([
      "UG 1st Year",
      "UG 2nd Year",
      "UG 3rd Year",
      "PG 1st Year",
      "PG 2nd Year",
    ]),
  })
  .refine((d) => isProgramMatchingYear(d.academic_program, d.academic_year), {
    message: "Academic programme must match the selected academic year.",
    path: ["academic_year"],
  });

export const academicFileSchema = z
  .object({
    title: z.string().trim().min(2, "Document title is required.").max(200),
    description: z.string().trim().max(1000).default(""),
    category: z.enum(["previous_year_question", "study_note"]),
    program: z.enum(["UG", "PG"]),
    academic_year: z.enum([
      "UG 1st Year",
      "UG 2nd Year",
      "UG 3rd Year",
      "PG 1st Year",
      "PG 2nd Year",
    ]),
    semester: z.string().trim().min(1, "Semester is required.").max(60),
    subject: z.string().trim().min(2, "Subject is required.").max(120),
  })
  .refine((d) => isProgramMatchingYear(d.program, d.academic_year), {
    message: "Academic programme must match the selected academic year.",
    path: ["academic_year"],
  });

export const internshipSchema = z
  .object({
    title: z.string().trim().min(2, "Title is required.").max(200),
    institution: z.string().trim().min(2, "Institution is required.").max(160),
    description: z.string().trim().min(10, "Provide a concise programme description.").max(3000),
    eligibility: z.string().trim().min(2, "Eligibility is required.").max(200),
    programme_type: z.string().trim().min(2, "Programme type is required.").max(120),
    application_url: z
      .string()
      .trim()
      .url("Enter a valid application URL starting with http:// or https://")
      .refine((v) => /^https?:\/\//i.test(v), "URL must use http:// or https://"),
    application_start: z.string().nullable().optional(),
    application_deadline: z.string().min(1, "Application deadline is required."),
    location: z.string().trim().max(160).default(""),
    duration: z.string().trim().max(100).default(""),
    stipend: z.string().trim().max(120).default(""),
    featured: z.boolean().default(false),
    status: z.enum(["draft", "published", "archived"]).default("published"),
  })
  .refine((d) => !d.application_start || d.application_deadline >= d.application_start, {
    message: "Application deadline must be on or after the start date.",
    path: ["application_deadline"],
  });

export const nptelCourseSchema = z
  .object({
    course_code: z.string().trim().min(2, "Course code is required.").max(30),
    course_name: z.string().trim().min(2, "Course name is required.").max(200),
    institution: z.string().trim().min(2, "Institution is required.").max(160),
    instructor: z.string().trim().min(2, "Instructor is required.").max(160),
    description: z.string().trim().max(2000).default(""),
    enrollment_start: z.string().nullable().optional(),
    enrollment_deadline: z.string().nullable().optional(),
    course_start: z.string().nullable().optional(),
    course_end: z.string().nullable().optional(),
    exam_date: z.string().nullable().optional(),
    exam_fee_deadline: z.string().nullable().optional(),
    exam_fee: z.number().min(0, "Exam fee cannot be negative.").nullable().optional(),
    allow_self_enroll: z.boolean().default(false),
    status: z.enum(["upcoming", "active", "completed", "archived"]).default("active"),
  })
  .refine((c) => !c.course_start || !c.course_end || c.course_end >= c.course_start, {
    message: "Course end date must be on or after the start date.",
    path: ["course_end"],
  });

export const nptelReminderSchema = z.object({
  course_id: z.string().min(1, "Course selection is required."),
  title: z.string().trim().min(2, "Reminder title is required.").max(200),
  description: z.string().trim().max(1500).default(""),
  reminder_type: z.enum(["assignment", "exam_fee", "registration", "general"]),
  deadline: z.string().min(1, "Deadline date/time is required."),
  is_published: z.boolean().default(true),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(2, "Announcement title is required.").max(200),
  description: z.string().trim().min(4, "Announcement message is required.").max(4000),
  category: z.string().trim().min(2, "Category is required.").max(80),
  priority: z.enum(["normal", "important", "urgent"]).default("normal"),
  published_at: z.string().min(1, "Publication date is required."),
  expires_at: z.string().nullable().optional(),
  is_published: z.boolean().default(true),
});

export const calendarEventSchema = z
  .object({
    title: z.string().trim().min(2, "Event title is required.").max(200),
    description: z.string().trim().max(2000).default(""),
    event_type: z.string().trim().min(2, "Event category is required.").max(80),
    start_datetime: z.string().min(1, "Start date/time is required."),
    end_datetime: z.string().min(1, "End date/time is required."),
    all_day: z.boolean().default(false),
    source: z.enum(["college", "chemistry_department"]).default("chemistry_department"),
    location: z.string().trim().max(200).default(""),
    is_published: z.boolean().default(true),
  })
  .refine((e) => new Date(e.end_datetime).getTime() >= new Date(e.start_datetime).getTime(), {
    message: "Event end time must be on or after the start time.",
    path: ["end_datetime"],
  });

export function validatePdfFile(
  file: { name: string; type: string; size: number },
  headerBytes?: Uint8Array,
): { valid: boolean; error?: string } {
  const nameLower = file.name.toLowerCase();
  if (!nameLower.endsWith(".pdf")) {
    return { valid: false, error: "Only .pdf files are permitted for academic documents." };
  }
  if (file.type && file.type !== "application/pdf") {
    return { valid: false, error: "Invalid file MIME type. Expected application/pdf." };
  }
  if (file.size <= 0) {
    return { valid: false, error: "The selected PDF file is empty." };
  }
  if (file.size > MAX_PDF_BYTES) {
    return { valid: false, error: "PDF file exceeds the 25 MB upload limit." };
  }
  if (headerBytes && headerBytes.length >= 4) {
    const signature = String.fromCharCode(
      headerBytes[0],
      headerBytes[1],
      headerBytes[2],
      headerBytes[3],
    );
    if (signature !== "%PDF") {
      return { valid: false, error: "File contents do not appear to be a valid PDF document." };
    }
  }
  return { valid: true };
}

const EXTENSION_MIMES: Record<string, string[]> = {
  ".pdf": ["application/pdf"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".ics": ["text/calendar", "text/plain"],
};

export function validateAttachmentFile(
  file: { name: string; type: string; size: number },
  allowedExtensions: string[] = [".pdf", ".png", ".jpg", ".jpeg", ".ics"],
  headerBytes?: Uint8Array,
): { valid: boolean; error?: string } {
  const lower = file.name.toLowerCase();
  const matchedExt = allowedExtensions.find((ext) => lower.endsWith(ext));
  if (!matchedExt) {
    return {
      valid: false,
      error: `Unsupported file type. Allowed extensions: ${allowedExtensions.join(", ")}.`,
    };
  }
  if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
    return { valid: false, error: "Attachment must be between 1 byte and 10 MB." };
  }
  const expectedMimes = EXTENSION_MIMES[matchedExt];
  if (file.type && expectedMimes && !expectedMimes.includes(file.type)) {
    return {
      valid: false,
      error: `MIME type "${file.type}" does not match ${matchedExt} file extension.`,
    };
  }
  if (headerBytes && headerBytes.length >= 4) {
    if (matchedExt === ".pdf") {
      const sig = String.fromCharCode(
        headerBytes[0],
        headerBytes[1],
        headerBytes[2],
        headerBytes[3],
      );
      if (sig !== "%PDF") {
        return { valid: false, error: "Attachment header is not a valid PDF document." };
      }
    } else if (matchedExt === ".png") {
      const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
      if (headerBytes.length < 8 || !pngSig.every((b, idx) => headerBytes[idx] === b)) {
        return { valid: false, error: "Attachment header is not a valid PNG image." };
      }
    } else if (matchedExt === ".jpg" || matchedExt === ".jpeg") {
      if (headerBytes[0] !== 0xff || headerBytes[1] !== 0xd8 || headerBytes[2] !== 0xff) {
        return { valid: false, error: "Attachment header is not a valid JPEG image." };
      }
    } else if (matchedExt === ".ics") {
      const textStart = new TextDecoder()
        .decode(headerBytes)
        .replace(/^\uFEFF/, "")
        .trimStart();
      if (!textStart.startsWith("BEGIN:VCALENDAR")) {
        return { valid: false, error: "Attachment is not a valid iCalendar (.ics) file." };
      }
    }
  }
  return { valid: true };
}

export function validateExternalUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function formatDisplayDate(iso: string | null | undefined): string {
  if (!iso) return "Not specified";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDisplayDateTime(iso: string | null | undefined): string {
  if (!iso) return "Not specified";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDisplayDate(iso);
}

export function deriveInternshipPhase(
  internship: Pick<Internship, "status" | "application_start" | "application_deadline">,
  now = new Date(),
): InternshipPhase {
  if (internship.status === "draft") return "draft";
  if (internship.status === "archived") return "archived";

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const deadline = new Date(`${internship.application_deadline.slice(0, 10)}T23:59:59`);
  if (Number.isNaN(deadline.getTime())) return "expired";
  if (deadline.getTime() < today.getTime()) return "expired";

  if (internship.application_start) {
    const start = new Date(`${internship.application_start.slice(0, 10)}T00:00:00`);
    if (!Number.isNaN(start.getTime()) && start.getTime() > now.getTime()) {
      return "upcoming";
    }
  }

  const daysRemaining = Math.ceil((deadline.getTime() - today.getTime()) / 86_400_000);
  if (daysRemaining <= 7) return "closing_soon";
  return "active";
}

export function canPerformAdminAction(
  profile: Pick<Profile, "role" | "is_active"> | null | undefined,
): boolean {
  return Boolean(profile && profile.is_active && profile.role === "admin");
}

export function canSelfEnrollCourse(
  course: Pick<NptelCourse, "allow_self_enroll" | "status">,
  settings: Pick<PortalSettings, "allow_student_nptel_self_enroll">,
): boolean {
  if (course.status !== "active" && course.status !== "upcoming") return false;
  return Boolean(settings.allow_student_nptel_self_enroll || course.allow_self_enroll);
}

export function inferProgramFromYear(year: AcademicYear): AcademicProgram {
  return year.startsWith("PG") ? "PG" : "UG";
}

export function groupNptelByCourse(
  courses: NptelCourse[],
  enrollments: NptelEnrollment[],
): Map<string, NptelEnrollment[]> {
  const map = new Map<string, NptelEnrollment[]>();
  for (const c of courses) {
    map.set(c.id, []);
  }
  for (const e of enrollments) {
    if (e.enrollment_status !== "enrolled") continue;
    const list = map.get(e.course_id) || [];
    list.push(e);
    map.set(e.course_id, list);
  }
  return map;
}

export function filterSearchResults(
  items: SearchResultItem[],
  query: string,
  limit = 9,
): SearchResultItem[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return items.slice(0, Math.min(7, limit));
  return items
    .filter((item) => {
      const haystack = `${item.title} ${item.type} ${item.description}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    })
    .slice(0, limit);
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatIcsTimestamp(iso: string, allDay: boolean, addUtcDays = 0): string {
  const d = new Date(iso);
  if (addUtcDays !== 0) {
    d.setUTCDate(d.getUTCDate() + addUtcDays);
  }
  if (allDay) {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}${m}${day}`;
  }
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

export function generateIcsContent(events: CalendarEvent[]): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Chemistry Department Academic Portal//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const ev of events) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeIcsText(ev.id)}@chemistry-portal`);
    lines.push(`DTSTAMP:${formatIcsTimestamp(ev.created_at || new Date().toISOString(), false)}`);
    if (ev.all_day) {
      const startStamp = formatIcsTimestamp(ev.start_datetime, true);
      // RFC 5545 requires exclusive DTEND for VALUE=DATE (+1 day past the inclusive end date)
      let endStamp = formatIcsTimestamp(ev.end_datetime, true, 1);
      if (endStamp <= startStamp) {
        endStamp = formatIcsTimestamp(ev.start_datetime, true, 1);
      }
      lines.push(`DTSTART;VALUE=DATE:${startStamp}`);
      lines.push(`DTEND;VALUE=DATE:${endStamp}`);
    } else {
      lines.push(`DTSTART:${formatIcsTimestamp(ev.start_datetime, false)}`);
      lines.push(`DTEND:${formatIcsTimestamp(ev.end_datetime, false)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.description) lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    lines.push(`CATEGORIES:${escapeIcsText(ev.event_type)}`);
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
