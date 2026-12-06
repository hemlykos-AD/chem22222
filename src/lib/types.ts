export type UserRole = "admin" | "student";
export type AcademicProgram = "UG" | "PG";
export type AcademicYear =
  | "UG 1st Year"
  | "UG 2nd Year"
  | "UG 3rd Year"
  | "PG 1st Year"
  | "PG 2nd Year";

export type FileCategory = "previous_year_question" | "study_note";
export type InternshipStatus = "draft" | "published" | "archived";
export type InternshipPhase =
  | "upcoming"
  | "active"
  | "closing_soon"
  | "expired"
  | "draft"
  | "archived";
export type NptelStatus = "upcoming" | "active" | "completed" | "archived";
export type EnrollmentStatus = "enrolled" | "dropped" | "completed";
export type ReminderType = "assignment" | "exam_fee" | "registration" | "general";
export type AnnouncementPriority = "normal" | "important" | "urgent";
export type EventSource = "college" | "chemistry_department";
export type NotificationCategory =
  | "Academic"
  | "Study Materials"
  | "NPTEL"
  | "Internship"
  | "Events";

export interface NotificationPreferences {
  email_notifications: boolean;
  deadline_reminders: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  student_id: string | null;
  academic_program: AcademicProgram;
  academic_year: AcademicYear;
  role: UserRole;
  is_active: boolean;
  notification_preferences: NotificationPreferences;
  created_at: string;
  updated_at: string;
}

export interface StudentInvitation {
  id: string;
  email: string;
  full_name: string;
  student_id: string | null;
  academic_program: AcademicProgram;
  academic_year: AcademicYear;
  invite_token: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  expires_at: string;
  invited_by: string | null;
  accepted_at: string | null;
  created_at: string;
}

export interface PortalSettings {
  id: number;
  department_name: string;
  college_name: string;
  allowed_email_domains: string[];
  allow_student_nptel_self_enroll: boolean;
  updated_at: string;
}

export interface AcademicFile {
  id: string;
  title: string;
  description: string;
  file_name: string;
  storage_path: string;
  file_type: string;
  file_size: number;
  category: FileCategory;
  program: AcademicProgram;
  academic_year: AcademicYear;
  semester: string;
  subject: string;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Internship {
  id: string;
  title: string;
  institution: string;
  description: string;
  eligibility: string;
  programme_type: string;
  application_url: string;
  application_start: string | null;
  application_deadline: string;
  location: string;
  duration: string;
  stipend: string;
  featured: boolean;
  status: InternshipStatus;
  attachment_path: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface NptelCourse {
  id: string;
  course_code: string;
  course_name: string;
  institution: string;
  instructor: string;
  description: string;
  enrollment_start: string | null;
  enrollment_deadline: string | null;
  course_start: string | null;
  course_end: string | null;
  exam_date: string | null;
  exam_fee_deadline: string | null;
  exam_fee: number | null;
  allow_self_enroll: boolean;
  status: NptelStatus;
  created_at: string;
  updated_at: string;
}

export interface NptelEnrollment {
  id: string;
  course_id: string;
  student_id: string;
  enrollment_status: EnrollmentStatus;
  enrolled_at: string;
  student?: Pick<
    Profile,
    "id" | "full_name" | "student_id" | "academic_program" | "academic_year"
  > & {
    email?: string;
  };
}

export interface NptelReminder {
  id: string;
  course_id: string;
  title: string;
  description: string;
  reminder_type: ReminderType;
  deadline: string;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  course?: Pick<NptelCourse, "id" | "course_code" | "course_name">;
}

export interface Announcement {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: AnnouncementPriority;
  attachment_path: string | null;
  published_at: string;
  expires_at: string | null;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  event_type: string;
  start_datetime: string;
  end_datetime: string;
  all_day: boolean;
  source: EventSource;
  location: string;
  attachment_path: string | null;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PortalNotification {
  id: string;
  title: string;
  description: string;
  category: NotificationCategory;
  priority: AnnouncementPriority;
  target_path: string;
  source_type: string;
  source_id: string;
  target_course_id: string | null;
  created_at: string;
  read: boolean;
}

export interface AdminAuditLog {
  id: string;
  actor_id: string | null;
  actor_name?: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface SearchResultItem {
  id: string;
  title: string;
  type:
    | "Question Papers"
    | "Study Notes"
    | "Internships"
    | "NPTEL Courses"
    | "Announcements"
    | "Calendar Events";
  description: string;
  path: string;
}

export interface DownloadHistoryEntry {
  id: string;
  file_id: string;
  title: string;
  subject: string;
  downloaded_at: string;
}

export const ACADEMIC_YEARS: AcademicYear[] = [
  "UG 1st Year",
  "UG 2nd Year",
  "UG 3rd Year",
  "PG 1st Year",
  "PG 2nd Year",
];

export const SEMESTERS = [
  "Semester I",
  "Semester II",
  "Semester III",
  "Semester IV",
  "Semester V",
  "Semester VI",
];

export const CHEMISTRY_SUBJECTS = [
  "Organic Chemistry",
  "Inorganic Chemistry",
  "Physical Chemistry",
  "Analytical Chemistry",
  "Coordination Chemistry",
  "Quantum Chemistry",
  "Spectroscopy",
  "Polymer Chemistry",
  "Environmental Chemistry",
  "Biochemistry",
];
