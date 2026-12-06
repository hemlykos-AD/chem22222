-- Chemistry Academic Portal — Course Group Roster RPC
-- Allows enrolled students (and active admins) to see classmate names, program, and year
-- within shared NPTEL course groups without opening profiles.email or profiles SELECT RLS globally.

CREATE OR REPLACE FUNCTION public.get_my_course_group_enrollments()
RETURNS TABLE (
  id uuid,
  course_id uuid,
  student_id uuid,
  enrollment_status text,
  enrolled_at timestamptz,
  student_full_name text,
  student_academic_program text,
  student_academic_year text,
  student_code text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    e.id,
    e.course_id,
    e.student_id,
    e.enrollment_status,
    e.enrolled_at,
    p.full_name AS student_full_name,
    p.academic_program AS student_academic_program,
    p.academic_year AS student_academic_year,
    p.student_id AS student_code
  FROM public.nptel_enrollments e
  JOIN public.profiles p ON p.id = e.student_id
  WHERE public.is_active_admin()
     OR (
       public.is_active_user()
       AND (e.student_id = auth.uid() OR public.is_enrolled_in_course(e.course_id))
     );
$$;

REVOKE ALL ON FUNCTION public.get_my_course_group_enrollments() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_course_group_enrollments() TO authenticated;
