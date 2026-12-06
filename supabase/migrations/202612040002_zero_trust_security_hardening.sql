-- Chemistry Academic Portal — Zero-Trust Security & Integrity Hardening Migration
-- Remediates audit findings across auth triggers, SECURITY DEFINER privileges,
-- program/year integrity checks, audit log immutability, dead notification cleanup,
-- and published-record-bound Storage RLS policies.

-- 1. Pin search_path on handle_updated_at()
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. Program / Academic Year consistency & non-empty student_id constraints
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_program_year_match,
  ADD CONSTRAINT chk_profiles_program_year_match CHECK (
    (academic_program = 'UG' AND academic_year IN ('UG 1st Year', 'UG 2nd Year', 'UG 3rd Year'))
    OR (academic_program = 'PG' AND academic_year IN ('PG 1st Year', 'PG 2nd Year'))
  ),
  DROP CONSTRAINT IF EXISTS chk_profiles_nonempty_student_id,
  ADD CONSTRAINT chk_profiles_nonempty_student_id CHECK (
    student_id IS NULL OR char_length(trim(student_id)) > 0
  );

ALTER TABLE public.student_invitations
  DROP CONSTRAINT IF EXISTS chk_invitations_program_year_match,
  ADD CONSTRAINT chk_invitations_program_year_match CHECK (
    (academic_program = 'UG' AND academic_year IN ('UG 1st Year', 'UG 2nd Year', 'UG 3rd Year'))
    OR (academic_program = 'PG' AND academic_year IN ('PG 1st Year', 'PG 2nd Year'))
  ),
  DROP CONSTRAINT IF EXISTS chk_invitations_nonempty_student_id,
  ADD CONSTRAINT chk_invitations_nonempty_student_id CHECK (
    student_id IS NULL OR char_length(trim(student_id)) > 0
  );

ALTER TABLE public.academic_files
  DROP CONSTRAINT IF EXISTS chk_academic_files_program_year_match,
  ADD CONSTRAINT chk_academic_files_program_year_match CHECK (
    (program = 'UG' AND academic_year IN ('UG 1st Year', 'UG 2nd Year', 'UG 3rd Year'))
    OR (program = 'PG' AND academic_year IN ('PG 1st Year', 'PG 2nd Year'))
  ),
  DROP CONSTRAINT IF EXISTS chk_academic_files_safe_path,
  ADD CONSTRAINT chk_academic_files_safe_path CHECK (
    position('..' in storage_path) = 0 AND left(storage_path, 1) <> '/'
  );

-- Prevent duplicate pending invitations for the same email
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_pending_invite_email
  ON public.student_invitations (lower(email))
  WHERE status = 'pending';

-- 3. Hardened handle_new_auth_user()
-- Fixes:
--   a) Supports server-only raw_app_meta_data.bootstrap_admin for first-admin bootstrap without opening public signup
--   b) Verifies invite_token when user signs up directly (NEW.invited_at IS NULL)
--   c) Converts empty/whitespace student_id to NULL so UNIQUE (student_id) never collides on empty strings
--   d) Enforces UG/PG consistency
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
  v_is_bootstrap boolean := COALESCE((NEW.raw_app_meta_data->>'bootstrap_admin')::boolean, false);
  v_supplied_token text := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'invite_token', '')), '');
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

  IF v_invite.id IS NOT NULL THEN
    -- Require either server-initiated inviteUserByEmail (invited_at set) or matching secret invite_token
    IF NEW.invited_at IS NULL AND (v_supplied_token IS NULL OR v_invite.invite_token <> v_supplied_token) THEN
      RAISE EXCEPTION 'Valid department invitation token is required to claim this invitation.';
    END IF;
  ELSIF NOT v_is_bootstrap THEN
    SELECT allowed_email_domains INTO v_domains FROM public.portal_settings WHERE id = 1;
    v_email_domain := split_part(lower(NEW.email), '@', 2);

    IF v_domains IS NULL OR array_length(v_domains, 1) IS NULL OR NOT (v_email_domain = ANY(v_domains)) THEN
      RAISE EXCEPTION 'Registration requires an active Chemistry Department invitation or an approved institutional email domain.';
    END IF;
  END IF;

  v_year := COALESCE(v_invite.academic_year, NEW.raw_user_meta_data->>'academic_year', 'UG 1st Year');
  IF v_year NOT IN ('UG 1st Year', 'UG 2nd Year', 'UG 3rd Year', 'PG 1st Year', 'PG 2nd Year') THEN
    v_year := 'UG 1st Year';
  END IF;

  v_program := CASE WHEN v_year LIKE 'PG %' THEN 'PG' ELSE 'UG' END;

  v_full_name := COALESCE(
    NULLIF(trim(v_invite.full_name), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(NEW.email, '@', 1)
  );
  IF char_length(v_full_name) < 2 THEN
    v_full_name := 'Chemistry Scholar';
  END IF;

  v_student_id := NULLIF(
    trim(COALESCE(v_invite.student_id, NEW.raw_user_meta_data->>'student_id', '')),
    ''
  );

  INSERT INTO public.profiles (
    id, full_name, email, student_id, academic_program, academic_year, role, is_active
  ) VALUES (
    NEW.id,
    v_full_name,
    lower(NEW.email),
    v_student_id,
    v_program,
    v_year,
    CASE WHEN v_is_bootstrap THEN 'admin' ELSE 'student' END,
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

-- 4. Lock down SECURITY DEFINER helper execution privileges
REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_enrolled_in_course(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_enrolled_in_course(uuid) TO authenticated;

-- 5. Scope student nptel_reminders SELECT to non-archived courses only
DROP POLICY IF EXISTS "Active users read published nptel reminders" ON public.nptel_reminders;
CREATE POLICY "Active users read published nptel reminders"
  ON public.nptel_reminders FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_user()
      AND is_published = true
      AND EXISTS (
        SELECT 1 FROM public.nptel_courses c
        WHERE c.id = nptel_reminders.course_id AND c.status <> 'archived'
      )
    )
  );

-- 6. Audit log actor binding & append-only immutability
DROP POLICY IF EXISTS "Admins write audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins write own audit logs"
  ON public.admin_audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin() AND actor_id = auth.uid());

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_logs is append-only and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.admin_audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.admin_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- 7. Clean up dead notifications when source records are deleted
CREATE OR REPLACE FUNCTION public.cleanup_source_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.notifications WHERE source_id = OLD.id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_cleanup_file_notifications ON public.academic_files;
CREATE TRIGGER trg_cleanup_file_notifications
  AFTER DELETE ON public.academic_files
  FOR EACH ROW EXECUTE FUNCTION public.cleanup_source_notifications();

DROP TRIGGER IF EXISTS trg_cleanup_internship_notifications ON public.internships;
CREATE TRIGGER trg_cleanup_internship_notifications
  AFTER DELETE ON public.internships
  FOR EACH ROW EXECUTE FUNCTION public.cleanup_source_notifications();

DROP TRIGGER IF EXISTS trg_cleanup_announcement_notifications ON public.announcements;
CREATE TRIGGER trg_cleanup_announcement_notifications
  AFTER DELETE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.cleanup_source_notifications();

DROP TRIGGER IF EXISTS trg_cleanup_reminder_notifications ON public.nptel_reminders;
CREATE TRIGGER trg_cleanup_reminder_notifications
  AFTER DELETE ON public.nptel_reminders
  FOR EACH ROW EXECUTE FUNCTION public.cleanup_source_notifications();

-- 8. Harden Storage RLS: bind student object reads to published/authorized parent records & block '..' paths
DROP POLICY IF EXISTS "Active users read portal storage objects" ON storage.objects;
CREATE POLICY "Authorized users read published portal storage objects"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    position('..' in name) = 0
    AND (
      (
        bucket_id IN ('academic-resources', 'internship-attachments', 'announcement-attachments', 'calendar-attachments')
        AND public.is_active_admin()
      )
      OR (
        public.is_active_user()
        AND (
          (
            bucket_id = 'academic-resources'
            AND EXISTS (SELECT 1 FROM public.academic_files f WHERE f.storage_path = storage.objects.name)
          )
          OR (
            bucket_id = 'internship-attachments'
            AND EXISTS (
              SELECT 1 FROM public.internships i
              WHERE i.attachment_path = storage.objects.name AND i.status = 'published'
            )
          )
          OR (
            bucket_id = 'announcement-attachments'
            AND EXISTS (
              SELECT 1 FROM public.announcements a
              WHERE a.attachment_path = storage.objects.name
                AND a.is_published = true
                AND a.published_at <= now()
                AND (a.expires_at IS NULL OR a.expires_at > now())
            )
          )
          OR (
            bucket_id = 'calendar-attachments'
            AND EXISTS (
              SELECT 1 FROM public.calendar_events e
              WHERE e.attachment_path = storage.objects.name AND e.is_published = true
            )
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS "Admins upload portal storage objects" ON storage.objects;
CREATE POLICY "Admins upload portal storage objects"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('academic-resources', 'internship-attachments', 'announcement-attachments', 'calendar-attachments')
    AND public.is_active_admin()
    AND position('..' in name) = 0
    AND left(name, 1) <> '/'
    AND char_length(name) <= 255
  );

DROP POLICY IF EXISTS "Admins update portal storage objects" ON storage.objects;
CREATE POLICY "Admins update portal storage objects"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('academic-resources', 'internship-attachments', 'announcement-attachments', 'calendar-attachments')
    AND public.is_active_admin()
  )
  WITH CHECK (
    bucket_id IN ('academic-resources', 'internship-attachments', 'announcement-attachments', 'calendar-attachments')
    AND public.is_active_admin()
    AND position('..' in name) = 0
    AND left(name, 1) <> '/'
    AND char_length(name) <= 255
  );
