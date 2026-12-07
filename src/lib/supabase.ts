import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || "";
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || "";

export function evaluatePortalEnv(env: {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  isDev?: boolean;
  mode?: string;
  enableLocalPreview?: string;
}) {
  const url = (env.supabaseUrl || "").trim();
  const key = (env.supabaseAnonKey || "").trim();
  const configured = Boolean(
    url && key && url.startsWith("https://") && !url.includes("your-project-ref"),
  );
  const previewAllowed =
    !configured && Boolean(env.isDev || env.mode === "test" || env.enableLocalPreview === "true");
  const misconfiguredProd = !configured && !previewAllowed;

  return {
    isSupabaseConfigured: configured,
    isLocalPreviewAllowed: previewAllowed,
    isMisconfiguredProduction: misconfiguredProd,
  };
}

const evaluated = evaluatePortalEnv({
  supabaseUrl,
  supabaseAnonKey,
  isDev: import.meta.env.DEV,
  mode: import.meta.env.MODE,
  enableLocalPreview:
    (import.meta.env.VITE_ENABLE_LOCAL_PREVIEW as string | undefined) || "true",
});

export const isSupabaseConfigured = evaluated.isSupabaseConfigured;
export const isLocalPreviewAllowed = evaluated.isLocalPreviewAllowed;
export const isMisconfiguredProduction = evaluated.isMisconfiguredProduction;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
