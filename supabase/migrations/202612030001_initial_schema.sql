-- Chemistry Academic Portal — Initial Relational Schema
-- Non-destructive migration creating core academic, internship, NPTEL, calendar,
-- announcement, notification, invitation, and audit tables.
--
-- Rollback strategy (execute manually only on empty/non-production DBs):
-- DROP TRIGGER IF EXISTS trg_internship_notify ON public.internships;
-- DROP TRIGGER IF EXISTS trg_academic_file_notify ON public.academic_files;
-- DROP TRIGGER IF EXISTS trg_nptel_reminder_notify ON public.nptel_reminders;
-- DROP TRIGGER IF EXISTS trg_announcement_notify ON public.announcements;
-- DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
-- DROP TABLE IF EXISTS public.admin_audit_logs, public.notification_reads, public.notifications,
--   public.calendar_events, public.announcements, public.nptel_reminders,
--   public.nptel_enrollments, public.nptel_courses, public.internships,
--   public.academic_files, public.student_invitations, public.portal_settings, public.profiles CASCADE;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Timestamp trigger helper
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. Portal settings (singleton configuration row)
CREATE TABLE IF NOT EXISTS public.portal_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  department_name text NOT NULL DEFAULT 'Department of Chemistry',
  college_name text NOT NULL DEFAULT 'Academic Institution',
  allowed_email_domains text[] NOT NULL DEFAULT '{}',
  allow_student_nptel_self_enroll boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.portal_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TRIGGER trg_portal_settings_updated_at
  BEFORE UPDATE ON public.portal_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. Profiles (linked 1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email text NOT NULL UNIQUE,
  student_id text UNIQUE,
  academic_program text NOT NULL CHECK (academic_program IN ('UG', 'PG')),
  academic_year text NOT NULL CHECK (
    academic_year IN ('UG 1st Year', 'UG 2nd Year', 'UG 3rd Year', 'PG 1st Year', 'PG 2nd Year')
  ),
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('admin', 'student')),
  is_active boolean NOT NULL DEFAULT true,
  notification_preferences jsonb NOT NULL DEFAULT '{"email_notifications": true, "deadline_reminders": true}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role_active ON public.profiles(role, is_active);
CREATE INDEX IF NOT EXISTS idx_profiles_program_year ON public.profiles(academic_program, academic_year);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Prevent students from elevating their own role, reactivating themselves, or altering academic assignment
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_is_admin boolean := false;
BEGIN
  -- Allow service_role / postgres migrations when auth.uid() IS NULL
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = true
  ) INTO caller_is_admin;

  IF NOT caller_is_admin THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.academic_program IS DISTINCT FROM OLD.academic_program
       OR NEW.academic_year IS DISTINCT FROM OLD.academic_year
       OR NEW.student_id IS DISTINCT FROM OLD.student_id
       OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Only department administrators can modify role, activation status, or academic assignment.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_guard_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- 4. Student invitations (invite-based onboarding controlled by admins)
CREATE TABLE IF NOT EXISTS public.student_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  student_id text,
  academic_program text NOT NULL CHECK (academic_program IN ('UG', 'PG')),
  academic_year text NOT NULL CHECK (
    academic_year IN ('UG 1st Year', 'UG 2nd Year', 'UG 3rd Year', 'PG 1st Year', 'PG 2nd Year')
  ),
  invite_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  invited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_invitations_email_status ON public.student_invitations(lower(email), status);

-- Enforce invite-only / optional allowlist onboarding on auth.users creation
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite public.student_invitations%ROWTYPE;
  v_domains text[];
  v_email_domain text;
  v_program text;
  v_year text;
  v_full_name text;
  v_student_id text;
BEGIN
  SELECT * INTO v_invite
  FROM public.student_invitations
  WHERE lower(email) = lower(NEW.email)
    AND status = 'pending'
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_invite.id IS NULL THEN
    SELECT allowed_email_domains INTO v_domains FROM public.portal_settings WHERE id = 1;
    v_email_domain := split_part(lower(NEW.email), '@', 2);

    IF v_domains IS NULL OR array_length(v_domains, 1) IS NULL OR NOT (v_email_domain = ANY(v_domains)) THEN
      RAISE EXCEPTION 'Registration requires an active Chemistry Department invitation or an approved institutional email domain.';
    END IF;
  END IF;

  v_program := COALESCE(v_invite.academic_program, NEW.raw_user_meta_data->>'academic_program', 'UG');
  IF v_program NOT IN ('UG', 'PG') THEN
    v_program := 'UG';
  END IF;

  v_year := COALESCE(v_invite.academic_year, NEW.raw_user_meta_data->>'academic_year', 'UG 1st Year');
  IF v_year NOT IN ('UG 1st Year', 'UG 2nd Year', 'UG 3rd Year', 'PG 1st Year', 'PG 2nd Year') THEN
    v_year := 'UG 1st Year';
  END IF;

  v_full_name := COALESCE(v_invite.full_name, NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1));
  v_student_id := COALESCE(v_invite.student_id, NULLIF(trim(NEW.raw_user_meta_data->>'student_id'), ''));

  INSERT INTO public.profiles (
    id, full_name, email, student_id, academic_program, academic_year, role, is_active
  ) VALUES (
    NEW.id,
    v_full_name,
    lower(NEW.email),
    v_student_id,
    v_program,
    v_year,
    'student', -- Always student; admin promotion requires explicit SQL / service-role provisioning
    true
  );

  IF v_invite.id IS NOT NULL THEN
    UPDATE public.student_invitations
    SET status = 'accepted', accepted_at = now()
    WHERE id = v_invite.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 5. Academic Repository Files
CREATE TABLE IF NOT EXISTS public.academic_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  description text NOT NULL DEFAULT '',
  file_name text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  file_type text NOT NULL DEFAULT 'application/pdf' CHECK (file_type = 'application/pdf'),
  file_size bigint NOT NULL CHECK (file_size > 0 AND file_size <= 26214400),
  category text NOT NULL CHECK (category IN ('previous_year_question', 'study_note')),
  program text NOT NULL CHECK (program IN ('UG', 'PG')),
  academic_year text NOT NULL CHECK (
    academic_year IN ('UG 1st Year', 'UG 2nd Year', 'UG 3rd Year', 'PG 1st Year', 'PG 2nd Year')
  ),
  semester text NOT NULL CHECK (char_length(trim(semester)) >= 1),
  subject text NOT NULL CHECK (char_length(trim(subject)) >= 2),
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_academic_files_year_category ON public.academic_files(academic_year, category);
CREATE INDEX IF NOT EXISTS idx_academic_files_created_at ON public.academic_files(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_academic_files_search ON public.academic_files
  USING gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(subject, '') || ' ' || coalesce(description, '')));

CREATE TRIGGER trg_academic_files_updated_at
  BEFORE UPDATE ON public.academic_files
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 6. Internships
CREATE TABLE IF NOT EXISTS public.internships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  institution text NOT NULL CHECK (char_length(trim(institution)) >= 2),
  description text NOT NULL DEFAULT '',
  eligibility text NOT NULL DEFAULT '',
  programme_type text NOT NULL DEFAULT 'Research Internship',
  application_url text NOT NULL CHECK (application_url ~* '^https?://'),
  application_start date,
  application_deadline date NOT NULL,
  location text NOT NULL DEFAULT '',
  duration text NOT NULL DEFAULT '',
  stipend text NOT NULL DEFAULT '',
  featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  attachment_path text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (application_start IS NULL OR application_deadline >= application_start)
);

CREATE INDEX IF NOT EXISTS idx_internships_status_deadline ON public.internships(status, application_deadline);
CREATE INDEX IF NOT EXISTS idx_internships_search ON public.internships
  USING gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(institution, '') || ' ' || coalesce(description, '')));

CREATE TRIGGER trg_internships_updated_at
  BEFORE UPDATE ON public.internships
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 7. NPTEL Courses, Enrollments & Reminders
CREATE TABLE IF NOT EXISTS public.nptel_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_code text NOT NULL UNIQUE CHECK (char_length(trim(course_code)) >= 2),
  course_name text NOT NULL CHECK (char_length(trim(course_name)) >= 2),
  institution text NOT NULL CHECK (char_length(trim(institution)) >= 2),
  instructor text NOT NULL CHECK (char_length(trim(instructor)) >= 2),
  description text NOT NULL DEFAULT '',
  enrollment_start date,
  enrollment_deadline date,
  course_start date,
  course_end date,
  exam_date date,
  exam_fee_deadline date,
  exam_fee numeric(10, 2) CHECK (exam_fee IS NULL OR exam_fee >= 0),
  allow_self_enroll boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('upcoming', 'active', 'completed', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (course_start IS NULL OR course_end IS NULL OR course_end >= course_start)
);

CREATE INDEX IF NOT EXISTS idx_nptel_courses_status ON public.nptel_courses(status);

CREATE TRIGGER trg_nptel_courses_updated_at
  BEFORE UPDATE ON public.nptel_courses
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE IF NOT EXISTS public.nptel_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.nptel_courses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  enrollment_status text NOT NULL DEFAULT 'enrolled' CHECK (enrollment_status IN ('enrolled', 'dropped', 'completed')),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_nptel_enrollments_course ON public.nptel_enrollments(course_id, enrollment_status);
CREATE INDEX IF NOT EXISTS idx_nptel_enrollments_student ON public.nptel_enrollments(student_id);

CREATE TABLE IF NOT EXISTS public.nptel_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.nptel_courses(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  description text NOT NULL DEFAULT '',
  reminder_type text NOT NULL CHECK (reminder_type IN ('assignment', 'exam_fee', 'registration', 'general')),
  deadline timestamptz NOT NULL,
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nptel_reminders_course_deadline ON public.nptel_reminders(course_id, deadline);

CREATE TRIGGER trg_nptel_reminders_updated_at
  BEFORE UPDATE ON public.nptel_reminders
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 8. Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Academic',
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
  attachment_path text,
  published_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_announcements_published ON public.announcements(is_published, published_at DESC);

CREATE TRIGGER trg_announcements_updated_at
  BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 9. Calendar Events
CREATE TABLE IF NOT EXISTS public.calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  description text NOT NULL DEFAULT '',
  event_type text NOT NULL DEFAULT 'Department',
  start_datetime timestamptz NOT NULL,
  end_datetime timestamptz NOT NULL,
  all_day boolean NOT NULL DEFAULT false,
  source text NOT NULL DEFAULT 'chemistry_department' CHECK (source IN ('college', 'chemistry_department')),
  location text NOT NULL DEFAULT '',
  attachment_path text,
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_datetime >= start_datetime)
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_range ON public.calendar_events(start_datetime, end_datetime);
CREATE INDEX IF NOT EXISTS idx_calendar_events_source ON public.calendar_events(source);

CREATE TRIGGER trg_calendar_events_updated_at
  BEFORE UPDATE ON public.calendar_events
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 10. Notifications & Persistent Individual Read States
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL CHECK (category IN ('Academic', 'Study Materials', 'NPTEL', 'Internship', 'Events')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
  target_path text NOT NULL DEFAULT '/',
  source_type text NOT NULL,
  source_id uuid NOT NULL,
  target_course_id uuid REFERENCES public.nptel_courses(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (notification_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_notification_reads_user ON public.notification_reads(user_id, notification_id);

-- 11. Admin Audit Logs
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON public.admin_audit_logs(created_at DESC);

-- 12. Notification Generation Triggers
CREATE OR REPLACE FUNCTION public.notify_on_announcement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_published = true AND (TG_OP = 'INSERT' OR OLD.is_published = false) THEN
    INSERT INTO public.notifications (title, description, category, priority, target_path, source_type, source_id)
    VALUES (NEW.title, left(NEW.description, 180), 'Academic', NEW.priority, '/announcements', 'announcement', NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_announcement_notify
  AFTER INSERT OR UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_announcement();

CREATE OR REPLACE FUNCTION public.notify_on_nptel_reminder()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_published = true AND (TG_OP = 'INSERT' OR OLD.is_published = false) THEN
    INSERT INTO public.notifications (
      title, description, category, priority, target_path, source_type, source_id, target_course_id
    ) VALUES (
      NEW.title,
      left(NEW.description, 180),
      'NPTEL',
      CASE WHEN NEW.reminder_type IN ('exam_fee', 'assignment') THEN 'important' ELSE 'normal' END,
      '/nptel/' || NEW.course_id::text,
      'nptel_reminder',
      NEW.id,
      NEW.course_id
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_nptel_reminder_notify
  AFTER INSERT OR UPDATE ON public.nptel_reminders
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_nptel_reminder();

CREATE OR REPLACE FUNCTION public.notify_on_academic_file()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (title, description, category, priority, target_path, source_type, source_id)
  VALUES (
    NEW.title || ' uploaded',
    NEW.subject || ' · ' || NEW.academic_year || ' (' || NEW.semester || ')',
    'Study Materials',
    'normal',
    '/repository/' || NEW.id::text,
    'academic_file',
    NEW.id
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_academic_file_notify
  AFTER INSERT ON public.academic_files
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_academic_file();

CREATE OR REPLACE FUNCTION public.notify_on_internship()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR OLD.status <> 'published') THEN
    INSERT INTO public.notifications (title, description, category, priority, target_path, source_type, source_id)
    VALUES (
      NEW.institution || ' — ' || NEW.title,
      'Application deadline: ' || to_char(NEW.application_deadline, 'DD Mon YYYY'),
      'Internship',
      CASE WHEN NEW.featured THEN 'important' ELSE 'normal' END,
      '/internships/' || NEW.id::text,
      'internship',
      NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_internship_notify
  AFTER INSERT OR UPDATE ON public.internships
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_internship();
