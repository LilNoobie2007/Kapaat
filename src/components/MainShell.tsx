/**
 * The signed-in, onboarded app: active tab above the persistent dock. Owns state that
 * must outlive tab changes (the closet and the Studio import queue) and starts the quiet model
 * preload. Also holds the weather, wear history and Style This Piece choice so they
 * outlive tab changes. Depends on the tab hook, queue hooks, dock, install banner and the five views.
 */
import { useState } from 'react';
import { useCloset } from '../hooks/useCloset';
import { useHashTab } from '../hooks/useHashTab';
import { useImportQueue } from '../hooks/useImportQueue';
import { useWeather } from '../hooks/useWeather';
import { useWearLog } from '../hooks/useWearLog';
import { haptic } from '../lib/haptics';
import { useStudioPreload } from '../hooks/useStudioStatus';
import type { Theme } from '../hooks/useTheme';
import type { Profile } from '../types/profile';
import { ClosetView } from '../views/ClosetView';
import { ProfileView } from '../views/ProfileView';
import { StudioView } from '../views/StudioView';
import { TodayView } from '../views/TodayView';
import { TripsView } from '../views/TripsView';
import { BottomDock } from './BottomDock';
import { InstallBanner } from './InstallBanner';

/**
 * Main application shell.
 *
 * @param props - Component props.
 * @param props.profile - The signed-in member.
 * @param props.theme - Appearance in use.
 * @param props.onThemeChange - Called when the member picks another appearance.
 * @param props.onSignOut - Called when the member signs out.
 * @returns The current view above the dock.
 * @remarks Bottom padding equals the dock height plus the safe area, so the footer is
 * never hidden behind the dock. The queue lives here, not in StudioView, so a batch keeps
 * processing while the member browses elsewhere.
 */
export function MainShell({
  profile,
  theme,
  onThemeChange,
  onSignOut,
}: {
  profile: Profile;
  theme: Theme;
  onThemeChange: (next: Theme) => void;
  onSignOut: () => void;
}) {
  const tab = useHashTab();
  const closet = useCloset();
  const queue = useImportQueue(profile.id, closet.add);
  const weather = useWeather();
  const wearLog = useWearLog(profile.id);
  const [lockedId, setLockedId] = useState<string | null>(null);
  useStudioPreload();

  const stylePiece = (id: string): void => {
    haptic(10);
    setLockedId(id);
    window.location.hash = '#today';
  };

  return (
    <>
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pb-[calc(4rem+env(safe-area-inset-bottom))]">
        <InstallBanner />
        {tab === 'today' && (
          <TodayView
            profile={profile}
            closet={closet}
            weather={weather}
            wearLog={wearLog}
            lockedId={lockedId}
            onClearLock={() => setLockedId(null)}
            onStylePiece={stylePiece}
          />
        )}
        {tab === 'closet' && <ClosetView closet={closet} onStylePiece={stylePiece} wearRows={wearLog.rows} />}
        {tab === 'studio' && <StudioView queue={queue} />}
        {tab === 'trips' && <TripsView userId={profile.id} closet={closet} tone={profile.tone} />}
        {tab === 'profile' && (
          <ProfileView profile={profile} theme={theme} onThemeChange={onThemeChange} onSignOut={onSignOut} />
        )}
      </main>
      <BottomDock active={tab} />
    </>
  );
}