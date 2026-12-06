import { buildPdfBytes } from "../samplePdf";
import type {
  AcademicFile,
  AdminAuditLog,
  Announcement,
  CalendarEvent,
  DownloadHistoryEntry,
  Internship,
  NptelCourse,
  NptelEnrollment,
  NptelReminder,
  PortalNotification,
  PortalSettings,
  Profile,
  StudentInvitation,
} from "../types";
import {
  PermissionDeniedError,
  ValidationError,
  canPerformAdminAction,
  canSelfEnrollCourse,
  validateAttachmentFile,
  validateExternalUrl,
  validatePdfFile,
} from "../validation";

const STORAGE_KEY = "chem-portal-preview-db-v1";
const SESSION_KEY = "chem-portal-preview-user-id";
const DOWNLOAD_HISTORY_KEY = "chem-portal-download-history-v1";

export interface PreviewDatabase {
  settings: PortalSettings;
  profiles: Profile[];
  invitations: StudentInvitation[];
  academicFiles: AcademicFile[];
  internships: Internship[];
  nptelCourses: NptelCourse[];
  nptelEnrollments: NptelEnrollment[];
  nptelReminders: NptelReminder[];
  announcements: Announcement[];
  calendarEvents: CalendarEvent[];
  notifications: Omit<PortalNotification, "read">[];
  notificationReads: Record<string, string[]>; // userId -> notificationId[]
  auditLogs: AdminAuditLog[];
  fileBlobs: Record<string, string>; // storagePath -> base64 data URL for uploaded files
}

function isoOffsetDays(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function dateOffsetDays(days: number): string {
  return isoOffsetDays(days).slice(0, 10);
}

export function createSeedPreviewDatabase(): PreviewDatabase {
  const adminId = "00000000-0000-4000-8000-000000000001";
  const student1Id = "00000000-0000-4000-8000-000000000002";
  const student2Id = "00000000-0000-4000-8000-000000000003";
  const student3Id = "00000000-0000-4000-8000-000000000004";

  const c1 = "10000000-0000-4000-8000-000000000001";
  const c2 = "10000000-0000-4000-8000-000000000002";
  const c3 = "10000000-0000-4000-8000-000000000003";

  const f1 = "20000000-0000-4000-8000-000000000001";
  const f2 = "20000000-0000-4000-8000-000000000002";
  const f3 = "20000000-0000-4000-8000-000000000003";
  const f4 = "20000000-0000-4000-8000-000000000004";
  const f5 = "20000000-0000-4000-8000-000000000005";
  const f6 = "20000000-0000-4000-8000-000000000006";

  const i1 = "30000000-0000-4000-8000-000000000001";
  const i2 = "30000000-0000-4000-8000-000000000002";
  const i3 = "30000000-0000-4000-8000-000000000003";
  const i4 = "30000000-0000-4000-8000-000000000004";

  const a1 = "40000000-0000-4000-8000-000000000001";
  const a2 = "40000000-0000-4000-8000-000000000002";
  const a3 = "40000000-0000-4000-8000-000000000003";

  const r1 = "50000000-0000-4000-8000-000000000001";
  const r2 = "50000000-0000-4000-8000-000000000002";
  const r3 = "50000000-0000-4000-8000-000000000003";

  const e1 = "60000000-0000-4000-8000-000000000001";
  const e2 = "60000000-0000-4000-8000-000000000002";
  const e3 = "60000000-0000-4000-8000-000000000003";
  const e4 = "60000000-0000-4000-8000-000000000004";
  const e5 = "60000000-0000-4000-8000-000000000005";

  return {
    settings: {
      id: 1,
      department_name: "Department of Chemistry",
      college_name: "Institute of Chemical Sciences",
      allowed_email_domains: ["chemistry.edu"],
      allow_student_nptel_self_enroll: false,
      updated_at: isoOffsetDays(-1),
    },
    profiles: [
      {
        id: adminId,
        full_name: "Dr. Meera Nair",
        email: "meera.nair@chemistry.edu",
        student_id: null,
        academic_program: "PG",
        academic_year: "PG 2nd Year",
        role: "admin",
        is_active: true,
        notification_preferences: { email_notifications: true, deadline_reminders: true },
        created_at: isoOffsetDays(-90),
        updated_at: isoOffsetDays(-2),
      },
      {
        id: student1Id,
        full_name: "Arjun Sharma",
        email: "arjun.sharma@chemistry.edu",
        student_id: "CHEM-2023-041",
        academic_program: "UG",
        academic_year: "UG 3rd Year",
        role: "student",
        is_active: true,
        notification_preferences: { email_notifications: true, deadline_reminders: true },
        created_at: isoOffsetDays(-60),
        updated_at: isoOffsetDays(-1),
      },
      {
        id: student2Id,
        full_name: "Nisha Roy",
        email: "nisha.roy@chemistry.edu",
        student_id: "CHEM-2025-112",
        academic_program: "PG",
        academic_year: "PG 1st Year",
        role: "student",
        is_active: true,
        notification_preferences: { email_notifications: true, deadline_reminders: true },
        created_at: isoOffsetDays(-45),
        updated_at: isoOffsetDays(-3),
      },
      {
        id: student3Id,
        full_name: "Rohan Das",
        email: "rohan.das@chemistry.edu",
        student_id: "CHEM-2024-088",
        academic_program: "UG",
        academic_year: "UG 2nd Year",
        role: "student",
        is_active: true,
        notification_preferences: { email_notifications: false, deadline_reminders: true },
        created_at: isoOffsetDays(-30),
        updated_at: isoOffsetDays(-4),
      },
    ],
    invitations: [
      {
        id: "70000000-0000-4000-8000-000000000001",
        email: "kavya.menon@chemistry.edu",
        full_name: "Kavya Menon",
        student_id: "CHEM-2026-019",
        academic_program: "UG",
        academic_year: "UG 1st Year",
        invite_token: "chem-invite-kavya-2026",
        status: "pending",
        expires_at: isoOffsetDays(14),
        invited_by: adminId,
        accepted_at: null,
        created_at: isoOffsetDays(-1),
      },
    ],
    academicFiles: [
      {
        id: f1,
        title: "Organic Chemistry III — End Semester 2024",
        description:
          "End-semester question paper covering pericyclic reactions, stereochemistry, and heterocycles.",
        file_name: "organic-chem-iii-2024.pdf",
        storage_path: "ug-3rd-year/previous_year_question/organic-chem-iii-2024.pdf",
        file_type: "application/pdf",
        file_size: 1_887_436,
        category: "previous_year_question",
        program: "UG",
        academic_year: "UG 3rd Year",
        semester: "Semester V",
        subject: "Organic Chemistry",
        uploaded_by: adminId,
        created_at: isoOffsetDays(-2),
        updated_at: isoOffsetDays(-2),
      },
      {
        id: f2,
        title: "Coordination Chemistry & Crystal Field Theory",
        description:
          "Complete lecture notes on Jahn-Teller distortion, Tanabe-Sugano diagrams, and spectrochemical series.",
        file_name: "coordination-chemistry-cft.pdf",
        storage_path: "ug-3rd-year/study_note/coordination-chemistry-cft.pdf",
        file_type: "application/pdf",
        file_size: 4_299_161,
        category: "study_note",
        program: "UG",
        academic_year: "UG 3rd Year",
        semester: "Semester VI",
        subject: "Inorganic Chemistry",
        uploaded_by: adminId,
        created_at: isoOffsetDays(-1),
        updated_at: isoOffsetDays(-1),
      },
      {
        id: f3,
        title: "Quantum Mechanics & Molecular Spectroscopy",
        description:
          "Postgraduate solved problems and derivation sheets for rotational and vibrational spectra.",
        file_name: "quantum-spectroscopy-notes.pdf",
        storage_path: "pg-1st-year/study_note/quantum-spectroscopy-notes.pdf",
        file_type: "application/pdf",
        file_size: 3_355_443,
        category: "study_note",
        program: "PG",
        academic_year: "PG 1st Year",
        semester: "Semester II",
        subject: "Physical Chemistry",
        uploaded_by: adminId,
        created_at: isoOffsetDays(-5),
        updated_at: isoOffsetDays(-5),
      },
      {
        id: f4,
        title: "Chemical Thermodynamics — Mid-Sem Paper",
        description:
          "Mid-semester assessment on Gibbs free energy, fugacity, and phase equilibria.",
        file_name: "chemical-thermodynamics-midsem.pdf",
        storage_path: "ug-2nd-year/previous_year_question/chemical-thermodynamics-midsem.pdf",
        file_type: "application/pdf",
        file_size: 1_153_433,
        category: "previous_year_question",
        program: "UG",
        academic_year: "UG 2nd Year",
        semester: "Semester IV",
        subject: "Physical Chemistry",
        uploaded_by: adminId,
        created_at: isoOffsetDays(-8),
        updated_at: isoOffsetDays(-8),
      },
      {
        id: f5,
        title: "Atomic Structure & Periodic Trends",
        description:
          "Foundational lecture compendium for first-year undergraduate chemistry students.",
        file_name: "atomic-structure-ug1.pdf",
        storage_path: "ug-1st-year/study_note/atomic-structure-ug1.pdf",
        file_type: "application/pdf",
        file_size: 2_411_724,
        category: "study_note",
        program: "UG",
        academic_year: "UG 1st Year",
        semester: "Semester I",
        subject: "Inorganic Chemistry",
        uploaded_by: adminId,
        created_at: isoOffsetDays(-11),
        updated_at: isoOffsetDays(-11),
      },
      {
        id: f6,
        title: "Advanced Organometallic Catalysis 2024",
        description:
          "PG 2nd Year question paper on cross-coupling cycles and asymmetric hydrogenation.",
        file_name: "organometallic-catalysis-pg2.pdf",
        storage_path: "pg-2nd-year/previous_year_question/organometallic-catalysis-pg2.pdf",
        file_type: "application/pdf",
        file_size: 1_942_000,
        category: "previous_year_question",
        program: "PG",
        academic_year: "PG 2nd Year",
        semester: "Semester III",
        subject: "Inorganic Chemistry",
        uploaded_by: adminId,
        created_at: isoOffsetDays(-6),
        updated_at: isoOffsetDays(-6),
      },
    ],
    internships: [
      {
        id: i1,
        title: "Summer Student Programme 2026",
        institution: "IISER Pune",
        description:
          "Work alongside faculty mentors on active research problems across synthetic organic chemistry, catalysis, and chemical biology.",
        eligibility: "UG 2nd & 3rd Year",
        programme_type: "Research Internship",
        application_url: "https://www.iiserpune.ac.in/research/summer-student-programme",
        application_start: dateOffsetDays(-10),
        application_deadline: dateOffsetDays(5),
        location: "Pune, Maharashtra",
        duration: "8 weeks",
        stipend: "INR 10,000 / month",
        featured: true,
        status: "published",
        attachment_path: "iiser-pune-ssp-brochure.pdf",
        created_by: adminId,
        created_at: isoOffsetDays(-12),
        updated_at: isoOffsetDays(-1),
      },
      {
        id: i2,
        title: "Research Internship Award",
        institution: "IIT Bombay",
        description:
          "A research-intensive programme pairing selected chemistry students with faculty advisors in spectroscopy and materials laboratories.",
        eligibility: "UG 3rd Year & PG",
        programme_type: "Summer Research",
        application_url: "https://www.ircc.iitb.ac.in/IRCC-Webpage/rnd/Internship",
        application_start: dateOffsetDays(-5),
        application_deadline: dateOffsetDays(18),
        location: "Mumbai, Maharashtra",
        duration: "6-8 weeks",
        stipend: "Provided",
        featured: false,
        status: "published",
        attachment_path: null,
        created_by: adminId,
        created_at: isoOffsetDays(-7),
        updated_at: isoOffsetDays(-2),
      },
      {
        id: i3,
        title: "Chemical Sciences Winter Fellowship",
        institution: "IACS Kolkata",
        description:
          "Upcoming laboratory rotation covering supramolecular chemistry and electrocatalysis.",
        eligibility: "PG 1st Year",
        programme_type: "Fellowship",
        application_url: "https://www.iacs.res.in/academic-programmes",
        application_start: dateOffsetDays(6),
        application_deadline: dateOffsetDays(30),
        location: "Kolkata, West Bengal",
        duration: "10 weeks",
        stipend: "INR 12,500 / month",
        featured: false,
        status: "published",
        attachment_path: null,
        created_by: adminId,
        created_at: isoOffsetDays(-3),
        updated_at: isoOffsetDays(-3),
      },
      {
        id: i4,
        title: "National Analytical Chemistry Workshop",
        institution: "CSIR-NCL Pune",
        description:
          "Previous cycle hands-on instrumentation programme (closed for current cycle).",
        eligibility: "UG & PG",
        programme_type: "Research Institute",
        application_url: "https://www.ncl-india.org/",
        application_start: dateOffsetDays(-40),
        application_deadline: dateOffsetDays(-4),
        location: "Pune, Maharashtra",
        duration: "4 weeks",
        stipend: "Certificate + Travel",
        featured: false,
        status: "published",
        attachment_path: null,
        created_by: adminId,
        created_at: isoOffsetDays(-42),
        updated_at: isoOffsetDays(-4),
      },
    ],
    nptelCourses: [
      {
        id: c1,
        course_code: "CY12",
        course_name: "Polymer Chemistry",
        institution: "IIT Kharagpur",
        instructor: "Prof. Dibakar Dhara",
        description:
          "Step-growth and chain-growth polymerization kinetics, molecular weight distributions, and polymer characterization.",
        enrollment_start: dateOffsetDays(-30),
        enrollment_deadline: dateOffsetDays(-5),
        course_start: dateOffsetDays(-20),
        course_end: dateOffsetDays(55),
        exam_date: dateOffsetDays(62),
        exam_fee_deadline: dateOffsetDays(14),
        exam_fee: 1000,
        allow_self_enroll: false,
        status: "active",
        created_at: isoOffsetDays(-35),
        updated_at: isoOffsetDays(-2),
      },
      {
        id: c2,
        course_code: "CY08",
        course_name: "Spectroscopic Techniques for Chemists",
        institution: "IISER Thiruvananthapuram",
        instructor: "Prof. K. George Thomas",
        description:
          "UV-Vis, fluorescence, FT-IR, Raman, NMR, and EPR applications in molecular structural elucidation.",
        enrollment_start: dateOffsetDays(-25),
        enrollment_deadline: dateOffsetDays(10),
        course_start: dateOffsetDays(-10),
        course_end: dateOffsetDays(45),
        exam_date: dateOffsetDays(52),
        exam_fee_deadline: dateOffsetDays(19),
        exam_fee: 1000,
        allow_self_enroll: true,
        status: "active",
        created_at: isoOffsetDays(-28),
        updated_at: isoOffsetDays(-2),
      },
      {
        id: c3,
        course_code: "CY21",
        course_name: "Environmental Chemistry",
        institution: "IIT Roorkee",
        instructor: "Prof. Anjali Patel",
        description:
          "Atmospheric photochemistry, water quality equilibria, green remediation, and trace pollutant analysis.",
        enrollment_start: dateOffsetDays(-20),
        enrollment_deadline: dateOffsetDays(12),
        course_start: dateOffsetDays(-12),
        course_end: dateOffsetDays(60),
        exam_date: dateOffsetDays(68),
        exam_fee_deadline: dateOffsetDays(22),
        exam_fee: 1000,
        allow_self_enroll: false,
        status: "active",
        created_at: isoOffsetDays(-22),
        updated_at: isoOffsetDays(-1),
      },
    ],
    nptelEnrollments: [
      {
        id: "80000000-0000-4000-8000-000000000001",
        course_id: c1,
        student_id: student1Id,
        enrollment_status: "enrolled",
        enrolled_at: isoOffsetDays(-18),
      },
      {
        id: "80000000-0000-4000-8000-000000000002",
        course_id: c1,
        student_id: student2Id,
        enrollment_status: "enrolled",
        enrolled_at: isoOffsetDays(-17),
      },
      {
        id: "80000000-0000-4000-8000-000000000003",
        course_id: c3,
        student_id: student1Id,
        enrollment_status: "enrolled",
        enrolled_at: isoOffsetDays(-14),
      },
      {
        id: "80000000-0000-4000-8000-000000000004",
        course_id: c2,
        student_id: student3Id,
        enrollment_status: "enrolled",
        enrolled_at: isoOffsetDays(-12),
      },
    ],
    nptelReminders: [
      {
        id: r1,
        course_id: c1,
        title: "Polymer Chemistry — Assignment 4 Submission",
        description:
          "Complete Week 4 numerical problems on living anionic polymerization before portal lock.",
        reminder_type: "assignment",
        deadline: isoOffsetDays(3, 23, 59),
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-1),
        updated_at: isoOffsetDays(-1),
      },
      {
        id: r2,
        course_id: c1,
        title: "CY12 Examination Fee Payment Window",
        description:
          "Submit INR 1,000 exam registration fee and upload receipt confirmation to department coordinator.",
        reminder_type: "exam_fee",
        deadline: isoOffsetDays(14, 17, 0),
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-2),
        updated_at: isoOffsetDays(-2),
      },
      {
        id: r3,
        course_id: c3,
        title: "Environmental Chemistry — Quiz 6",
        description:
          "Multiple-choice assessment covering carbonate equilibria and BOD calculations.",
        reminder_type: "assignment",
        deadline: isoOffsetDays(6, 23, 59),
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-1),
        updated_at: isoOffsetDays(-1),
      },
    ],
    announcements: [
      {
        id: a1,
        title: "Mid-Semester Examination Schedule Revised",
        description:
          "Updated room allocations and invigilation roster for UG & PG Chemistry papers are now posted.",
        category: "Academic",
        priority: "important",
        attachment_path: "midsem-schedule-2026.pdf",
        published_at: isoOffsetDays(-1, 9, 0),
        expires_at: isoOffsetDays(30),
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-1, 9, 0),
        updated_at: isoOffsetDays(-1, 9, 0),
      },
      {
        id: a2,
        title: "Department Seminar: Sustainable Green Catalysis",
        description:
          "Guest lecture by Prof. S. Balasubramanian in Seminar Hall B at 4:00 PM. Attendance recommended for UG 3rd Year and PG batches.",
        category: "Department",
        priority: "normal",
        attachment_path: null,
        published_at: isoOffsetDays(-2, 11, 30),
        expires_at: isoOffsetDays(20),
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-2, 11, 30),
        updated_at: isoOffsetDays(-2, 11, 30),
      },
      {
        id: a3,
        title: "Spectroscopy Lab Safety & Calibration Notice",
        description:
          "FT-IR and UV-Vis benchtop stations undergo scheduled calibration this Friday morning.",
        category: "Laboratory",
        priority: "urgent",
        attachment_path: null,
        published_at: isoOffsetDays(0, 8, 15),
        expires_at: isoOffsetDays(14),
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(0, 8, 15),
        updated_at: isoOffsetDays(0, 8, 15),
      },
    ],
    calendarEvents: [
      {
        id: e1,
        title: "Physical Chemistry Practical Assessment",
        description: "Conductometric and potentiometric titration evaluation for UG 3rd Year.",
        event_type: "Internal Exam",
        start_datetime: isoOffsetDays(0, 11, 30),
        end_datetime: isoOffsetDays(0, 13, 30),
        all_day: false,
        source: "chemistry_department",
        location: "Physical Chemistry Lab 2",
        attachment_path: null,
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-5),
        updated_at: isoOffsetDays(-5),
      },
      {
        id: e2,
        title: "Green Catalysis Seminar",
        description: "Department colloquium on heterogeneous catalysts for biomass conversion.",
        event_type: "Seminar",
        start_datetime: isoOffsetDays(0, 16, 0),
        end_datetime: isoOffsetDays(0, 17, 15),
        all_day: false,
        source: "chemistry_department",
        location: "Chemistry Seminar Hall B",
        attachment_path: null,
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-4),
        updated_at: isoOffsetDays(-4),
      },
      {
        id: e3,
        title: "Mid-Semester Examinations Begin",
        description: "College-wide mid-semester examination session across UG and PG programmes.",
        event_type: "Semester Exam",
        start_datetime: isoOffsetDays(4, 9, 30),
        end_datetime: isoOffsetDays(4, 12, 30),
        all_day: false,
        source: "college",
        location: "Main Examination Block",
        attachment_path: "official-college-calendar.pdf",
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-10),
        updated_at: isoOffsetDays(-10),
      },
      {
        id: e4,
        title: "Laboratory Safety & Chemical Hygiene Workshop",
        description:
          "Mandatory orientation on fume hood protocols, SDS compliance, and solvent disposal.",
        event_type: "Workshop",
        start_datetime: isoOffsetDays(4, 14, 0),
        end_datetime: isoOffsetDays(4, 16, 0),
        all_day: false,
        source: "chemistry_department",
        location: "Analytical Lab Auditorium",
        attachment_path: null,
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-3),
        updated_at: isoOffsetDays(-3),
      },
      {
        id: e5,
        title: "Annual Science Convocation Holiday",
        description: "Academic classes suspended per official college calendar.",
        event_type: "Holiday",
        start_datetime: isoOffsetDays(9, 0, 0),
        end_datetime: isoOffsetDays(9, 23, 59),
        all_day: true,
        source: "college",
        location: "Main Campus",
        attachment_path: "official-college-calendar.pdf",
        is_published: true,
        created_by: adminId,
        created_at: isoOffsetDays(-12),
        updated_at: isoOffsetDays(-12),
      },
    ],
    notifications: [
      {
        id: "90000000-0000-4000-8000-000000000001",
        title: "Mid-Semester Examination Schedule Revised",
        description: "Updated room allocations for mid-semester papers are now available.",
        category: "Academic",
        priority: "important",
        target_path: "/announcements",
        source_type: "announcement",
        source_id: a1,
        target_course_id: null,
        created_at: isoOffsetDays(0, 9, 0),
      },
      {
        id: "90000000-0000-4000-8000-000000000002",
        title: "Coordination Chemistry & Crystal Field Theory uploaded",
        description: "Inorganic Chemistry · UG 3rd Year (Semester VI)",
        category: "Study Materials",
        priority: "normal",
        target_path: `/repository/${f2}`,
        source_type: "academic_file",
        source_id: f2,
        target_course_id: null,
        created_at: isoOffsetDays(-1, 16, 20),
      },
      {
        id: "90000000-0000-4000-8000-000000000003",
        title: "Polymer Chemistry — Assignment 4 Submission",
        description: "Complete Week 4 numerical problems before portal lock.",
        category: "NPTEL",
        priority: "important",
        target_path: `/nptel/${c1}`,
        source_type: "nptel_reminder",
        source_id: r1,
        target_course_id: c1,
        created_at: isoOffsetDays(-1, 14, 0),
      },
      {
        id: "90000000-0000-4000-8000-000000000004",
        title: "IISER Pune — Summer Student Programme 2026",
        description: "Application window closes soon. Verify eligibility and submit application.",
        category: "Internship",
        priority: "important",
        target_path: `/internships/${i1}`,
        source_type: "internship",
        source_id: i1,
        target_course_id: null,
        created_at: isoOffsetDays(-2, 11, 0),
      },
    ],
    notificationReads: {
      [student1Id]: ["90000000-0000-4000-8000-000000000004"],
    },
    auditLogs: [
      {
        id: "a0000000-0000-4000-8000-000000000001",
        actor_id: adminId,
        actor_name: "Dr. Meera Nair",
        action: "upload_document",
        entity_type: "academic_file",
        entity_id: f2,
        summary: "Uploaded Coordination Chemistry & Crystal Field Theory (UG 3rd Year)",
        metadata: {},
        created_at: isoOffsetDays(-1, 16, 20),
      },
      {
        id: "a0000000-0000-4000-8000-000000000002",
        actor_id: adminId,
        actor_name: "Dr. Meera Nair",
        action: "publish_announcement",
        entity_type: "announcement",
        entity_id: a1,
        summary: "Published Mid-Semester Examination Schedule Revised",
        metadata: {},
        created_at: isoOffsetDays(-1, 9, 0),
      },
    ],
    fileBlobs: {},
  };
}

export function loadPreviewDb(): PreviewDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as PreviewDatabase;
    }
  } catch {
    // Fallback to clean seed if corrupted
  }
  const seed = createSeedPreviewDatabase();
  savePreviewDb(seed);
  return seed;
}

export function savePreviewDb(db: PreviewDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function resetPreviewDb(): PreviewDatabase {
  const seed = createSeedPreviewDatabase();
  savePreviewDb(seed);
  return seed;
}

export function getPreviewSessionUserId(): string | null {
  return localStorage.getItem(SESSION_KEY);
}

export function setPreviewSessionUserId(userId: string | null): void {
  if (userId) localStorage.setItem(SESSION_KEY, userId);
  else localStorage.removeItem(SESSION_KEY);
}

export function getCurrentPreviewProfile(db: PreviewDatabase): Profile | null {
  const uid = getPreviewSessionUserId();
  if (!uid) return null;
  const profile = db.profiles.find((p) => p.id === uid) || null;
  return profile;
}

export function assertPreviewAdmin(profile: Profile | null): asserts profile is Profile {
  if (!canPerformAdminAction(profile)) {
    throw new PermissionDeniedError();
  }
}

export function assertPreviewActiveUser(profile: Profile | null): asserts profile is Profile {
  if (!profile) {
    throw new PermissionDeniedError("Authentication required.");
  }
  if (!profile.is_active) {
    throw new PermissionDeniedError("Your account has been deactivated by the department.");
  }
}

export function recordPreviewAudit(
  db: PreviewDatabase,
  actor: Profile,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
): void {
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    actor_id: actor.id,
    actor_name: actor.full_name,
    action,
    entity_type: entityType,
    entity_id: entityId,
    summary,
    metadata: {},
    created_at: new Date().toISOString(),
  });
}

export async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read file contents."));
    reader.readAsDataURL(file);
  });
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] || "";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function getPreviewPdfBytes(db: PreviewDatabase, file: AcademicFile): Uint8Array {
  const stored = db.fileBlobs[file.storage_path];
  if (stored) {
    return dataUrlToUint8Array(stored);
  }
  return buildPdfBytes({
    title: file.title,
    subtitle: `${file.category === "previous_year_question" ? "Previous Year Question Paper" : "Study Notes"}`,
    subject: file.subject,
    semester: file.semester,
    year: file.academic_year,
    description: file.description,
    pageCount: file.category === "study_note" ? 4 : 3,
  });
}

export function getLocalDownloadHistory(userId: string): DownloadHistoryEntry[] {
  try {
    const raw = localStorage.getItem(`${DOWNLOAD_HISTORY_KEY}:${userId}`);
    return raw ? (JSON.parse(raw) as DownloadHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendLocalDownloadHistory(userId: string, file: AcademicFile): void {
  const current = getLocalDownloadHistory(userId);
  const next: DownloadHistoryEntry[] = [
    {
      id: crypto.randomUUID(),
      file_id: file.id,
      title: file.title,
      subject: `${file.subject} · ${file.academic_year}`,
      downloaded_at: new Date().toISOString(),
    },
    ...current.filter((item) => item.file_id !== file.id),
  ].slice(0, 20);
  localStorage.setItem(`${DOWNLOAD_HISTORY_KEY}:${userId}`, JSON.stringify(next));
}

export const previewValidators = {
  validatePdfFile,
  validateAttachmentFile,
  validateExternalUrl,
  canSelfEnrollCourse,
  ValidationError,
};
