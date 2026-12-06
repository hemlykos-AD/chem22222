// Supabase Edge Function: admin-invite-student
// Hardened zero-trust implementation:
// - Strict POST/OPTIONS method check
// - Origin allowlist CORS (SITE_URL / ALLOWED_ORIGINS + localhost dev)
// - Caller JWT verification + active admin database verification
// - Input schema, UG/PG year consistency, and optional institutional email domain check
// - Database-backed per-admin rate limit (max 20 invites / 10 min)
// - Duplicate profile / pending invitation conflict handling (409)
// - Redacts secret invite_token and internal database errors from HTTP responses

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const VALID_YEARS = new Set([
  "UG 1st Year",
  "UG 2nd Year",
  "UG 3rd Year",
  "PG 1st Year",
  "PG 2nd Year",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface InvitePayload {
  email: string;
  full_name: string;
  student_id?: string;
  academic_program: "UG" | "PG";
  academic_year: "UG 1st Year" | "UG 2nd Year" | "UG 3rd Year" | "PG 1st Year" | "PG 2nd Year";
}

function resolveCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") || "";
  const configured = (Deno.env.get("ALLOWED_ORIGINS") || Deno.env.get("SITE_URL") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const isLocalDev = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const allowedOrigin =
    configured.includes(origin) || isLocalDev ? origin : configured[0] || "null";

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    Vary: "Origin",
  };
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

Deno.serve(async (req: Request) => {
  const corsHeaders = resolveCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." }, corsHeaders);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse(500, { error: "Server configuration incomplete." }, corsHeaders);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return jsonResponse(401, { error: "Authentication required." }, corsHeaders);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return jsonResponse(401, { error: "Invalid or expired session." }, corsHeaders);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: callerProfile, error: profileErr } = await adminClient
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", userData.user.id)
      .single();

    if (profileErr || !callerProfile || callerProfile.role !== "admin" || !callerProfile.is_active) {
      return jsonResponse(403, { error: "Administrator privileges required." }, corsHeaders);
    }

    // Per-admin rate limit: max 20 invitations per rolling 10-minute window
    const windowStart = new Date(Date.now() - 10 * 60_000).toISOString();
    const { count: recentInvites } = await adminClient
      .from("student_invitations")
      .select("id", { count: "exact", head: true })
      .eq("invited_by", callerProfile.id)
      .gte("created_at", windowStart);

    if ((recentInvites ?? 0) >= 20) {
      return jsonResponse(
        429,
        { error: "Rate limit exceeded. Please wait a few minutes before sending more invitations." },
        corsHeaders,
      );
    }

    let body: InvitePayload;
    try {
      body = (await req.json()) as InvitePayload;
    } catch {
      return jsonResponse(400, { error: "Malformed JSON request body." }, corsHeaders);
    }

    const email = (body.email || "").trim().toLowerCase();
    const fullName = (body.full_name || "").trim();
    const studentId = (body.student_id || "").trim() || null;
    const program = body.academic_program;
    const year = body.academic_year;

    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return jsonResponse(400, { error: "Enter a valid institutional email address." }, corsHeaders);
    }
    if (fullName.length < 2 || fullName.length > 120) {
      return jsonResponse(400, { error: "Full name must be between 2 and 120 characters." }, corsHeaders);
    }
    if (studentId && studentId.length > 40) {
      return jsonResponse(400, { error: "Student ID must be at most 40 characters." }, corsHeaders);
    }
    if ((program !== "UG" && program !== "PG") || !VALID_YEARS.has(year)) {
      return jsonResponse(400, { error: "Invalid academic programme or year." }, corsHeaders);
    }
    const expectedProgram = year.startsWith("PG") ? "PG" : "UG";
    if (program !== expectedProgram) {
      return jsonResponse(
        400,
        { error: "Academic programme does not match the selected academic year." },
        corsHeaders,
      );
    }

    // Enforce optional department domain restriction if configured
    const { data: settings } = await adminClient
      .from("portal_settings")
      .select("allowed_email_domains")
      .eq("id", 1)
      .maybeSingle();

    const domains = (settings?.allowed_email_domains as string[] | undefined) || [];
    if (domains.length > 0) {
      const emailDomain = email.split("@")[1] || "";
      if (!domains.map((d) => d.toLowerCase()).includes(emailDomain)) {
        return jsonResponse(
          400,
          { error: `Email domain @${emailDomain} is not in the approved institutional domain list.` },
          corsHeaders,
        );
      }
    }

    // Check existing profile or pending invitation
    const [{ data: existingProfile }, { data: existingPending }] = await Promise.all([
      adminClient.from("profiles").select("id").eq("email", email).maybeSingle(),
      adminClient
        .from("student_invitations")
        .select("id")
        .eq("email", email)
        .eq("status", "pending")
        .maybeSingle(),
    ]);

    if (existingProfile) {
      return jsonResponse(409, { error: "A student account with this email already exists." }, corsHeaders);
    }
    if (existingPending) {
      return jsonResponse(409, { error: "A pending invitation already exists for this email." }, corsHeaders);
    }

    const { data: invite, error: inviteInsertErr } = await adminClient
      .from("student_invitations")
      .insert({
        email,
        full_name: fullName,
        student_id: studentId,
        academic_program: program,
        academic_year: year,
        invited_by: callerProfile.id,
      })
      .select(
        "id, email, full_name, student_id, academic_program, academic_year, status, expires_at, invited_by, accepted_at, created_at",
      )
      .single();

    if (inviteInsertErr || !invite) {
      return jsonResponse(400, { error: "Unable to create invitation record." }, corsHeaders);
    }

    const { error: authInviteErr } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: {
        full_name: fullName,
        student_id: studentId,
        academic_program: program,
        academic_year: year,
      },
    });

    if (authInviteErr) {
      await adminClient.from("student_invitations").delete().eq("id", invite.id);
      return jsonResponse(400, { error: "Failed to dispatch invitation email." }, corsHeaders);
    }

    await adminClient.from("admin_audit_logs").insert({
      actor_id: callerProfile.id,
      action: "invite_student",
      entity_type: "student_invitation",
      entity_id: invite.id,
      summary: `Invited ${fullName} (${email}) to ${year}`,
    });

    return jsonResponse(
      201,
      {
        invitation: {
          ...invite,
          invite_token: "", // Never return secret token over network
        },
      },
      corsHeaders,
    );
  } catch {
    return jsonResponse(500, { error: "Internal server error." }, corsHeaders);
  }
});
