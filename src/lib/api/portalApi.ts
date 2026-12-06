import { isLocalPreviewAllowed, isSupabaseConfigured, supabase } from "../supabase";
import { buildPdfBytes } from "../samplePdf";
import type {
  AcademicFile,
  AcademicProgram,
  AcademicYear,
  AdminAuditLog,
  Announcement,
  CalendarEvent,
  DownloadHistoryEntry,
  FileCategory,
  Internship,
  NotificationPreferences,
  NptelCourse,
  NptelEnrollment,
  NptelReminder,
  PortalNotification,
  PortalSettings,
  Profile,
  SearchResultItem,
  StudentInvitation,
} from "../types";
import {
  PermissionDeniedError,
  ValidationError,
  canPerformAdminAction,
  canSelfEnrollCourse,
  deriveInternshipPhase,
  filterSearchResults,
  formatDisplayDate,
  isProgramMatchingYear,
  sanitizeStorageSegment,
  validateAttachmentFile,
  validateExternalUrl,
  validatePdfFile,
} from "../validation";
import {
  appendLocalDownloadHistory,
  assertPreviewActiveUser,
  assertPreviewAdmin,
  dataUrlToUint8Array,
  fileToDataUrl,
  getCurrentPreviewProfile,
  getLocalDownloadHistory,
  getPreviewPdfBytes,
  loadPreviewDb,
  recordPreviewAudit,
  savePreviewDb,
} from "./localPreviewStore";

export interface AdminOverviewStats {
  totalStudents: number;
  activeStudents: number;
  totalFiles: number;
  activeInternships: number;
  activeNptelCourses: number;
  upcomingDeadlines: number;
  recentAnnouncements: Announcement[];
  auditLogs: AdminAuditLog[];
}

function sanitizeFilename(name: string): string {
  return sanitizeStorageSegment(name);
}

function assertPreviewModeAllowed(): void {
  if (!isLocalPreviewAllowed) {
    throw new PermissionDeniedError("Supabase backend is not configured.");
  }
}

async function readFileHeaderBytes(file: File, byteCount = 32): Promise<Uint8Array> {
  const slice = file.slice(0, byteCount);
  if (typeof slice.arrayBuffer === "function") {
    const buffer = await slice.arrayBuffer();
    return new Uint8Array(buffer);
  }
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error("Unable to read file header."));
    reader.readAsArrayBuffer(slice);
  });
  return new Uint8Array(buffer);
}

async function getSupabaseActorProfile(): Promise<Profile> {
  if (!supabase) throw new PermissionDeniedError("Supabase client is not configured.");
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  if (authErr || !authData.user) {
    throw new PermissionDeniedError("Authentication session required.");
  }
  const { data: profile, error: profErr } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", authData.user.id)
    .single();

  if (profErr || !profile) {
    throw new PermissionDeniedError("Your user profile could not be verified.");
  }
  if (!profile.is_active) {
    throw new PermissionDeniedError("Your account is currently deactivated.");
  }
  return profile as Profile;
}

async function assertSupabaseAdmin(): Promise<Profile> {
  const profile = await getSupabaseActorProfile();
  if (!canPerformAdminAction(profile)) {
    throw new PermissionDeniedError();
  }
  return profile;
}

async function writeSupabaseAudit(
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
): Promise<void> {
  if (!supabase) return;
  await supabase.from("admin_audit_logs").insert({
    actor_id: actorId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    summary,
  });
}

export const portalApi = {
  // ---------------- SETTINGS & PROFILES ----------------
  async getPortalSettings(): Promise<PortalSettings> {
    if (isSupabaseConfigured && supabase) {
      await getSupabaseActorProfile();
      const { data, error } = await supabase
        .from("portal_settings")
        .select("*")
        .eq("id", 1)
        .single();
      if (error) throw new Error(error.message);
      return data as PortalSettings;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    assertPreviewActiveUser(getCurrentPreviewProfile(db));
    return db.settings;
  },

  async updatePortalSettings(
    patch: Partial<
      Pick<
        PortalSettings,
        | "department_name"
        | "college_name"
        | "allowed_email_domains"
        | "allow_student_nptel_self_enroll"
      >
    >,
  ): Promise<PortalSettings> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { data, error } = await supabase
        .from("portal_settings")
        .update(patch)
        .eq("id", 1)
        .select()
        .single();
      if (error) throw new Error(error.message);
      await writeSupabaseAudit(
        admin.id,
        "update_settings",
        "portal_settings",
        "1",
        "Updated department portal settings",
      );
      return data as PortalSettings;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    db.settings = { ...db.settings, ...patch, updated_at: new Date().toISOString() };
    recordPreviewAudit(
      db,
      admin,
      "update_settings",
      "portal_settings",
      "1",
      "Updated department portal settings",
    );
    savePreviewDb(db);
    return db.settings;
  },

  async updateMyPreferences(prefs: NotificationPreferences): Promise<Profile> {
    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      const { data, error } = await supabase
        .from("profiles")
        .update({ notification_preferences: prefs })
        .eq("id", actor.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as Profile;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const idx = db.profiles.findIndex((p) => p.id === actor.id);
    db.profiles[idx] = {
      ...db.profiles[idx],
      notification_preferences: prefs,
      updated_at: new Date().toISOString(),
    };
    savePreviewDb(db);
    return db.profiles[idx];
  },

  async listProfiles(): Promise<Profile[]> {
    if (isSupabaseConfigured && supabase) {
      await assertSupabaseAdmin();
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data || []) as Profile[];
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    assertPreviewAdmin(getCurrentPreviewProfile(db));
    return [...db.profiles].sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async listInvitations(): Promise<StudentInvitation[]> {
    if (isSupabaseConfigured && supabase) {
      await assertSupabaseAdmin();
      const { data, error } = await supabase
        .from("student_invitations")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data || []) as StudentInvitation[];
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    assertPreviewAdmin(getCurrentPreviewProfile(db));
    return [...db.invitations].sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async inviteStudent(payload: {
    full_name: string;
    email: string;
    student_id?: string;
    academic_program: AcademicProgram;
    academic_year: AcademicYear;
  }): Promise<StudentInvitation> {
    const email = payload.email.trim().toLowerCase();
    if (!email.includes("@")) throw new ValidationError("Please provide a valid email address.");
    if (payload.full_name.trim().length < 2) throw new ValidationError("Student name is required.");
    if (!isProgramMatchingYear(payload.academic_program, payload.academic_year)) {
      throw new ValidationError("Academic programme must match the selected academic year.");
    }

    if (isSupabaseConfigured && supabase) {
      await assertSupabaseAdmin();
      const { data, error } = await supabase.functions.invoke("admin-invite-student", {
        body: {
          email,
          full_name: payload.full_name.trim(),
          student_id: payload.student_id?.trim() || undefined,
          academic_program: payload.academic_program,
          academic_year: payload.academic_year,
        },
      });
      if (error) throw new Error(error.message || "Failed to send student invitation.");
      return (data as { invitation: StudentInvitation }).invitation;
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    if (db.settings.allowed_email_domains.length > 0) {
      const domain = email.split("@")[1] || "";
      if (!db.settings.allowed_email_domains.map((d) => d.toLowerCase()).includes(domain)) {
        throw new ValidationError(
          `Email domain @${domain} is not in the approved institutional domain list.`,
        );
      }
    }
    if (db.profiles.some((p) => p.email.toLowerCase() === email)) {
      throw new ValidationError("A student account with this email already exists.");
    }
    if (db.invitations.some((i) => i.email.toLowerCase() === email && i.status === "pending")) {
      throw new ValidationError("A pending invitation already exists for this email.");
    }
    const invitation: StudentInvitation = {
      id: crypto.randomUUID(),
      email,
      full_name: payload.full_name.trim(),
      student_id: payload.student_id?.trim() || null,
      academic_program: payload.academic_program,
      academic_year: payload.academic_year,
      invite_token: `chem-${crypto.randomUUID().slice(0, 12)}`,
      status: "pending",
      expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
      invited_by: admin.id,
      accepted_at: null,
      created_at: new Date().toISOString(),
    };
    db.invitations.unshift(invitation);
    recordPreviewAudit(
      db,
      admin,
      "invite_student",
      "student_invitation",
      invitation.id,
      `Invited ${invitation.full_name} (${invitation.email})`,
    );
    savePreviewDb(db);
    return invitation;
  },

  async revokeInvitation(invitationId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { error } = await supabase
        .from("student_invitations")
        .update({ status: "revoked" })
        .eq("id", invitationId)
        .eq("status", "pending");
      if (error) throw new Error(error.message);
      await writeSupabaseAudit(
        admin.id,
        "revoke_invitation",
        "student_invitation",
        invitationId,
        "Revoked pending student invitation",
      );
      return;
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const idx = db.invitations.findIndex((i) => i.id === invitationId);
    if (idx === -1) throw new ValidationError("Invitation not found.");
    if (db.invitations[idx].status !== "pending") {
      throw new ValidationError("Only pending invitations can be revoked.");
    }
    db.invitations[idx] = { ...db.invitations[idx], status: "revoked" };
    recordPreviewAudit(
      db,
      admin,
      "revoke_invitation",
      "student_invitation",
      invitationId,
      `Revoked invitation for ${db.invitations[idx].email}`,
    );
    savePreviewDb(db);
  },

  async setStudentActiveStatus(profileId: string, isActive: boolean): Promise<Profile> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      if (admin.id === profileId && !isActive) {
        throw new ValidationError("You cannot deactivate your own administrator account.");
      }
      const { data, error } = await supabase
        .from("profiles")
        .update({ is_active: isActive })
        .eq("id", profileId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      await writeSupabaseAudit(
        admin.id,
        isActive ? "activate_account" : "deactivate_account",
        "profile",
        profileId,
        `${isActive ? "Activated" : "Deactivated"} account ${data.email}`,
      );
      return data as Profile;
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    if (admin.id === profileId && !isActive) {
      throw new ValidationError("You cannot deactivate your own administrator account.");
    }
    const idx = db.profiles.findIndex((p) => p.id === profileId);
    if (idx === -1) throw new ValidationError("Student profile not found.");
    db.profiles[idx] = {
      ...db.profiles[idx],
      is_active: isActive,
      updated_at: new Date().toISOString(),
    };
    recordPreviewAudit(
      db,
      admin,
      isActive ? "activate_account" : "deactivate_account",
      "profile",
      profileId,
      `${isActive ? "Activated" : "Deactivated"} ${db.profiles[idx].full_name}`,
    );
    savePreviewDb(db);
    return db.profiles[idx];
  },

  async updateStudentAcademicAssignment(
    profileId: string,
    patch: {
      academic_program: AcademicProgram;
      academic_year: AcademicYear;
      student_id?: string | null;
    },
  ): Promise<Profile> {
    if (!isProgramMatchingYear(patch.academic_program, patch.academic_year)) {
      throw new ValidationError("Academic programme must match the selected academic year.");
    }
    const normalizedPatch = {
      ...patch,
      student_id: patch.student_id?.trim() ? patch.student_id.trim() : null,
    };

    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { data, error } = await supabase
        .from("profiles")
        .update(normalizedPatch)
        .eq("id", profileId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      await writeSupabaseAudit(
        admin.id,
        "update_student",
        "profile",
        profileId,
        `Updated assignment for ${data.full_name}`,
      );
      return data as Profile;
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const idx = db.profiles.findIndex((p) => p.id === profileId);
    if (idx === -1) throw new ValidationError("Student profile not found.");
    db.profiles[idx] = {
      ...db.profiles[idx],
      ...normalizedPatch,
      updated_at: new Date().toISOString(),
    };
    recordPreviewAudit(
      db,
      admin,
      "update_student",
      "profile",
      profileId,
      `Updated ${db.profiles[idx].full_name} (${normalizedPatch.academic_year})`,
    );
    savePreviewDb(db);
    return db.profiles[idx];
  },

  // ---------------- ACADEMIC REPOSITORY ----------------
  async listAcademicFiles(): Promise<AcademicFile[]> {
    if (isSupabaseConfigured && supabase) {
      await getSupabaseActorProfile();
      const { data, error } = await supabase
        .from("academic_files")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data || []) as AcademicFile[];
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    assertPreviewActiveUser(getCurrentPreviewProfile(db));
    return [...db.academicFiles].sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async getAcademicFileById(id: string): Promise<AcademicFile | null> {
    if (isSupabaseConfigured && supabase) {
      await getSupabaseActorProfile();
      const { data, error } = await supabase
        .from("academic_files")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data as AcademicFile) || null;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    assertPreviewActiveUser(getCurrentPreviewProfile(db));
    return db.academicFiles.find((f) => f.id === id) || null;
  },

  async getAcademicFileBytes(file: AcademicFile): Promise<Uint8Array> {
    if (
      !file.storage_path ||
      file.storage_path.includes("..") ||
      file.storage_path.startsWith("/") ||
      file.storage_path.includes("\\")
    ) {
      throw new PermissionDeniedError("Invalid document storage path.");
    }
    if (isSupabaseConfigured && supabase) {
      await getSupabaseActorProfile();
      const { data: signed, error: signErr } = await supabase.storage
        .from("academic-resources")
        .createSignedUrl(file.storage_path, 300);
      if (signErr || !signed?.signedUrl) {
        throw new Error(signErr?.message || "Unable to generate secure download link.");
      }
      const res = await fetch(signed.signedUrl);
      if (!res.ok) throw new Error("Failed to load PDF document from secure storage.");
      return new Uint8Array(await res.arrayBuffer());
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    assertPreviewActiveUser(getCurrentPreviewProfile(db));
    return getPreviewPdfBytes(db, file);
  },

  async uploadAcademicFile(input: {
    title: string;
    description: string;
    category: FileCategory;
    program: AcademicProgram;
    academic_year: AcademicYear;
    semester: string;
    subject: string;
    file: File;
  }): Promise<AcademicFile> {
    if (isSupabaseConfigured && supabase) {
      await assertSupabaseAdmin();
    } else {
      assertPreviewModeAllowed();
      const dbCheck = loadPreviewDb();
      assertPreviewAdmin(getCurrentPreviewProfile(dbCheck));
    }
    if (!isProgramMatchingYear(input.program, input.academic_year)) {
      throw new ValidationError("Academic programme must match the selected academic year.");
    }

    const header = await readFileHeaderBytes(input.file);
    const check = validatePdfFile(input.file, header);
    if (!check.valid) throw new ValidationError(check.error || "Invalid PDF file.");

    const storagePath = `${sanitizeFilename(input.academic_year)}/${input.category}/${Date.now()}-${sanitizeFilename(input.file.name)}`;

    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { error: uploadErr } = await supabase.storage
        .from("academic-resources")
        .upload(storagePath, input.file, { contentType: "application/pdf", upsert: false });
      if (uploadErr) throw new Error(uploadErr.message);

      const { data, error: dbErr } = await supabase
        .from("academic_files")
        .insert({
          title: input.title.trim(),
          description: input.description.trim(),
          file_name: input.file.name,
          storage_path: storagePath,
          file_type: "application/pdf",
          file_size: input.file.size,
          category: input.category,
          program: input.program,
          academic_year: input.academic_year,
          semester: input.semester,
          subject: input.subject,
          uploaded_by: admin.id,
        })
        .select()
        .single();

      if (dbErr) {
        // Prevent orphaned object on failed DB insert
        await supabase.storage.from("academic-resources").remove([storagePath]);
        throw new Error(dbErr.message);
      }

      await writeSupabaseAudit(
        admin.id,
        "upload_document",
        "academic_file",
        data.id,
        `Uploaded ${data.title} (${data.academic_year})`,
      );
      return data as AcademicFile;
    }

    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const dataUrl = await fileToDataUrl(input.file);
    const newFile: AcademicFile = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      description: input.description.trim(),
      file_name: input.file.name,
      storage_path: storagePath,
      file_type: "application/pdf",
      file_size: input.file.size,
      category: input.category,
      program: input.program,
      academic_year: input.academic_year,
      semester: input.semester,
      subject: input.subject,
      uploaded_by: admin.id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    db.fileBlobs[storagePath] = dataUrl;
    db.academicFiles.unshift(newFile);
    db.notifications.unshift({
      id: crypto.randomUUID(),
      title: `${newFile.title} uploaded`,
      description: `${newFile.subject} · ${newFile.academic_year} (${newFile.semester})`,
      category: "Study Materials",
      priority: "normal",
      target_path: `/repository/${newFile.id}`,
      source_type: "academic_file",
      source_id: newFile.id,
      target_course_id: null,
      created_at: new Date().toISOString(),
    });
    recordPreviewAudit(
      db,
      admin,
      "upload_document",
      "academic_file",
      newFile.id,
      `Uploaded ${newFile.title} (${newFile.academic_year})`,
    );
    savePreviewDb(db);
    return newFile;
  },

  async updateAcademicFile(
    id: string,
    patch: Partial<
      Pick<
        AcademicFile,
        "title" | "description" | "category" | "program" | "academic_year" | "semester" | "subject"
      >
    >,
    replacementFile?: File,
  ): Promise<AcademicFile> {
    let newStoragePath: string | undefined;
    let fileMeta: { file_name: string; file_size: number; storage_path: string } | undefined;

    if (isSupabaseConfigured && supabase) {
      await assertSupabaseAdmin();
    } else {
      assertPreviewModeAllowed();
      assertPreviewAdmin(getCurrentPreviewProfile(loadPreviewDb()));
    }

    if (
      patch.program &&
      patch.academic_year &&
      !isProgramMatchingYear(patch.program, patch.academic_year)
    ) {
      throw new ValidationError("Academic programme must match the selected academic year.");
    }

    if (replacementFile) {
      const header = await readFileHeaderBytes(replacementFile);
      const check = validatePdfFile(replacementFile, header);
      if (!check.valid) throw new ValidationError(check.error || "Invalid PDF file.");
      newStoragePath = `replaced/${Date.now()}-${sanitizeFilename(replacementFile.name)}`;
      fileMeta = {
        file_name: replacementFile.name,
        file_size: replacementFile.size,
        storage_path: newStoragePath,
      };
    }

    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { data: existing, error: fetchErr } = await supabase
        .from("academic_files")
        .select("*")
        .eq("id", id)
        .single();
      if (fetchErr || !existing) throw new ValidationError("Document not found.");
      const nextProgram = patch.program || (existing.program as AcademicProgram);
      const nextYear = patch.academic_year || (existing.academic_year as AcademicYear);
      if (!isProgramMatchingYear(nextProgram, nextYear)) {
        throw new ValidationError("Academic programme must match the selected academic year.");
      }

      if (replacementFile && newStoragePath) {
        const { error: upErr } = await supabase.storage
          .from("academic-resources")
          .upload(newStoragePath, replacementFile, {
            contentType: "application/pdf",
            upsert: false,
          });
        if (upErr) throw new Error(upErr.message);
      }

      const { data, error } = await supabase
        .from("academic_files")
        .update({ ...patch, ...(fileMeta || {}) })
        .eq("id", id)
        .select()
        .single();

      if (error) {
        if (newStoragePath)
          await supabase.storage.from("academic-resources").remove([newStoragePath]);
        throw new Error(error.message);
      }

      if (newStoragePath && existing.storage_path) {
        await supabase.storage.from("academic-resources").remove([existing.storage_path]);
      }

      await writeSupabaseAudit(
        admin.id,
        "update_document",
        "academic_file",
        id,
        `Updated ${data.title}`,
      );
      return data as AcademicFile;
    }

    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const idx = db.academicFiles.findIndex((f) => f.id === id);
    if (idx === -1) throw new ValidationError("Document not found.");
    const nextProgram = patch.program || db.academicFiles[idx].program;
    const nextYear = patch.academic_year || db.academicFiles[idx].academic_year;
    if (!isProgramMatchingYear(nextProgram, nextYear)) {
      throw new ValidationError("Academic programme must match the selected academic year.");
    }
    const prevPath = db.academicFiles[idx].storage_path;
    if (replacementFile && newStoragePath) {
      db.fileBlobs[newStoragePath] = await fileToDataUrl(replacementFile);
      delete db.fileBlobs[prevPath];
    }
    db.academicFiles[idx] = {
      ...db.academicFiles[idx],
      ...patch,
      ...(fileMeta || {}),
      updated_at: new Date().toISOString(),
    };
    recordPreviewAudit(
      db,
      admin,
      "update_document",
      "academic_file",
      id,
      `Updated ${db.academicFiles[idx].title}`,
    );
    savePreviewDb(db);
    return db.academicFiles[idx];
  },

  async deleteAcademicFile(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { data: existing } = await supabase
        .from("academic_files")
        .select("title, storage_path")
        .eq("id", id)
        .single();
      const { error } = await supabase.from("academic_files").delete().eq("id", id);
      if (error) throw new Error(error.message);
      if (existing?.storage_path) {
        await supabase.storage.from("academic-resources").remove([existing.storage_path]);
      }
      await writeSupabaseAudit(
        admin.id,
        "delete_document",
        "academic_file",
        id,
        `Deleted ${existing?.title || id}`,
      );
      return;
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const existing = db.academicFiles.find((f) => f.id === id);
    if (!existing) throw new ValidationError("Document not found.");
    delete db.fileBlobs[existing.storage_path];
    db.academicFiles = db.academicFiles.filter((f) => f.id !== id);
    db.notifications = db.notifications.filter((n) => n.source_id !== id);
    recordPreviewAudit(
      db,
      admin,
      "delete_document",
      "academic_file",
      id,
      `Deleted ${existing.title}`,
    );
    savePreviewDb(db);
  },

  getDownloadHistory(userId: string): DownloadHistoryEntry[] {
    return getLocalDownloadHistory(userId);
  },

  recordDownload(userId: string, file: AcademicFile): void {
    appendLocalDownloadHistory(userId, file);
  },

  // ---------------- INTERNSHIPS ----------------
  async listInternships(includeUnpublished = false): Promise<Internship[]> {
    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      let q = supabase
        .from("internships")
        .select("*")
        .order("application_deadline", { ascending: true });
      if (!includeUnpublished || actor.role !== "admin") {
        q = q.eq("status", "published");
      }
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data || []) as Internship[];
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const list =
      includeUnpublished && actor.role === "admin"
        ? db.internships
        : db.internships.filter((i) => i.status === "published");
    return [...list].sort((a, b) => a.application_deadline.localeCompare(b.application_deadline));
  },

  async getInternshipById(id: string): Promise<Internship | null> {
    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      const { data, error } = await supabase
        .from("internships")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      const found = (data as Internship) || null;
      if (found && found.status !== "published" && actor.role !== "admin") return null;
      return found;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const found = db.internships.find((i) => i.id === id) || null;
    if (found && found.status !== "published" && actor.role !== "admin") return null;
    return found;
  },

  async saveInternship(
    payload: Omit<
      Internship,
      "id" | "created_by" | "created_at" | "updated_at" | "attachment_path"
    >,
    id?: string,
    attachment?: File,
  ): Promise<Internship> {
    if (isSupabaseConfigured && supabase) {
      await assertSupabaseAdmin();
    } else {
      assertPreviewModeAllowed();
      assertPreviewAdmin(getCurrentPreviewProfile(loadPreviewDb()));
    }

    if (!validateExternalUrl(payload.application_url)) {
      throw new ValidationError("Enter a valid application URL starting with http:// or https://");
    }
    if (payload.application_start && payload.application_deadline < payload.application_start) {
      throw new ValidationError("Application deadline must be on or after the start date.");
    }

    let attachmentPath: string | null | undefined;
    if (attachment) {
      const header = await readFileHeaderBytes(attachment);
      const check = validateAttachmentFile(attachment, [".pdf", ".png", ".jpg", ".jpeg"], header);
      if (!check.valid) throw new ValidationError(check.error || "Invalid attachment.");
      attachmentPath = `internships/${Date.now()}-${sanitizeFilename(attachment.name)}`;
    }

    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      let oldAttachment: string | null = null;
      if (id && attachmentPath) {
        const { data: prev } = await supabase
          .from("internships")
          .select("attachment_path")
          .eq("id", id)
          .maybeSingle();
        oldAttachment = (prev?.attachment_path as string | null) || null;
      }
      if (attachment && attachmentPath) {
        const { error: upErr } = await supabase.storage
          .from("internship-attachments")
          .upload(attachmentPath, attachment, { upsert: false });
        if (upErr) throw new Error(upErr.message);
      }

      if (id) {
        const updateData = {
          ...payload,
          ...(attachmentPath ? { attachment_path: attachmentPath } : {}),
        };
        const { data, error } = await supabase
          .from("internships")
          .update(updateData)
          .eq("id", id)
          .select()
          .single();
        if (error) {
          if (attachmentPath)
            await supabase.storage.from("internship-attachments").remove([attachmentPath]);
          throw new Error(error.message);
        }
        if (attachmentPath && oldAttachment && oldAttachment !== attachmentPath) {
          await supabase.storage.from("internship-attachments").remove([oldAttachment]);
        }
        await writeSupabaseAudit(
          admin.id,
          "update_internship",
          "internship",
          id,
          `Updated ${data.title}`,
        );
        return data as Internship;
      }

      const { data, error } = await supabase
        .from("internships")
        .insert({ ...payload, attachment_path: attachmentPath || null, created_by: admin.id })
        .select()
        .single();
      if (error) {
        if (attachmentPath)
          await supabase.storage.from("internship-attachments").remove([attachmentPath]);
        throw new Error(error.message);
      }
      await writeSupabaseAudit(
        admin.id,
        "create_internship",
        "internship",
        data.id,
        `Created ${data.title} (${data.institution})`,
      );
      return data as Internship;
    }

    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    if (attachment && attachmentPath) {
      db.fileBlobs[attachmentPath] = await fileToDataUrl(attachment);
    }
    const now = new Date().toISOString();

    if (id) {
      const idx = db.internships.findIndex((item) => item.id === id);
      if (idx === -1) throw new ValidationError("Internship not found.");
      const prev = db.internships[idx];
      if (attachmentPath && prev.attachment_path && prev.attachment_path !== attachmentPath) {
        delete db.fileBlobs[prev.attachment_path];
      }
      db.internships[idx] = {
        ...prev,
        ...payload,
        ...(attachmentPath ? { attachment_path: attachmentPath } : {}),
        updated_at: now,
      };
      if (prev.status !== "published" && payload.status === "published") {
        db.notifications.unshift({
          id: crypto.randomUUID(),
          title: `${payload.institution} — ${payload.title}`,
          description: `Application deadline: ${formatDisplayDate(payload.application_deadline)}`,
          category: "Internship",
          priority: payload.featured ? "important" : "normal",
          target_path: `/internships/${id}`,
          source_type: "internship",
          source_id: id,
          target_course_id: null,
          created_at: now,
        });
      }
      recordPreviewAudit(
        db,
        admin,
        "update_internship",
        "internship",
        id,
        `Updated ${db.internships[idx].title}`,
      );
      savePreviewDb(db);
      return db.internships[idx];
    }

    const created: Internship = {
      id: crypto.randomUUID(),
      ...payload,
      attachment_path: attachmentPath || null,
      created_by: admin.id,
      created_at: now,
      updated_at: now,
    };
    db.internships.unshift(created);
    if (created.status === "published") {
      db.notifications.unshift({
        id: crypto.randomUUID(),
        title: `${created.institution} — ${created.title}`,
        description: `Application deadline: ${formatDisplayDate(created.application_deadline)}`,
        category: "Internship",
        priority: created.featured ? "important" : "normal",
        target_path: `/internships/${created.id}`,
        source_type: "internship",
        source_id: created.id,
        target_course_id: null,
        created_at: now,
      });
    }
    recordPreviewAudit(
      db,
      admin,
      "create_internship",
      "internship",
      created.id,
      `Created ${created.title}`,
    );
    savePreviewDb(db);
    return created;
  },

  async deleteInternship(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { data: existing } = await supabase
        .from("internships")
        .select("attachment_path")
        .eq("id", id)
        .maybeSingle();
      const { error } = await supabase.from("internships").delete().eq("id", id);
      if (error) throw new Error(error.message);
      if (existing?.attachment_path) {
        await supabase.storage.from("internship-attachments").remove([existing.attachment_path]);
      }
      await writeSupabaseAudit(
        admin.id,
        "delete_internship",
        "internship",
        id,
        "Deleted internship listing",
      );
      return;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const existing = db.internships.find((i) => i.id === id);
    if (existing?.attachment_path) delete db.fileBlobs[existing.attachment_path];
    db.internships = db.internships.filter((i) => i.id !== id);
    db.notifications = db.notifications.filter((n) => n.source_id !== id);
    recordPreviewAudit(
      db,
      admin,
      "delete_internship",
      "internship",
      id,
      "Deleted internship listing",
    );
    savePreviewDb(db);
  },

  // ---------------- NPTEL ----------------
  async listNptelData(): Promise<{
    courses: NptelCourse[];
    enrollments: NptelEnrollment[];
    reminders: NptelReminder[];
  }> {
    if (isSupabaseConfigured && supabase) {
      await getSupabaseActorProfile();
      const [coursesRes, enrollRes, remRes] = await Promise.all([
        supabase.from("nptel_courses").select("*").order("created_at", { ascending: false }),
        supabase.rpc("get_my_course_group_enrollments"),
        supabase
          .from("nptel_reminders")
          .select("*, course:nptel_courses(id, course_code, course_name)")
          .order("deadline", { ascending: true }),
      ]);
      if (coursesRes.error) throw new Error(coursesRes.error.message);
      if (enrollRes.error) throw new Error(enrollRes.error.message);
      if (remRes.error) throw new Error(remRes.error.message);

      const enrollments: NptelEnrollment[] = (
        (enrollRes.data || []) as Array<{
          id: string;
          course_id: string;
          student_id: string;
          enrollment_status: NptelEnrollment["enrollment_status"];
          enrolled_at: string;
          student_full_name: string;
          student_academic_program: "UG" | "PG";
          student_academic_year: AcademicYear;
          student_code: string | null;
        }>
      ).map((row) => ({
        id: row.id,
        course_id: row.course_id,
        student_id: row.student_id,
        enrollment_status: row.enrollment_status,
        enrolled_at: row.enrolled_at,
        student: {
          id: row.student_id,
          full_name: row.student_full_name,
          academic_program: row.student_academic_program,
          academic_year: row.student_academic_year,
          student_id: row.student_code,
        },
      }));

      return {
        courses: (coursesRes.data || []) as NptelCourse[],
        enrollments,
        reminders: (remRes.data || []) as NptelReminder[],
      };
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const isAdmin = actor.role === "admin";
    const courses = isAdmin
      ? db.nptelCourses
      : db.nptelCourses.filter((c) => c.status !== "archived");
    const archivedCourseIds = new Set(
      db.nptelCourses.filter((c) => c.status === "archived").map((c) => c.id),
    );
    const myCourseIds = new Set(
      db.nptelEnrollments
        .filter((e) => e.student_id === actor.id && e.enrollment_status === "enrolled")
        .map((e) => e.course_id),
    );
    const enrollments = db.nptelEnrollments
      .filter((e) => isAdmin || e.student_id === actor.id || myCourseIds.has(e.course_id))
      .map((e) => {
        const student = db.profiles.find((p) => p.id === e.student_id);
        return {
          ...e,
          student: student
            ? {
                id: student.id,
                full_name: student.full_name,
                email: student.email,
                student_id: student.student_id,
                academic_program: student.academic_program,
                academic_year: student.academic_year,
              }
            : undefined,
        };
      });
    const reminders = db.nptelReminders
      .filter((r) => isAdmin || (r.is_published && !archivedCourseIds.has(r.course_id)))
      .map((r) => {
        const c = db.nptelCourses.find((item) => item.id === r.course_id);
        return {
          ...r,
          course: c
            ? { id: c.id, course_code: c.course_code, course_name: c.course_name }
            : undefined,
        };
      })
      .sort((a, b) => a.deadline.localeCompare(b.deadline));
    return { courses, enrollments, reminders };
  },

  async saveNptelCourse(
    payload: Omit<NptelCourse, "id" | "created_at" | "updated_at">,
    id?: string,
  ): Promise<NptelCourse> {
    if (payload.course_start && payload.course_end && payload.course_end < payload.course_start) {
      throw new ValidationError("Course end date must be on or after the start date.");
    }
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      if (id) {
        const { data, error } = await supabase
          .from("nptel_courses")
          .update(payload)
          .eq("id", id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        await writeSupabaseAudit(
          admin.id,
          "update_nptel_course",
          "nptel_course",
          id,
          `Updated ${data.course_code} ${data.course_name}`,
        );
        return data as NptelCourse;
      }
      const { data, error } = await supabase
        .from("nptel_courses")
        .insert(payload)
        .select()
        .single();
      if (error) {
        if (error.message.toLowerCase().includes("unique")) {
          throw new ValidationError(`Course code "${payload.course_code}" already exists.`);
        }
        throw new Error(error.message);
      }
      await writeSupabaseAudit(
        admin.id,
        "create_nptel_course",
        "nptel_course",
        data.id,
        `Created ${data.course_code} ${data.course_name}`,
      );
      return data as NptelCourse;
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const dup = db.nptelCourses.find(
      (c) =>
        c.course_code.toLowerCase() === payload.course_code.trim().toLowerCase() && c.id !== id,
    );
    if (dup) throw new ValidationError(`Course code "${payload.course_code}" already exists.`);
    const now = new Date().toISOString();
    if (id) {
      const idx = db.nptelCourses.findIndex((c) => c.id === id);
      if (idx === -1) throw new ValidationError("Course not found.");
      db.nptelCourses[idx] = { ...db.nptelCourses[idx], ...payload, updated_at: now };
      recordPreviewAudit(
        db,
        admin,
        "update_nptel_course",
        "nptel_course",
        id,
        `Updated ${payload.course_code}`,
      );
      savePreviewDb(db);
      return db.nptelCourses[idx];
    }
    const created: NptelCourse = {
      id: crypto.randomUUID(),
      ...payload,
      created_at: now,
      updated_at: now,
    };
    db.nptelCourses.unshift(created);
    recordPreviewAudit(
      db,
      admin,
      "create_nptel_course",
      "nptel_course",
      created.id,
      `Created ${created.course_code} ${created.course_name}`,
    );
    savePreviewDb(db);
    return created;
  },

  async deleteNptelCourse(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { error } = await supabase.from("nptel_courses").delete().eq("id", id);
      if (error) throw new Error(error.message);
      await writeSupabaseAudit(
        admin.id,
        "delete_nptel_course",
        "nptel_course",
        id,
        "Deleted NPTEL course",
      );
      return;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const existing = db.nptelCourses.find((c) => c.id === id);
    if (!existing) throw new ValidationError("Course not found.");
    const removedReminderIds = new Set(
      db.nptelReminders.filter((r) => r.course_id === id).map((r) => r.id),
    );
    db.nptelCourses = db.nptelCourses.filter((c) => c.id !== id);
    db.nptelEnrollments = db.nptelEnrollments.filter((e) => e.course_id !== id);
    db.nptelReminders = db.nptelReminders.filter((r) => r.course_id !== id);
    db.notifications = db.notifications.filter(
      (n) => n.target_course_id !== id && (!n.source_id || !removedReminderIds.has(n.source_id)),
    );
    recordPreviewAudit(
      db,
      admin,
      "delete_nptel_course",
      "nptel_course",
      id,
      `Deleted NPTEL course ${existing.course_code}`,
    );
    savePreviewDb(db);
  },

  async enrollStudentInCourse(courseId: string, studentId: string): Promise<NptelEnrollment> {
    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      if (actor.role !== "admin") {
        if (actor.id !== studentId)
          throw new PermissionDeniedError("Cannot enroll another student.");
        const [courseRes, settingsRes] = await Promise.all([
          supabase.from("nptel_courses").select("*").eq("id", courseId).single(),
          supabase.from("portal_settings").select("*").eq("id", 1).single(),
        ]);
        if (
          !courseRes.data ||
          !settingsRes.data ||
          !canSelfEnrollCourse(courseRes.data, settingsRes.data)
        ) {
          throw new PermissionDeniedError(
            "Self-enrollment is disabled for this course. Contact the department coordinator.",
          );
        }
      }
      const { data, error } = await supabase
        .from("nptel_enrollments")
        .upsert(
          { course_id: courseId, student_id: studentId, enrollment_status: "enrolled" },
          { onConflict: "course_id,student_id" },
        )
        .select()
        .single();
      if (error) throw new Error(error.message);
      if (actor.role === "admin") {
        await writeSupabaseAudit(
          actor.id,
          "enroll_nptel_student",
          "nptel_enrollment",
          data.id,
          `Enrolled student in course ${courseId}`,
        );
      }
      return data as NptelEnrollment;
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const course = db.nptelCourses.find((c) => c.id === courseId);
    if (!course) throw new ValidationError("NPTEL course not found.");

    if (actor.role !== "admin") {
      if (actor.id !== studentId) throw new PermissionDeniedError("Cannot enroll another student.");
      if (!canSelfEnrollCourse(course, db.settings)) {
        throw new PermissionDeniedError(
          "Self-enrollment is disabled for this course. Contact your department coordinator.",
        );
      }
    }

    const existingIdx = db.nptelEnrollments.findIndex(
      (e) => e.course_id === courseId && e.student_id === studentId,
    );
    const record: NptelEnrollment = {
      id: existingIdx >= 0 ? db.nptelEnrollments[existingIdx].id : crypto.randomUUID(),
      course_id: courseId,
      student_id: studentId,
      enrollment_status: "enrolled",
      enrolled_at: new Date().toISOString(),
    };
    if (existingIdx >= 0) db.nptelEnrollments[existingIdx] = record;
    else db.nptelEnrollments.push(record);

    if (actor.role === "admin") {
      recordPreviewAudit(
        db,
        actor,
        "enroll_nptel_student",
        "nptel_enrollment",
        record.id,
        `Enrolled student into ${course.course_code}`,
      );
    }
    savePreviewDb(db);
    return record;
  },

  async removeStudentFromCourse(enrollmentId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { error } = await supabase.from("nptel_enrollments").delete().eq("id", enrollmentId);
      if (error) throw new Error(error.message);
      await writeSupabaseAudit(
        admin.id,
        "remove_nptel_student",
        "nptel_enrollment",
        enrollmentId,
        "Removed student from NPTEL group",
      );
      return;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    db.nptelEnrollments = db.nptelEnrollments.filter((e) => e.id !== enrollmentId);
    recordPreviewAudit(
      db,
      admin,
      "remove_nptel_student",
      "nptel_enrollment",
      enrollmentId,
      "Removed student from NPTEL group",
    );
    savePreviewDb(db);
  },

  async createNptelReminder(
    payload: Omit<NptelReminder, "id" | "created_by" | "created_at" | "updated_at" | "course">,
  ): Promise<NptelReminder> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { data, error } = await supabase
        .from("nptel_reminders")
        .insert({ ...payload, created_by: admin.id })
        .select()
        .single();
      if (error) throw new Error(error.message);
      await writeSupabaseAudit(
        admin.id,
        "create_nptel_reminder",
        "nptel_reminder",
        data.id,
        `Published reminder ${data.title}`,
      );
      return data as NptelReminder;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const now = new Date().toISOString();
    const reminder: NptelReminder = {
      id: crypto.randomUUID(),
      ...payload,
      created_by: admin.id,
      created_at: now,
      updated_at: now,
    };
    db.nptelReminders.unshift(reminder);
    if (reminder.is_published) {
      db.notifications.unshift({
        id: crypto.randomUUID(),
        title: reminder.title,
        description: reminder.description,
        category: "NPTEL",
        priority:
          reminder.reminder_type === "exam_fee" || reminder.reminder_type === "assignment"
            ? "important"
            : "normal",
        target_path: `/nptel/${reminder.course_id}`,
        source_type: "nptel_reminder",
        source_id: reminder.id,
        target_course_id: reminder.course_id,
        created_at: now,
      });
    }
    recordPreviewAudit(
      db,
      admin,
      "create_nptel_reminder",
      "nptel_reminder",
      reminder.id,
      `Created reminder ${reminder.title}`,
    );
    savePreviewDb(db);
    return reminder;
  },

  async deleteNptelReminder(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { error } = await supabase.from("nptel_reminders").delete().eq("id", id);
      if (error) throw new Error(error.message);
      await writeSupabaseAudit(
        admin.id,
        "delete_nptel_reminder",
        "nptel_reminder",
        id,
        "Deleted NPTEL reminder",
      );
      return;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    db.nptelReminders = db.nptelReminders.filter((r) => r.id !== id);
    db.notifications = db.notifications.filter((n) => n.source_id !== id);
    recordPreviewAudit(
      db,
      admin,
      "delete_nptel_reminder",
      "nptel_reminder",
      id,
      "Deleted NPTEL reminder",
    );
    savePreviewDb(db);
  },

  // ---------------- ANNOUNCEMENTS ----------------
  async listAnnouncements(includeUnpublished = false): Promise<Announcement[]> {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      let q = supabase
        .from("announcements")
        .select("*")
        .order("published_at", { ascending: false });
      if (!includeUnpublished || actor.role !== "admin") {
        q = q.eq("is_published", true).lte("published_at", nowIso);
      }
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      const rows = (data || []) as Announcement[];
      if (!includeUnpublished || actor.role !== "admin") {
        return rows.filter(
          (a) =>
            a.is_published &&
            new Date(a.published_at).getTime() <= now &&
            (!a.expires_at || new Date(a.expires_at).getTime() > now),
        );
      }
      return rows;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const items =
      includeUnpublished && actor.role === "admin"
        ? db.announcements
        : db.announcements.filter(
            (a) =>
              a.is_published &&
              new Date(a.published_at).getTime() <= now &&
              (!a.expires_at || new Date(a.expires_at).getTime() > now),
          );
    return [...items].sort((a, b) => b.published_at.localeCompare(a.published_at));
  },

  async saveAnnouncement(
    payload: Omit<
      Announcement,
      "id" | "created_by" | "created_at" | "updated_at" | "attachment_path"
    >,
    id?: string,
    attachment?: File,
  ): Promise<Announcement> {
    if (isSupabaseConfigured && supabase) {
      await assertSupabaseAdmin();
    } else {
      assertPreviewModeAllowed();
      assertPreviewAdmin(getCurrentPreviewProfile(loadPreviewDb()));
    }

    let attachmentPath: string | null | undefined;
    if (attachment) {
      const header = await readFileHeaderBytes(attachment);
      const check = validateAttachmentFile(attachment, [".pdf", ".png", ".jpg", ".jpeg"], header);
      if (!check.valid) throw new ValidationError(check.error || "Invalid attachment.");
      attachmentPath = `announcements/${Date.now()}-${sanitizeFilename(attachment.name)}`;
    }

    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      let oldAttachment: string | null = null;
      if (id && attachmentPath) {
        const { data: prev } = await supabase
          .from("announcements")
          .select("attachment_path")
          .eq("id", id)
          .maybeSingle();
        oldAttachment = (prev?.attachment_path as string | null) || null;
      }
      if (attachment && attachmentPath) {
        const { error: upErr } = await supabase.storage
          .from("announcement-attachments")
          .upload(attachmentPath, attachment, { upsert: false });
        if (upErr) throw new Error(upErr.message);
      }
      if (id) {
        const { data, error } = await supabase
          .from("announcements")
          .update({ ...payload, ...(attachmentPath ? { attachment_path: attachmentPath } : {}) })
          .eq("id", id)
          .select()
          .single();
        if (error) {
          if (attachmentPath)
            await supabase.storage.from("announcement-attachments").remove([attachmentPath]);
          throw new Error(error.message);
        }
        if (attachmentPath && oldAttachment && oldAttachment !== attachmentPath) {
          await supabase.storage.from("announcement-attachments").remove([oldAttachment]);
        }
        await writeSupabaseAudit(
          admin.id,
          "update_announcement",
          "announcement",
          id,
          `Updated announcement ${data.title}`,
        );
        return data as Announcement;
      }
      const { data, error } = await supabase
        .from("announcements")
        .insert({ ...payload, attachment_path: attachmentPath || null, created_by: admin.id })
        .select()
        .single();
      if (error) {
        if (attachmentPath)
          await supabase.storage.from("announcement-attachments").remove([attachmentPath]);
        throw new Error(error.message);
      }
      await writeSupabaseAudit(
        admin.id,
        "publish_announcement",
        "announcement",
        data.id,
        `Published announcement ${data.title}`,
      );
      return data as Announcement;
    }

    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    if (attachment && attachmentPath) {
      db.fileBlobs[attachmentPath] = await fileToDataUrl(attachment);
    }
    const now = new Date().toISOString();
    if (id) {
      const idx = db.announcements.findIndex((a) => a.id === id);
      if (idx === -1) throw new ValidationError("Announcement not found.");
      const prev = db.announcements[idx];
      if (attachmentPath && prev.attachment_path && prev.attachment_path !== attachmentPath) {
        delete db.fileBlobs[prev.attachment_path];
      }
      db.announcements[idx] = {
        ...prev,
        ...payload,
        ...(attachmentPath ? { attachment_path: attachmentPath } : {}),
        updated_at: now,
      };
      if (!prev.is_published && payload.is_published) {
        db.notifications.unshift({
          id: crypto.randomUUID(),
          title: payload.title,
          description: payload.description.slice(0, 180),
          category: "Academic",
          priority: payload.priority,
          target_path: "/announcements",
          source_type: "announcement",
          source_id: id,
          target_course_id: null,
          created_at: now,
        });
      }
      recordPreviewAudit(
        db,
        admin,
        "update_announcement",
        "announcement",
        id,
        `Updated ${db.announcements[idx].title}`,
      );
      savePreviewDb(db);
      return db.announcements[idx];
    }
    const created: Announcement = {
      id: crypto.randomUUID(),
      ...payload,
      attachment_path: attachmentPath || null,
      created_by: admin.id,
      created_at: now,
      updated_at: now,
    };
    db.announcements.unshift(created);
    if (created.is_published) {
      db.notifications.unshift({
        id: crypto.randomUUID(),
        title: created.title,
        description: created.description.slice(0, 180),
        category: "Academic",
        priority: created.priority,
        target_path: "/announcements",
        source_type: "announcement",
        source_id: created.id,
        target_course_id: null,
        created_at: now,
      });
    }
    recordPreviewAudit(
      db,
      admin,
      "publish_announcement",
      "announcement",
      created.id,
      `Published ${created.title}`,
    );
    savePreviewDb(db);
    return created;
  },

  async deleteAnnouncement(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { data: existing } = await supabase
        .from("announcements")
        .select("attachment_path")
        .eq("id", id)
        .maybeSingle();
      const { error } = await supabase.from("announcements").delete().eq("id", id);
      if (error) throw new Error(error.message);
      if (existing?.attachment_path) {
        await supabase.storage.from("announcement-attachments").remove([existing.attachment_path]);
      }
      await writeSupabaseAudit(
        admin.id,
        "delete_announcement",
        "announcement",
        id,
        "Deleted announcement",
      );
      return;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const existing = db.announcements.find((a) => a.id === id);
    if (existing?.attachment_path) delete db.fileBlobs[existing.attachment_path];
    db.announcements = db.announcements.filter((a) => a.id !== id);
    db.notifications = db.notifications.filter((n) => n.source_id !== id);
    recordPreviewAudit(
      db,
      admin,
      "delete_announcement",
      "announcement",
      id,
      "Deleted announcement",
    );
    savePreviewDb(db);
  },

  // ---------------- CALENDAR ----------------
  async listCalendarEvents(includeUnpublished = false): Promise<CalendarEvent[]> {
    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      let q = supabase
        .from("calendar_events")
        .select("*")
        .order("start_datetime", { ascending: true });
      if (!includeUnpublished || actor.role !== "admin") {
        q = q.eq("is_published", true);
      }
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data || []) as CalendarEvent[];
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const list =
      includeUnpublished && actor.role === "admin"
        ? db.calendarEvents
        : db.calendarEvents.filter((e) => e.is_published);
    return [...list].sort((a, b) => a.start_datetime.localeCompare(b.start_datetime));
  },

  async saveCalendarEvent(
    payload: Omit<
      CalendarEvent,
      "id" | "created_by" | "created_at" | "updated_at" | "attachment_path"
    >,
    id?: string,
    attachment?: File,
  ): Promise<CalendarEvent> {
    if (isSupabaseConfigured && supabase) {
      await assertSupabaseAdmin();
    } else {
      assertPreviewModeAllowed();
      assertPreviewAdmin(getCurrentPreviewProfile(loadPreviewDb()));
    }

    if (new Date(payload.end_datetime).getTime() < new Date(payload.start_datetime).getTime()) {
      throw new ValidationError("Event end time must be on or after the start time.");
    }
    let attachmentPath: string | null | undefined;
    if (attachment) {
      const header = await readFileHeaderBytes(attachment);
      const check = validateAttachmentFile(attachment, [".pdf", ".ics"], header);
      if (!check.valid) throw new ValidationError(check.error || "Invalid attachment.");
      attachmentPath = `calendar/${Date.now()}-${sanitizeFilename(attachment.name)}`;
    }

    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      let oldAttachment: string | null = null;
      if (id && attachmentPath) {
        const { data: prev } = await supabase
          .from("calendar_events")
          .select("attachment_path")
          .eq("id", id)
          .maybeSingle();
        oldAttachment = (prev?.attachment_path as string | null) || null;
      }
      if (attachment && attachmentPath) {
        const { error: upErr } = await supabase.storage
          .from("calendar-attachments")
          .upload(attachmentPath, attachment, { upsert: false });
        if (upErr) throw new Error(upErr.message);
      }
      if (id) {
        const { data, error } = await supabase
          .from("calendar_events")
          .update({ ...payload, ...(attachmentPath ? { attachment_path: attachmentPath } : {}) })
          .eq("id", id)
          .select()
          .single();
        if (error) {
          if (attachmentPath)
            await supabase.storage.from("calendar-attachments").remove([attachmentPath]);
          throw new Error(error.message);
        }
        if (attachmentPath && oldAttachment && oldAttachment !== attachmentPath) {
          await supabase.storage.from("calendar-attachments").remove([oldAttachment]);
        }
        await writeSupabaseAudit(
          admin.id,
          "update_calendar_event",
          "calendar_event",
          id,
          `Updated event ${data.title}`,
        );
        return data as CalendarEvent;
      }
      const { data, error } = await supabase
        .from("calendar_events")
        .insert({ ...payload, attachment_path: attachmentPath || null, created_by: admin.id })
        .select()
        .single();
      if (error) {
        if (attachmentPath)
          await supabase.storage.from("calendar-attachments").remove([attachmentPath]);
        throw new Error(error.message);
      }
      await writeSupabaseAudit(
        admin.id,
        "create_calendar_event",
        "calendar_event",
        data.id,
        `Created event ${data.title}`,
      );
      return data as CalendarEvent;
    }

    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    if (attachment && attachmentPath) {
      db.fileBlobs[attachmentPath] = await fileToDataUrl(attachment);
    }
    const now = new Date().toISOString();
    if (id) {
      const idx = db.calendarEvents.findIndex((e) => e.id === id);
      if (idx === -1) throw new ValidationError("Calendar event not found.");
      const prev = db.calendarEvents[idx];
      if (attachmentPath && prev.attachment_path && prev.attachment_path !== attachmentPath) {
        delete db.fileBlobs[prev.attachment_path];
      }
      db.calendarEvents[idx] = {
        ...prev,
        ...payload,
        ...(attachmentPath ? { attachment_path: attachmentPath } : {}),
        updated_at: now,
      };
      recordPreviewAudit(
        db,
        admin,
        "update_calendar_event",
        "calendar_event",
        id,
        `Updated ${db.calendarEvents[idx].title}`,
      );
      savePreviewDb(db);
      return db.calendarEvents[idx];
    }
    const created: CalendarEvent = {
      id: crypto.randomUUID(),
      ...payload,
      attachment_path: attachmentPath || null,
      created_by: admin.id,
      created_at: now,
      updated_at: now,
    };
    db.calendarEvents.push(created);
    recordPreviewAudit(
      db,
      admin,
      "create_calendar_event",
      "calendar_event",
      created.id,
      `Created ${created.title}`,
    );
    savePreviewDb(db);
    return created;
  },

  async deleteCalendarEvent(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const admin = await assertSupabaseAdmin();
      const { data: existing } = await supabase
        .from("calendar_events")
        .select("attachment_path")
        .eq("id", id)
        .maybeSingle();
      const { error } = await supabase.from("calendar_events").delete().eq("id", id);
      if (error) throw new Error(error.message);
      if (existing?.attachment_path) {
        await supabase.storage.from("calendar-attachments").remove([existing.attachment_path]);
      }
      await writeSupabaseAudit(
        admin.id,
        "delete_calendar_event",
        "calendar_event",
        id,
        "Deleted calendar event",
      );
      return;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const admin = getCurrentPreviewProfile(db);
    assertPreviewAdmin(admin);
    const existing = db.calendarEvents.find((e) => e.id === id);
    if (existing?.attachment_path) delete db.fileBlobs[existing.attachment_path];
    db.calendarEvents = db.calendarEvents.filter((e) => e.id !== id);
    recordPreviewAudit(
      db,
      admin,
      "delete_calendar_event",
      "calendar_event",
      id,
      "Deleted calendar event",
    );
    savePreviewDb(db);
  },

  // ---------------- ATTACHMENTS DOWNLOAD ----------------
  async downloadBucketAttachment(
    bucket: "internship-attachments" | "announcement-attachments" | "calendar-attachments",
    storagePath: string,
    fallbackTitle: string,
  ): Promise<void> {
    if (
      !storagePath ||
      storagePath.includes("..") ||
      storagePath.startsWith("/") ||
      storagePath.includes("\\")
    ) {
      throw new PermissionDeniedError("Invalid attachment path.");
    }

    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      if (actor.role !== "admin") {
        const now = Date.now();
        let authorized = false;
        if (bucket === "internship-attachments") {
          const { data } = await supabase
            .from("internships")
            .select("id, status")
            .eq("attachment_path", storagePath)
            .eq("status", "published")
            .maybeSingle();
          authorized = Boolean(data);
        } else if (bucket === "announcement-attachments") {
          const { data } = await supabase
            .from("announcements")
            .select("id, is_published, published_at, expires_at")
            .eq("attachment_path", storagePath)
            .eq("is_published", true)
            .maybeSingle();
          authorized = Boolean(
            data &&
            new Date(data.published_at as string).getTime() <= now &&
            (!data.expires_at || new Date(data.expires_at as string).getTime() > now),
          );
        } else if (bucket === "calendar-attachments") {
          const { data } = await supabase
            .from("calendar_events")
            .select("id, is_published")
            .eq("attachment_path", storagePath)
            .eq("is_published", true)
            .maybeSingle();
          authorized = Boolean(data);
        }
        if (!authorized) {
          throw new PermissionDeniedError("You do not have access to this attachment.");
        }
      }
      const { data: signed, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(storagePath, 180);
      if (error || !signed?.signedUrl) {
        throw new Error(error?.message || "Attachment could not be retrieved.");
      }
      const res = await fetch(signed.signedUrl);
      if (!res.ok) throw new Error("Attachment download failed.");
      const blob = await res.blob();
      triggerBlobDownload(
        blob,
        sanitizeFilename(storagePath.split("/").pop() || `${fallbackTitle}.pdf`),
      );
      return;
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    if (actor.role !== "admin") {
      const now = Date.now();
      let authorized = false;
      if (bucket === "internship-attachments") {
        authorized = db.internships.some(
          (i) => i.attachment_path === storagePath && i.status === "published",
        );
      } else if (bucket === "announcement-attachments") {
        authorized = db.announcements.some(
          (a) =>
            a.attachment_path === storagePath &&
            a.is_published &&
            new Date(a.published_at).getTime() <= now &&
            (!a.expires_at || new Date(a.expires_at).getTime() > now),
        );
      } else if (bucket === "calendar-attachments") {
        authorized = db.calendarEvents.some(
          (e) => e.attachment_path === storagePath && e.is_published,
        );
      }
      if (!authorized) {
        throw new PermissionDeniedError("You do not have access to this attachment.");
      }
    }

    const stored = db.fileBlobs[storagePath];
    let bytes: Uint8Array;
    if (stored) {
      bytes = dataUrlToUint8Array(stored);
    } else {
      bytes = buildPdfBytes({
        title: fallbackTitle,
        subtitle: "Official Department Document",
        subject: "Chemistry Department",
        semester: "Current Session",
        year: "UG & PG",
        description: `Attachment reference: ${storagePath}`,
        pageCount: 2,
      });
    }
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    triggerBlobDownload(
      new Blob([buffer], { type: "application/pdf" }),
      sanitizeFilename(storagePath.split("/").pop() || "document.pdf"),
    );
  },

  // ---------------- NOTIFICATIONS ----------------
  async listNotifications(): Promise<PortalNotification[]> {
    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      const [notifRes, readsRes] = await Promise.all([
        supabase
          .from("notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
        supabase.from("notification_reads").select("notification_id").eq("user_id", actor.id),
      ]);
      if (notifRes.error) throw new Error(notifRes.error.message);
      if (readsRes.error) throw new Error(readsRes.error.message);
      const readSet = new Set((readsRes.data || []).map((r) => r.notification_id as string));
      return (notifRes.data || []).map((n) => ({
        ...(n as Omit<PortalNotification, "read">),
        read: readSet.has(n.id),
      }));
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const enrolledIds = new Set(
      db.nptelEnrollments
        .filter((e) => e.student_id === actor.id && e.enrollment_status === "enrolled")
        .map((e) => e.course_id),
    );
    const readIds = new Set(db.notificationReads[actor.id] || []);
    return db.notifications
      .filter(
        (n) => actor.role === "admin" || !n.target_course_id || enrolledIds.has(n.target_course_id),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((n) => ({ ...n, read: readIds.has(n.id) }));
  },

  async markNotificationRead(notificationId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      const { error } = await supabase
        .from("notification_reads")
        .upsert(
          { notification_id: notificationId, user_id: actor.id },
          { onConflict: "notification_id,user_id" },
        );
      if (error) throw new Error(error.message);
      return;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const current = new Set(db.notificationReads[actor.id] || []);
    current.add(notificationId);
    db.notificationReads[actor.id] = Array.from(current);
    savePreviewDb(db);
  },

  async markAllNotificationsRead(notificationIds: string[]): Promise<void> {
    if (notificationIds.length === 0) return;
    if (isSupabaseConfigured && supabase) {
      const actor = await getSupabaseActorProfile();
      const rows = notificationIds.map((nid) => ({ notification_id: nid, user_id: actor.id }));
      const { error } = await supabase
        .from("notification_reads")
        .upsert(rows, { onConflict: "notification_id,user_id" });
      if (error) throw new Error(error.message);
      return;
    }
    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    const actor = getCurrentPreviewProfile(db);
    assertPreviewActiveUser(actor);
    const current = new Set(db.notificationReads[actor.id] || []);
    for (const nid of notificationIds) current.add(nid);
    db.notificationReads[actor.id] = Array.from(current);
    savePreviewDb(db);
  },

  // ---------------- UNIVERSAL SEARCH ----------------
  async getSearchIndex(): Promise<SearchResultItem[]> {
    const [files, internships, nptel, announcements, events] = await Promise.all([
      this.listAcademicFiles(),
      this.listInternships(false),
      this.listNptelData(),
      this.listAnnouncements(false),
      this.listCalendarEvents(false),
    ]);

    return [
      ...files.map((f) => ({
        id: f.id,
        title: f.title,
        type: (f.category === "previous_year_question"
          ? "Question Papers"
          : "Study Notes") as SearchResultItem["type"],
        description: `${f.subject} · ${f.academic_year} · ${f.semester}`,
        path: `/repository/${f.id}`,
      })),
      ...internships.map((i) => ({
        id: i.id,
        title: i.title,
        type: "Internships" as const,
        description: `${i.institution} · Closes ${formatDisplayDate(i.application_deadline)}`,
        path: `/internships/${i.id}`,
      })),
      ...nptel.courses.map((c) => ({
        id: c.id,
        title: `${c.course_code}: ${c.course_name}`,
        type: "NPTEL Courses" as const,
        description: `${c.institution} · ${c.instructor}`,
        path: `/nptel/${c.id}`,
      })),
      ...announcements.map((a) => ({
        id: a.id,
        title: a.title,
        type: "Announcements" as const,
        description: `${a.category} · ${formatDisplayDate(a.published_at)}`,
        path: "/announcements",
      })),
      ...events.map((e) => ({
        id: e.id,
        title: e.title,
        type: "Calendar Events" as const,
        description: `${e.event_type} · ${formatDisplayDate(e.start_datetime)}`,
        path: "/calendar",
      })),
    ];
  },

  async searchAll(query: string): Promise<SearchResultItem[]> {
    const items = await this.getSearchIndex();
    return filterSearchResults(items, query, 9);
  },

  // ---------------- ADMIN OVERVIEW ----------------
  async getAdminOverview(): Promise<AdminOverviewStats> {
    if (isSupabaseConfigured && supabase) {
      await assertSupabaseAdmin();
      const [profilesRes, filesRes, internRes, nptelRes, remRes, annRes, logsRes] =
        await Promise.all([
          supabase.from("profiles").select("id, role, is_active"),
          supabase.from("academic_files").select("id", { count: "exact", head: true }),
          supabase.from("internships").select("*"),
          supabase.from("nptel_courses").select("id, status"),
          supabase
            .from("nptel_reminders")
            .select("id, deadline")
            .gte("deadline", new Date().toISOString()),
          supabase
            .from("announcements")
            .select("*")
            .order("published_at", { ascending: false })
            .limit(5),
          supabase
            .from("admin_audit_logs")
            .select("*, actor:profiles(full_name)")
            .order("created_at", { ascending: false })
            .limit(10),
        ]);

      const students = (profilesRes.data || []).filter((p) => p.role === "student");
      const activeInternships = ((internRes.data || []) as Internship[]).filter((i) => {
        const phase = deriveInternshipPhase(i);
        return phase === "active" || phase === "closing_soon";
      }).length;
      const activeNptelCourses = (nptelRes.data || []).filter((c) => c.status === "active").length;

      return {
        totalStudents: students.length,
        activeStudents: students.filter((s) => s.is_active).length,
        totalFiles: filesRes.count || 0,
        activeInternships,
        activeNptelCourses,
        upcomingDeadlines: (remRes.data || []).length,
        recentAnnouncements: (annRes.data || []) as Announcement[],
        auditLogs: (logsRes.data || []).map((row) => ({
          ...(row as AdminAuditLog),
          actor_name:
            (row as { actor?: { full_name?: string } }).actor?.full_name || "Administrator",
        })),
      };
    }

    assertPreviewModeAllowed();
    const db = loadPreviewDb();
    assertPreviewAdmin(getCurrentPreviewProfile(db));
    const students = db.profiles.filter((p) => p.role === "student");
    const activeInternships = db.internships.filter((i) => {
      const phase = deriveInternshipPhase(i);
      return phase === "active" || phase === "closing_soon";
    }).length;
    const now = Date.now();
    const upcomingDeadlines = db.nptelReminders.filter(
      (r) => new Date(r.deadline).getTime() >= now,
    ).length;
    return {
      totalStudents: students.length,
      activeStudents: students.filter((s) => s.is_active).length,
      totalFiles: db.academicFiles.length,
      activeInternships,
      activeNptelCourses: db.nptelCourses.filter((c) => c.status === "active").length,
      upcomingDeadlines,
      recentAnnouncements: [...db.announcements]
        .sort((a, b) => b.published_at.localeCompare(a.published_at))
        .slice(0, 5),
      auditLogs: db.auditLogs.slice(0, 12),
    };
  },
};

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
