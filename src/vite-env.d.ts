/**
 * Ambient type declarations for Vite's client-side features and Kapaat's env variables.
 * Depends only on the types shipped with Vite.
 */
/// <reference types="vite/client" />

/**
 * Environment variables Kapaat reads at build time (see `.env.example`).
 *
 * @remarks Both are optional in the type so the app can detect a missing `.env`
 * and show a calm "not open yet" screen instead of crashing.
 */
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
