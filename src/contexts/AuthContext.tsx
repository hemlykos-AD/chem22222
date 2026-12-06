import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  getCurrentPreviewProfile,
  loadPreviewDb,
  savePreviewDb,
  setPreviewSessionUserId,
} from "../lib/api/localPreviewStore";
import {
  isLocalPreviewAllowed,
  isMisconfiguredProduction,
  isSupabaseConfigured,
  supabase,
} from "../lib/supabase";
import type { NotificationPreferences, Profile } from "../lib/types";
import { canPerformAdminAction, isProgramMatchingYear } from "../lib/validation";

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  authError: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isStudent: boolean;
  isPreviewMode: boolean;
  isMisconfiguredProduction: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInPreviewRole: (role: "student" | "admin") => Promise<void>;
  acceptInvitation: (payload: {
    inviteToken: string;
    email: string;
    password: string;
  }) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updatePreferences: (prefs: NotificationPreferences) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const loadSupabaseProfile = useCallback(
    async (userId: string) => {
      if (!supabase) return;
      const reqId = ++requestSeqRef.current;
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
      if (reqId !== requestSeqRef.current) return;

      if (error || !data) {
        setAuthError(
          "Your Chemistry Department profile could not be loaded. Contact your administrator.",
        );
        setProfile(null);
        return;
      }
      const typed = data as Profile;
      if (!typed.is_active) {
        await supabase.auth.signOut();
        queryClient.clear();
        setProfile(null);
        setAuthError(
          "Your account has been deactivated by the Chemistry Department administrator.",
        );
        return;
      }
      setAuthError(null);
      setProfile(typed);
    },
    [queryClient],
  );

  const refreshProfile = useCallback(async () => {
    if (isMisconfiguredProduction) {
      setProfile(null);
      return;
    }
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        await loadSupabaseProfile(data.session.user.id);
      } else {
        setProfile(null);
      }
      return;
    }
    if (!isLocalPreviewAllowed) {
      setProfile(null);
      return;
    }
    const db = loadPreviewDb();
    const current = getCurrentPreviewProfile(db);
    if (current && !current.is_active) {
      setPreviewSessionUserId(null);
      queryClient.clear();
      setProfile(null);
      setAuthError("Your account has been deactivated by the Chemistry Department administrator.");
      return;
    }
    setProfile(current);
  }, [loadSupabaseProfile, queryClient]);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        if (isMisconfiguredProduction) {
          if (active) setProfile(null);
          return;
        }
        if (isSupabaseConfigured && supabase) {
          const { data } = await supabase.auth.getSession();
          if (active && data.session?.user) {
            await loadSupabaseProfile(data.session.user.id);
          }
        } else if (isLocalPreviewAllowed) {
          const db = loadPreviewDb();
          const current = getCurrentPreviewProfile(db);
          if (active) {
            if (current && !current.is_active) {
              setPreviewSessionUserId(null);
              setProfile(null);
            } else {
              setProfile(current);
            }
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void refreshProfile();
      }
    };
    window.addEventListener("focus", onVisibilityOrFocus);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);

    if (isSupabaseConfigured && supabase) {
      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.user) {
          void loadSupabaseProfile(session.user.id);
        } else {
          requestSeqRef.current += 1;
          queryClient.clear();
          setProfile(null);
        }
      });
      return () => {
        active = false;
        window.removeEventListener("focus", onVisibilityOrFocus);
        document.removeEventListener("visibilitychange", onVisibilityOrFocus);
        sub.subscription.unsubscribe();
      };
    }

    return () => {
      active = false;
      window.removeEventListener("focus", onVisibilityOrFocus);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
    };
  }, [loadSupabaseProfile, queryClient, refreshProfile]);

  const signIn = async (email: string, password: string) => {
    setAuthError(null);
    const normalized = email.trim().toLowerCase();

    if (isMisconfiguredProduction) {
      throw new Error("Portal backend is not configured. Contact your administrator.");
    }

    if (isSupabaseConfigured && supabase) {
      queryClient.clear();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalized,
        password,
      });
      if (error || !data.user) {
        throw new Error("Invalid institutional email or password.");
      }
      await loadSupabaseProfile(data.user.id);
      return;
    }

    if (!isLocalPreviewAllowed) {
      throw new Error("Portal backend is not configured.");
    }

    const db = loadPreviewDb();
    const match = db.profiles.find((p) => p.email.toLowerCase() === normalized);
    if (!match || password.length < 6) {
      throw new Error("Invalid institutional email or password.");
    }
    if (!match.is_active) {
      throw new Error("Your account has been deactivated by the department administrator.");
    }
    queryClient.clear();
    setPreviewSessionUserId(match.id);
    setProfile(match);
  };

  const signInPreviewRole = async (role: "student" | "admin") => {
    if (isSupabaseConfigured || !isLocalPreviewAllowed) {
      throw new Error("Preview quick-login is disabled in production mode.");
    }
    setAuthError(null);
    const db = loadPreviewDb();
    const target = db.profiles.find((p) => p.role === role && p.is_active);
    if (!target) {
      throw new Error(`No active ${role} account available in preview store.`);
    }
    queryClient.clear();
    setPreviewSessionUserId(target.id);
    setProfile(target);
  };

  const acceptInvitation = async (payload: {
    inviteToken: string;
    email: string;
    password: string;
  }) => {
    setAuthError(null);
    const normalizedEmail = payload.email.trim().toLowerCase();
    const trimmedToken = payload.inviteToken.trim();

    if (isMisconfiguredProduction) {
      throw new Error("Portal backend is not configured.");
    }

    if (isSupabaseConfigured && supabase) {
      if (trimmedToken.length < 6) {
        throw new Error("Enter the invitation token issued by your department administrator.");
      }
      queryClient.clear();
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: payload.password,
        options: {
          data: {
            invite_token: trimmedToken,
          },
        },
      });
      if (error) {
        throw new Error("Invitation token or email could not be verified.");
      }
      if (data.user && data.session) {
        await loadSupabaseProfile(data.user.id);
      }
      return;
    }

    if (!isLocalPreviewAllowed) {
      throw new Error("Portal backend is not configured.");
    }

    const db = loadPreviewDb();
    const invite = db.invitations.find(
      (i) =>
        i.invite_token === trimmedToken &&
        i.email.toLowerCase() === normalizedEmail &&
        i.status === "pending",
    );
    if (!invite) {
      throw new Error("Invitation token or email is invalid or has already been used.");
    }
    if (new Date(invite.expires_at).getTime() < Date.now()) {
      invite.status = "expired";
      savePreviewDb(db);
      throw new Error(
        "This invitation has expired. Ask your department coordinator for a new invite.",
      );
    }
    if (!isProgramMatchingYear(invite.academic_program, invite.academic_year)) {
      throw new Error("Invitation academic assignment is invalid.");
    }

    const now = new Date().toISOString();
    const newProfile: Profile = {
      id: crypto.randomUUID(),
      full_name: invite.full_name,
      email: normalizedEmail,
      student_id: invite.student_id?.trim() || null,
      academic_program: invite.academic_program,
      academic_year: invite.academic_year,
      role: "student",
      is_active: true,
      notification_preferences: { email_notifications: true, deadline_reminders: true },
      created_at: now,
      updated_at: now,
    };
    invite.status = "accepted";
    invite.accepted_at = now;
    db.profiles.unshift(newProfile);
    savePreviewDb(db);
    queryClient.clear();
    setPreviewSessionUserId(newProfile.id);
    setProfile(newProfile);
  };

  const requestPasswordReset = async (email: string) => {
    const normalized = email.trim().toLowerCase();
    if (!EMAIL_FORMAT_RE.test(normalized)) {
      throw new Error("Enter a valid institutional email address.");
    }

    if (isMisconfiguredProduction) {
      throw new Error("Portal backend is not configured.");
    }

    if (isSupabaseConfigured && supabase) {
      // Do not surface account-existence differences to prevent email enumeration
      await supabase.auth.resetPasswordForEmail(normalized, {
        redirectTo: `${window.location.origin}/login`,
      });
      return;
    }

    // In Local Preview Mode, succeed uniformly without disclosing whether the email is registered
  };

  const signOut = async () => {
    requestSeqRef.current += 1;
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    } else {
      setPreviewSessionUserId(null);
    }
    queryClient.clear();
    setProfile(null);
    setAuthError(null);
  };

  const updatePreferences = async (prefs: NotificationPreferences) => {
    if (!profile) return;
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from("profiles")
        .update({ notification_preferences: prefs })
        .eq("id", profile.id)
        .select()
        .single();
      if (error) throw new Error("Unable to update notification preferences.");
      setProfile(data as Profile);
      return;
    }

    if (!isLocalPreviewAllowed) return;
    const db = loadPreviewDb();
    const idx = db.profiles.findIndex((p) => p.id === profile.id);
    if (idx !== -1) {
      db.profiles[idx] = {
        ...db.profiles[idx],
        notification_preferences: prefs,
        updated_at: new Date().toISOString(),
      };
      savePreviewDb(db);
      setProfile(db.profiles[idx]);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        authError,
        isAuthenticated: Boolean(profile && profile.is_active && !isMisconfiguredProduction),
        isAdmin: canPerformAdminAction(profile) && !isMisconfiguredProduction,
        isStudent: Boolean(
          profile && profile.is_active && profile.role === "student" && !isMisconfiguredProduction,
        ),
        isPreviewMode: isLocalPreviewAllowed,
        isMisconfiguredProduction,
        signIn,
        signInPreviewRole,
        acceptInvitation,
        requestPasswordReset,
        signOut,
        refreshProfile,
        updatePreferences,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>.");
  return ctx;
}
