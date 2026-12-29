/**
 * Profile tab: member card, appearance choice, guided tour & alerts, closet backup,
 * sign-out and attribution.
 * Depends on ViewHeader, CopyrightFooter, the backup module, the theme type and the profile type.
 */
import { useState } from 'react';
import { CopyrightFooter } from '../components/CopyrightFooter';
import { ViewHeader } from '../components/ViewHeader';
import { exportClosetBackup } from '../lib/backup';
import type { Theme } from '../hooks/useTheme';
import type { Profile } from '../types/profile';

const APPEARANCES: ReadonlyArray<{ id: Theme; label: string; note: string }> = [
  { id: 'daylight', label: 'Daylight', note: 'Warm alabaster and ivory' },
  { id: 'velvet', label: 'Velvet Atelier', note: 'Warm charcoal and champagne' },
];

/**
 * The wearer's own corner.
 *
 * @param props - Component props.
 * @param props.profile - The signed-in member.
 * @param props.theme - Appearance in use.
 * @param props.onThemeChange - Called with the newly chosen appearance.
 * @param props.onSignOut - Called when the member taps Sign out.
 * @param props.onReplayTour - Optional callback to start the guided cross-tab tour again.
 * @param props.onOpenNotifications - Optional callback to open the Atelier Notes sheet.
 * @param props.unreadCount - Unread atelier notifications count.
 * @returns Masthead, member card, appearance picker, tour, backup, sign-out and the footer.
 */
export function ProfileView({
  profile,
  theme,
  onThemeChange,
  onSignOut,
  onReplayTour,
  onOpenNotifications,
  unreadCount = 0,
}: {
  profile: Profile;
  theme: Theme;
  onThemeChange: (next: Theme) => void;
  onSignOut: () => void;
  onReplayTour?: () => void;
  onOpenNotifications?: () => void;
  unreadCount?: number;
}) {
  const [backup, setBackup] = useState<{ busy: boolean; message: string }>({ busy: false, message: '' });

  const runBackup = async (): Promise<void> => {
    setBackup({ busy: true, message: '' });
    const outcome = await exportClosetBackup(profile);
    setBackup({
      busy: false,
      message: outcome.ok
        ? `Saved ${outcome.value} ${outcome.value === 1 ? 'piece' : 'pieces'} to your phone.`
        : outcome.message,
    });
  };

  return (
    <>
      <ViewHeader eyebrow="Made around you" title="Profile" />
      <section className="mb-4 rounded-3xl border border-stone bg-card px-6 py-5">
        <p className="font-serif text-2xl tracking-wide">{profile.display_name}</p>
        <p className="text-xs text-muted">Member of this private atelier</p>
      </section>

      <div data-tour="profile-controls">
        <fieldset className="rounded-3xl border border-stone bg-card px-6 pb-3">
          <legend className="sr-only">Appearance</legend>
          <p aria-hidden="true" className="pt-5 font-serif text-2xl tracking-wide">
            Appearance
          </p>
          {APPEARANCES.map((option) => (
            <label
              key={option.id}
              className="flex min-h-16 items-center justify-between gap-4 border-b border-stone last:border-b-0"
            >
              <span>
                <span className="block text-sm font-medium">{option.label}</span>
                <span className="block text-xs text-muted">{option.note}</span>
              </span>
              <input
                type="radio"
                name="appearance"
                className="size-5 accent-terracotta"
                checked={theme === option.id}
                onChange={() => onThemeChange(option.id)}
              />
            </label>
          ))}
        </fieldset>

        {(onReplayTour || onOpenNotifications) && (
          <section className="mt-4 rounded-3xl border border-stone bg-card px-6 py-5">
            <p className="font-serif text-2xl tracking-wide">Atelier Guide &amp; Notes</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Revisit the interactive walkthrough or open your latest wardrobe alerts.
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              {onOpenNotifications && (
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-stone bg-canvas text-sm font-medium tracking-wide"
                >
                  <span>Atelier Notes</span>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-terracotta px-2 py-0.5 text-[0.65rem] text-canvas">
                      {unreadCount}
                    </span>
                  )}
                </button>
              )}
              {onReplayTour && (
                <button
                  type="button"
                  onClick={onReplayTour}
                  className="min-h-11 w-full rounded-full border border-ink text-sm font-medium tracking-wide"
                >
                  Replay atelier tour
                </button>
              )}
            </div>
          </section>
        )}

        <section className="mt-4 rounded-3xl border border-stone bg-card px-6 py-5">
          <p className="font-serif text-2xl tracking-wide">Closet backup</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            One file with every piece, outfit and wear record. Photographs stay in your atelier.
          </p>
          <button
            type="button"
            onClick={() => void runBackup()}
            disabled={backup.busy}
            className="mt-4 min-h-12 w-full rounded-full border border-ink text-sm font-medium tracking-wide disabled:opacity-60"
          >
            {backup.busy ? 'Gathering your closet…' : 'Save a backup'}
          </button>
          {backup.message && (
            <p role="status" className="mt-3 text-sm text-muted">
              {backup.message}
            </p>
          )}
        </section>
      </div>

      <button
        type="button"
        onClick={onSignOut}
        className="mt-6 min-h-12 w-full rounded-full border border-ink text-sm font-medium tracking-wide"
      >
        Sign out
      </button>
      <CopyrightFooter />
    </>
  );
}