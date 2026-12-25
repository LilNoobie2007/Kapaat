/**
 * Invite-gated, passwordless sign-in and profile persistence.
 * Depends on the typed Supabase client, the profile types and the input helpers.
 */
import type { Profile } from '../types/profile';
import { cleanOtp, friendlyAuthMessage, normalizeInviteCode } from './inviteCode';
import { supabase } from './supabase';

/**
 * Result of an auth or profile operation.
 *
 * @remarks `message` is already friendly copy, safe to show to a member as-is.
 */
export type Outcome<T = undefined> = { ok: true; value: T } | { ok: false; message: string };

const NOT_OPEN = 'This atelier is not open yet. Please check back shortly.';
const NO_ACCESS =
  'That invitation is not valid for this email, or the atelier is full. Please check the code.';

/**
 * Starts sign-up: verifies the invitation, then emails a one-time code.
 *
 * @param email - The address the member wants to use.
 * @param inviteCode - The code Kevin gave them, in any casing or spacing.
 * @returns Success once the email is on its way, otherwise a friendly message.
 * @remarks The `check_invite` RPC runs first so a wrong code is reported before any
 * email is sent. The code also rides along as sign-up metadata, where the database
 * trigger re-verifies it; that server-side check is the real gate.
 */
export async function requestSignupCode(email: string, inviteCode: string): Promise<Outcome> {
  if (!supabase) return { ok: false, message: NOT_OPEN };
  const code = normalizeInviteCode(inviteCode);
  const address = email.trim().toLowerCase();

  const check = await supabase.rpc('check_invite', { p_code: code, p_email: address });
  if (check.error) return { ok: false, message: friendlyAuthMessage(check.error.message) };
  if (check.data !== true) return { ok: false, message: NO_ACCESS };

  const { error } = await supabase.auth.signInWithOtp({
    email: address,
    options: { shouldCreateUser: true, data: { invite_code: code } },
  });
  return error ? { ok: false, message: friendlyAuthMessage(error.message) } : { ok: true, value: undefined };
}

/**
 * Emails a sign-in code to an existing member.
 *
 * @param email - The member's address.
 * @returns Success once the email is on its way, otherwise a friendly message.
 * @remarks `shouldCreateUser: false` guarantees this path can never create an account.
 */
export async function requestSigninCode(email: string): Promise<Outcome> {
  if (!supabase) return { ok: false, message: NOT_OPEN };
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { shouldCreateUser: false },
  });
  return error ? { ok: false, message: friendlyAuthMessage(error.message) } : { ok: true, value: undefined };
}

/**
 * Completes sign-up or sign-in with the emailed code.
 *
 * @param email - The address the code was sent to.
 * @param code - The code the member typed; spaces are ignored.
 * @returns Success once a session exists, otherwise a friendly message.
 */
export async function verifyEmailCode(email: string, code: string): Promise<Outcome> {
  if (!supabase) return { ok: false, message: NOT_OPEN };
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: cleanOtp(code),
    type: 'email',
  });
  return error ? { ok: false, message: friendlyAuthMessage(error.message) } : { ok: true, value: undefined };
}

/**
 * Loads a member's profile.
 *
 * @param userId - The signed-in user's id.
 * @returns The profile, or `null` when it could not be loaded.
 * @remarks Row level security means this can only ever return the caller's own row.
 */
export async function fetchProfile(userId: string): Promise<Profile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  return error ? null : data;
}

/**
 * Saves the editable parts of a profile.
 *
 * @param userId - The signed-in user's id.
 * @param patch - Any of the four columns members may change.
 * @returns The updated profile, or a friendly message.
 * @remarks The database grants UPDATE on only these four columns, so `is_admin`
 * cannot be set from the browser even by a hand-built request.
 */
export async function saveProfile(
  userId: string,
  patch: Partial<Pick<Profile, 'display_name' | 'nickname' | 'tone' | 'onboarded_at'>>,
): Promise<Outcome<Profile>> {
  if (!supabase) return { ok: false, message: NOT_OPEN };
  const { data, error } = await supabase.from('profiles').update(patch).eq('id', userId).select().single();
  if (error || !data) return { ok: false, message: 'We could not save that just now. Please try again.' };
  return { ok: true, value: data };
}

/**
 * Signs the member out of this device.
 *
 * @returns Resolves when the session has been cleared.
 */
export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}
