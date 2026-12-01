import { createClient } from "@supabase/supabase-js";

const environment = import.meta.env || {};
const url = environment.VITE_SUPABASE_URL;
const anonKey = environment.VITE_SUPABASE_ANON_KEY;

export const supabase = url && anonKey
  ? createClient(url, anonKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true
      }
    })
  : null;

export const isSupabaseConfigured = Boolean(supabase);
