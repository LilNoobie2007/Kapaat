/**
 * Resolves who is signed in and how far through onboarding they are.
 * Depends on React, the Supabase client and the auth helpers.
 */
import { useCallback, useEffect, useState } from 'react';
import { fetchProfile } from '../lib/auth';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types/profile';

/**
 * Everything the app shell needs to choose a screen.
 *
 * @remarks `unconfigured` means the `.env` values are missing; `unreachable` means a
 * signed-in member's profile could not be loaded (usually a network problem).
 */
export type AtelierSession =
  | { status: 'loading' | 'unconfigured' | 'unreachable' | 'signed-out' }
  | { status: 'onboarding' | 'ready'; profile: Profile };

/**
 * Tracks the Supabase session and the member's profile.
 *
 * @returns The current session state, a setter for freshly saved profiles and a
 * retry function for the `unreachable` state.
 * @remarks Profile loading is a separate effect keyed on the user id, because
 * calling Supabase from inside `onAuthStateChange` can deadlock the auth client.
 * Token refreshes keep the same id, so they do not trigger a reload.
 */
export function useAtelierSession(): {
  session: AtelierSession;
  setProfile: (profile: Profile) => void;
  retry: () => void;
} {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setUserId(next?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (userId === undefined) return;
    if (userId === null) {
      setProfile(null);
      return;
    }
    // Ignore a slow response once the member has changed or the screen has closed.
    let current = true;
    setProfile(undefined);
    void fetchProfile(userId).then((loaded) => {
      if (current) setProfile(loaded);
    });
    return () => {
      current = false;
    };
  }, [userId, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  let session: AtelierSession;
  if (!supabase) session = { status: 'unconfigured' };
  else if (userId === undefined) session = { status: 'loading' };
  else if (userId === null) session = { status: 'signed-out' };
  else if (profile === undefined) session = { status: 'loading' };
  else if (profile === null) session = { status: 'unreachable' };
  else session = { status: profile.onboarded_at ? 'ready' : 'onboarding', profile };

  return { session, setProfile, retry };
}
