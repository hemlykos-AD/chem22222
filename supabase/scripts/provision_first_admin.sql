-- Chemistry Academic Portal — First Administrator Provisioning Script
-- Run this ONLY in the Supabase SQL Editor (postgres / service-role context).
--
-- Two-step safe bootstrap (works even when allowed_email_domains is empty '{}'):
--   STEP 1: Run this script once BEFORE creating the user in Supabase Auth -> Users
--           (it pre-authorizes the admin email in student_invitations), OR
--   STEP 2: Create the user in Supabase Auth -> Users (or with bootstrap_admin in app_metadata)
--           and re-run this script to promote the profile to role = 'admin'.

DO $$
DECLARE
  v_admin_email text := 'hod.chemistry@your-institution.edu';
  v_admin_name  text := 'Department Administrator';
  v_user_id     uuid;
BEGIN
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE lower(email) = lower(v_admin_email)
  LIMIT 1;

  IF v_user_id IS NULL THEN
    INSERT INTO public.student_invitations (
      email, full_name, student_id, academic_program, academic_year, status, expires_at
    ) VALUES (
      lower(v_admin_email), v_admin_name, NULL, 'PG', 'PG 2nd Year', 'pending', now() + interval '1 day'
    )
    ON CONFLICT DO NOTHING;

    RAISE NOTICE 'Pre-authorized %. Now create the user in Supabase Auth -> Users (Auto-confirm enabled) and run this script once more to promote to admin.', v_admin_email;
    RETURN;
  END IF;

  INSERT INTO public.profiles (
    id, full_name, email, student_id, academic_program, academic_year, role, is_active
  ) VALUES (
    v_user_id,
    v_admin_name,
    lower(v_admin_email),
    NULL,
    'PG',
    'PG 2nd Year',
    'admin',
    true
  )
  ON CONFLICT (id) DO UPDATE SET
    role = 'admin',
    is_active = true,
    full_name = EXCLUDED.full_name;

  UPDATE public.student_invitations
  SET status = 'accepted', accepted_at = now()
  WHERE lower(email) = lower(v_admin_email) AND status = 'pending';
END;
$$;
