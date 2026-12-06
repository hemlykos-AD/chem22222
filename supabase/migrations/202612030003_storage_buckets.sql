-- Chemistry Academic Portal — Private Storage Buckets & Storage RLS Policies
-- All 4 buckets are PRIVATE (public = false). Signed URLs are required for preview/download.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('academic-resources', 'academic-resources', false, 26214400, ARRAY['application/pdf']),
  ('internship-attachments', 'internship-attachments', false, 10485760, ARRAY['application/pdf', 'image/png', 'image/jpeg']),
  ('announcement-attachments', 'announcement-attachments', false, 10485760, ARRAY['application/pdf', 'image/png', 'image/jpeg']),
  ('calendar-attachments', 'calendar-attachments', false, 10485760, ARRAY['application/pdf', 'text/calendar'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Active authenticated portal users can read/download authorized objects
CREATE POLICY "Active users read portal storage objects"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id IN ('academic-resources', 'internship-attachments', 'announcement-attachments', 'calendar-attachments')
    AND public.is_active_user()
  );

-- Only active admins can upload objects into portal buckets
CREATE POLICY "Admins upload portal storage objects"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('academic-resources', 'internship-attachments', 'announcement-attachments', 'calendar-attachments')
    AND public.is_active_admin()
  );

-- Only active admins can update/replace objects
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
  );

-- Only active admins can delete objects
CREATE POLICY "Admins delete portal storage objects"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('academic-resources', 'internship-attachments', 'announcement-attachments', 'calendar-attachments')
    AND public.is_active_admin()
  );
