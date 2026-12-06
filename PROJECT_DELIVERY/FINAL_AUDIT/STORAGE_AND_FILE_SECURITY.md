# Storage, File Upload & PDF Security Audit

**Components Audited**:
- `supabase/migrations/202612030001_initial_chemistry_portal.sql` (`storage.buckets`, `storage.objects`)
- `supabase/migrations/202612040002_zero_trust_security_hardening.sql` (`storage.objects` policy hardening)
- `src/lib/validation.ts` (`validatePdfFile`, `validateAttachmentFile`, `sanitizeStorageSegment`)
- `src/lib/api/portalApi.ts` (`readFileHeaderBytes`, `uploadAcademicFile`, `updateAcademicFile`, `deleteAcademicFile`, `saveInternship`, `deleteInternship`, `saveAnnouncement`, `deleteAnnouncement`, `saveCalendarEvent`, `deleteCalendarEvent`, `getAcademicFileBytes`, `downloadBucketAttachment`)
- `src/pages/PdfViewerPage.tsx` (`pdfjs-dist` viewer)

---

## 1. Storage Bucket Configuration Matrix

| Bucket ID | `public` | Size Limit | Allowed MIME Types | Write Access | Student Read Access (Post-`202612040002`) |
| :--- | :---: | :---: | :--- | :--- | :--- |
| `academic-resources` | `false` | `26,214,400` (`25 MiB`) | `application/pdf` | Active Admin only (`..` blocked) | Signed URL (`300s`) only when `EXISTS` in `public.academic_files` |
| `internship-attachments` | `false` | `10,485,760` (`10 MiB`) | `application/pdf`, `image/png`, `image/jpeg` | Active Admin only (`..` blocked) | Signed URL (`180s`) only when `EXISTS` in `public.internships` with `status = 'published'` |
| `announcement-attachments` | `false` | `10,485,760` (`10 MiB`) | `application/pdf`, `image/png`, `image/jpeg` | Active Admin only (`..` blocked) | Signed URL (`180s`) only when `EXISTS` in `public.announcements` with `is_published = true`, `published_at <= now()`, non-expired |
| `calendar-attachments` | `false` | `10,485,760` (`10 MiB`) | `application/pdf`, `text/calendar` | Active Admin only (`..` blocked) | Signed URL (`180s`) only when `EXISTS` in `public.calendar_events` with `is_published = true` |

---

## 2. Multi-Layer File Upload & Download Controls

1. **Fail-Fast Admin Verification Before File Read**: `uploadAcademicFile`, `updateAcademicFile`, `saveInternship`, `saveAnnouncement`, and `saveCalendarEvent` verify active administrator status before reading file bytes or touching storage.
2. **Extension + MIME + Size + Magic-Byte Inspection (`VULN-10`)**:
   - `.pdf`: requires `application/pdf`, `<= 25 MiB` (repository) or `<= 10 MiB` (attachments), and `%PDF` (`0x25 0x50 0x44 0x46`) magic header.
   - `.png`: requires `image/png`, `<= 10 MiB`, and 8-byte PNG signature (`89 50 4E 47 0D 0A 1A 0A`).
   - `.jpg` / `.jpeg`: requires `image/jpeg`, `<= 10 MiB`, and JPEG SOI header (`FF D8 FF`).
   - `.ics`: requires `text/calendar` or `text/plain`, `<= 10 MiB`, and `BEGIN:VCALENDAR` header.
3. **Path Traversal Sanitization (`VULN-06`, `VULN-10`)**:
   - `sanitizeStorageSegment()` strips `/`, `\`, and non-ASCII characters, collapses consecutive dots (`..`), trims leading/trailing dots/hyphens, and caps segment length at `96` characters.
   - `getAcademicFileBytes()` and `downloadBucketAttachment()` reject any `storage_path` containing `..`, `\`, or leading `/`.
   - `academic_files_storage_path_safe_chk` and `storage.objects` `INSERT`/`UPDATE` `WITH CHECK` reject `..` and leading `/` at the database engine layer.
4. **Orphaned Object Prevention & Cleanup (`VULN-10`)**:
   - Failed DB `INSERT`/`UPDATE` rolls back newly uploaded storage objects immediately.
   - Replacing or deleting academic PDFs, internships, announcements, or calendar events deletes superseded/removed objects from storage (`supabase.storage.from(...).remove(...)` and `db.fileBlobs`).
5. **Hardened Embedded PDF Rendering (`VULN-15`)**:
   - `PdfViewerPage.tsx` renders PDFs onto `<canvas>` using `pdfjs-dist` with `isEvalSupported: false` (no iframe/plugin execution, no `eval` font compilation) and cancels in-flight `RenderTask` instances on zoom/page/unmount transitions.

---

## 3. Findings Remediated in This Domain

- **VULN-06 (High — Fixed)**: Bound `storage.objects` `SELECT` RLS to published parent records and added `..` checks on `INSERT`/`UPDATE`.
- **VULN-10 (High — Fixed)**: Added MIME + magic-byte validation to `validateAttachmentFile`, hardened `sanitizeStorageSegment`, added published-record ownership check in `downloadBucketAttachment`, and eliminated orphaned attachments on update/delete.
- **VULN-15 (Medium — Fixed)**: Disabled `isEvalSupported` and added `RenderTask.cancel()` lifecycle cleanup in `PdfViewerPage.tsx`.
