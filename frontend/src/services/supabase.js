import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Capture the link type before the SDK consumes the fragment. Never retain the tokens.
function recoveryLink() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  return hash.get("type") === "recovery" && hash.has("access_token") && hash.has("refresh_token");
}
export const isRecoveryLink = recoveryLink();

export async function googleAvailable(signal) {
  if (!supabaseUrl || !supabaseKey || !import.meta.env.VITE_GOOGLE_CLIENT_ID) return false;
  const response = await fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseKey }, signal });
  return response.ok && (await response.json()).external?.google === true;
}

export const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
      realtime: { params: { eventsPerSecond: 5 } },
    })
  : null;

export const requireSupabase = () => {
  if (!supabase) throw new Error("Falta configurar Supabase en frontend/.env.local");
  return supabase;
};
