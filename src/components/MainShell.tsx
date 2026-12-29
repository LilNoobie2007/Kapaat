/**
 * The signed-in, onboarded app: gates access behind required device permissions, then
 * renders the active tab above the persistent dock with swipe navigation, Supabase
 * notifications, and the interactive cross-tab Atelier Tour.
 */
import { useEffect, useMemo, useState } from 'react';
import { useCloset } from '../hooks/useCloset';
import { useHashTab } from '../hooks/useHashTab';
import { useImportQueue } from '../hooks/useImportQueue';
import { useNotifications } from '../hooks/useNotifications';
import { usePermissions } from '../hooks/usePermissions';
import { useStudioPreload } from '../hooks/useStudioStatus';
import { useTabSwipe } from '../hooks/useSwipe';
import { useWeather } from '../hooks/useWeather';
import { useWearLog } from '../hooks/useWearLog';
import { haptic } from '../lib/haptics';
import { tourStepsFor } from '../lib/tourSteps';
import type { Theme } from '../hooks/useTheme';
import type { Profile } from '../types/profile';
import { ClosetView } from '../views/ClosetView';
import { ProfileView } from '../views/ProfileView';
import { StudioView } from '../views/StudioView';
import { TodayView } from '../views/TodayView';
import { TripsView } from '../views/TripsView';
import { AtelierTour, hasCompletedTour, markTourCompleted, type TourMode } from './AtelierTour';
import { BottomDock } from './BottomDock';
import { InstallBanner } from './InstallBanner';
import { NotificationSheet } from './NotificationSheet';
import { PermissionGate } from './PermissionGate';

/**
 * Main application shell.
 *
 * @param props - Component props.
 * @param props.profile - The signed-in member.
 * @param props.theme - Appearance in use.
 * @param props.onThemeChange - Called when the member picks another appearance.
 * @param props.onSignOut - Called when the member signs out.
 * @returns The permission gate while locked, or the active view above the dock.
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
  const permissions = usePermissions(profile.id);
  const tab = useHashTab();
  const closet = useCloset();
  const queue = useImportQueue(profile.id, closet.add);
  const weather = useWeather();
  const wearLog = useWearLog(profile.id);
  const notifications = useNotifications(
    profile,
    closet.garments,
    closet.status === 'ready',
    weather,
    wearLog.rows,
  );
  const [lockedId, setLockedId] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [tourMode, setTourMode] = useState<TourMode>('idle');
  const [tourStep, setTourStep] = useState(0);
  const [tourChecked, setTourChecked] = useState(false);
  const steps = useMemo(() => tourStepsFor(profile.tone), [profile.tone]);

  useStudioPreload();
  useTabSwipe(tab, permissions.locked || tourMode !== 'idle' || notesOpen);

  // Offer the interactive tour automatically the first time permissions are cleared.
  useEffect(() => {
    if (permissions.locked || tourChecked) return;
    setTourChecked(true);
    if (!hasCompletedTour()) {
      setTourMode('invite');
    }
  }, [permissions.locked, tourChecked]);

  // Move the app automatically across tabs as the member advances the tour.
  useEffect(() => {
    if (tourMode !== 'active') return;
    const step = steps[tourStep];
    if (!step) return;
    if (window.location.hash !== `#${step.tab}`) {
      window.location.hash = `#${step.tab}`;
    }
  }, [tourMode, tourStep, steps]);

  const startTour = (): void => {
    haptic(10);
    setNotesOpen(false);
    setTourStep(0);
    setTourMode('active');
    const first = steps[0];
    if (first) window.location.hash = `#${first.tab}`;
  };

  const finishTour = (): void => {
    haptic(10);
    markTourCompleted();
    setTourMode('idle');
    setTourStep(0);
  };

  const nextTourStep = (): void => {
    haptic(8);
    if (tourStep >= steps.length - 1) {
      finishTour();
    } else {
      setTourStep((n) => n + 1);
    }
  };

  const prevTourStep = (): void => {
    haptic(6);
    setTourStep((n) => Math.max(0, n - 1));
  };

  const stylePiece = (id: string): void => {
    haptic(10);
    setLockedId(id);
    window.location.hash = '#today';
  };

  if (permissions.locked) {
    return <PermissionGate permissions={permissions} onSignOut={onSignOut} />;
  }

  const activeStep = tourMode === 'active' ? steps[tourStep] : undefined;
  const forcedClosetMode = activeStep?.tab === 'closet' ? (activeStep.closetMode ?? null) : null;

  return (
    <>
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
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
            unreadCount={notifications.unreadCount}
            onOpenNotifications={() => setNotesOpen(true)}
          />
        )}
        {tab === 'closet' && (
          <ClosetView
            closet={closet}
            onStylePiece={stylePiece}
            wearRows={wearLog.rows}
            forcedMode={forcedClosetMode}
          />
        )}
        {tab === 'studio' && <StudioView queue={queue} />}
        {tab === 'trips' && <TripsView userId={profile.id} closet={closet} tone={profile.tone} />}
        {tab === 'profile' && (
          <ProfileView
            profile={profile}
            theme={theme}
            onThemeChange={onThemeChange}
            onSignOut={onSignOut}
            onReplayTour={startTour}
            onOpenNotifications={() => setNotesOpen(true)}
            unreadCount={notifications.unreadCount}
          />
        )}
      </main>

      <BottomDock active={tab} />

      <NotificationSheet
        open={notesOpen}
        notifications={notifications}
        onClose={() => setNotesOpen(false)}
      />

      <AtelierTour
        mode={tourMode}
        tone={profile.tone}
        steps={steps}
        stepIndex={tourStep}
        onStart={startTour}
        onSkip={finishTour}
        onBack={prevTourStep}
        onNext={nextTourStep}
      />
    </>
  );
}