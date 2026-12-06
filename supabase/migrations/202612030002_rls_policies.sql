-- Chemistry Academic Portal — Row Level Security Policies
-- Enforces strict least-privilege separation between unauthenticated visitors,
-- active students, inactive accounts, and active department administrators.

-- Security helper functions
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_enrolled_in_course(p_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.nptel_enrollments
    WHERE course_id = p_course_id
      AND student_id = auth.uid()
      AND enrollment_status = 'enrolled'
  );
$$;

-- Enable RLS across all tables
ALTER TABLE public.portal_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nptel_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nptel_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nptel_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- portal_settings
CREATE POLICY "Active users read portal settings"
  ON public.portal_settings FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY "Admins update portal settings"
  ON public.portal_settings FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- profiles
CREATE POLICY "Users read own profile or admins read all"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_active_admin());

CREATE POLICY "Users update own preferences or admins update any"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((id = auth.uid() AND is_active = true) OR public.is_active_admin())
  WITH CHECK ((id = auth.uid() AND is_active = true) OR public.is_active_admin());

-- student_invitations (admin-only)
CREATE POLICY "Admins manage invitations"
  ON public.student_invitations FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- academic_files (active users read; admins write)
CREATE POLICY "Active users read academic files"
  ON public.academic_files FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY "Admins insert academic files"
  ON public.academic_files FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin());

CREATE POLICY "Admins update academic files"
  ON public.academic_files FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

CREATE POLICY "Admins delete academic files"
  ON public.academic_files FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

-- internships (active users read published; admins read & manage all)
CREATE POLICY "Active users read published internships"
  ON public.internships FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (public.is_active_user() AND status = 'published')
  );

CREATE POLICY "Admins insert internships"
  ON public.internships FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin());

CREATE POLICY "Admins update internships"
  ON public.internships FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

CREATE POLICY "Admins delete internships"
  ON public.internships FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

-- nptel_courses
CREATE POLICY "Active users read non-archived nptel courses"
  ON public.nptel_courses FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (public.is_active_user() AND status <> 'archived')
  );

CREATE POLICY "Admins manage nptel courses"
  ON public.nptel_courses FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- nptel_enrollments (students read own or classmates in same course group; self-enroll ONLY if enabled)
CREATE POLICY "Users read course group enrollments"
  ON public.nptel_enrollments FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_user()
      AND (student_id = auth.uid() OR public.is_enrolled_in_course(course_id))
    )
  );

CREATE POLICY "Admins or enabled self-enroll insert enrollment"
  ON public.nptel_enrollments FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_admin()
    OR (
      public.is_active_user()
      AND student_id = auth.uid()
      AND enrollment_status = 'enrolled'
      AND (
        EXISTS (SELECT 1 FROM public.portal_settings WHERE id = 1 AND allow_student_nptel_self_enroll = true)
        OR EXISTS (SELECT 1 FROM public.nptel_courses WHERE id = course_id AND allow_self_enroll = true AND status IN ('upcoming', 'active'))
      )
    )
  );

CREATE POLICY "Admins update or delete enrollments"
  ON public.nptel_enrollments FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

CREATE POLICY "Admins delete enrollments"
  ON public.nptel_enrollments FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

-- nptel_reminders
CREATE POLICY "Active users read published nptel reminders"
  ON public.nptel_reminders FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (public.is_active_user() AND is_published = true)
  );

CREATE POLICY "Admins manage nptel reminders"
  ON public.nptel_reminders FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- announcements
CREATE POLICY "Active users read published announcements"
  ON public.announcements FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_user()
      AND is_published = true
      AND published_at <= now()
      AND (expires_at IS NULL OR expires_at > now())
    )
  );

CREATE POLICY "Admins manage announcements"
  ON public.announcements FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- calendar_events
CREATE POLICY "Active users read published calendar events"
  ON public.calendar_events FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (public.is_active_user() AND is_published = true)
  );

CREATE POLICY "Admins manage calendar events"
  ON public.calendar_events FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- notifications (general or course-specific)
CREATE POLICY "Active users read relevant notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_user()
      AND (target_course_id IS NULL OR public.is_enrolled_in_course(target_course_id))
    )
  );

CREATE POLICY "Admins insert or delete notifications"
  ON public.notifications FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- notification_reads (strictly scoped to owner)
CREATE POLICY "Users manage own notification reads"
  ON public.notification_reads FOR ALL
  TO authenticated
  USING (user_id = auth.uid() AND public.is_active_user())
  WITH CHECK (user_id = auth.uid() AND public.is_active_user());

-- admin_audit_logs (admin-only)
CREATE POLICY "Admins read and insert audit logs"
  ON public.admin_audit_logs FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

CREATE POLICY "Admins write audit logs"
  ON public.admin_audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin());
