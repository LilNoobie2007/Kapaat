/**
 * Single typed Supabase client for the whole app.
 * Depends on @supabase/supabase-js, the database types and Vite env variables.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

/** Supabase client bound to Kapaat's schema. */
export type KapaatClient = SupabaseClient<Database>;

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * The shared client, or `null` when the `.env` values are missing.
 *
 * @remarks Callers must handle `null` so a missing `.env` shows a calm screen rather
 * than a crash. The anon key is public by design: every table is protected by
 * row level security, and sign-up is gated by the invite trigger.
 * `detectSessionInUrl` is off because sign-in uses emailed codes, not links.
 */
export const supabase: KapaatClient | null =
  url && anonKey
    ? createClient<Database>(url, anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      })
    : null;

if (!supabase) {
  console.warn('Kapaat: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set. See .env.example.');
}
