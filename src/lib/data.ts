import {
  Beaker,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  CircleUserRound,
  FileText,
  FlaskConical,
  GraduationCap,
  Megaphone,
  Settings,
  ShieldCheck,
} from "lucide-react";

export const navItems = [
  { label: "Dashboard", path: "/", icon: Beaker },
  { label: "Academic Repository", path: "/repository", icon: BookOpen },
  { label: "Internship Help Desk", path: "/internships", icon: BriefcaseBusiness },
  { label: "Operation NPTEL", path: "/nptel", icon: GraduationCap },
  { label: "Chemistry Calendar", path: "/calendar", icon: CalendarDays },
  { label: "Announcements", path: "/announcements", icon: Megaphone },
];

export const adminNav = [
  { label: "Overview", icon: ShieldCheck },
  { label: "Student Management", icon: CircleUserRound },
  { label: "Academic Repository", icon: FileText },
  { label: "Internship Management", icon: BriefcaseBusiness },
  { label: "NPTEL Management", icon: FlaskConical },
  { label: "Calendar Management", icon: CalendarDays },
  { label: "Announcements", icon: Megaphone },
  { label: "Settings", icon: Settings },
];
