/**
 * Pure input helpers for the invitation and sign-in forms: code and email
 * normalisation, format checks and friendly error wording. No dependencies.
 */

/**
 * Normalises whatever a member typed or pasted into the stored invite form.
 *
 * @param raw - Text such as `kpt-1a2b3-c4d5e` or `KPT 1A2B3 C4D5E`.
 * @returns Upper-case letters and digits only, e.g. `KPT1A2B3C4D5E`.
 * @remarks Mirrors the normalisation inside `check_invite` and the sign-up trigger
 * in the SQL migration, so the browser and the database always agree.
 */
export function normalizeInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Cheap format check that spares a network round trip for obvious typos.
 *
 * @param raw - Raw text from the invite field.
 * @returns True when the normalised code has a plausible length.
 * @remarks This is not security: the database decides whether a code is real.
 */
export function looksLikeInviteCode(raw: string): boolean {
  return /^[A-Z0-9]{8,32}$/.test(normalizeInviteCode(raw));
}

/**
 * Lenient email check for form feedback.
 *
 * @param raw - Raw text from the email field.
 * @returns True when the trimmed text looks like `name@domain.tld`.
 * @remarks Deliberately simple; the mail provider is the real validator.
 */
export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw.trim());
}

/**
 * Strips spaces from a one-time code so pasted values like `123 456` work.
 *
 * @param raw - Raw text from the code field.
 * @returns The digits only.
 */
export function cleanOtp(raw: string): string {
  return raw.replace(/\D/g, '');
}

/**
 * Checks the shape of an emailed one-time code.
 *
 * @param raw - Raw text from the code field.
 * @returns True for 6 to 8 digits.
 * @remarks Supabase sends 6 digits by default and can be configured up to 8.
 */
export function isValidOtp(raw: string): boolean {
  return /^\d{6,8}$/.test(cleanOtp(raw));
}

/**
 * Turns a raw auth or database error message into calm, non-technical wording.
 *
 * @param raw - The error message returned by Supabase.
 * @returns Copy suitable to show a non-technical member.
 * @remarks The sign-up trigger rejects strangers, which GoTrue surfaces as
 * "Database error saving new user". Rate-limit and expired-code errors get their
 * own gentle phrasing; anything unknown falls back to a generic retry message.
 */
export function friendlyAuthMessage(raw: string): string {
  const text = raw.toLowerCase();
  if (text.includes('database error saving new user') || text.includes('kapaat_invite')) {
    return 'That invitation is not valid for this email. Please check the code and try again.';
  }
  if (text.includes('kapaat_atelier_full')) {
    return 'This atelier has reached its circle of members for now.';
  }
  if (text.includes('rate limit') || text.includes('too many') || text.includes('seconds')) {
    return 'Please wait a minute before asking for another code.';
  }
  if (text.includes('expired') || text.includes('invalid') || text.includes('token')) {
    return 'That code did not work. It may have expired, so please request a new one.';
  }
  if (text.includes('signups not allowed') || text.includes('user not found')) {
    return 'We could not find a member with that email. Use your invitation to join instead.';
  }
  if (text.includes('fetch') || text.includes('network')) {
    return 'We could not reach your atelier. Please check your connection and try again.';
  }
  return 'Something did not go through. Please try again in a moment.';
}
