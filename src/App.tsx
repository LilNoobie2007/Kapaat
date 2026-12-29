/**
 * Root shell: gates the app behind invite-only onboarding, then hands over to the main
 * shell. Depends on the session and theme hooks, onboarding, install banner, status screens and MainShell.
 */
import { InstallBanner } from './components/InstallBanner';
import { MainShell } from './components/MainShell';
import { OfflineBanner } from './components/OfflineBanner';
import { StatusScreen } from './components/StatusScreen';
import { useAtelierSession } from './hooks/useAtelierSession';
import { useTheme } from './hooks/useTheme';
import { signOut } from './lib/auth';
import { clearImages } from './lib/imageCache';
import { OnboardingView } from './views/OnboardingView';

/**
 * The Kapaat application.
 *
 * @returns The offline banner and install card above a calm status screen, onboarding, or the main app.
 * @remarks The invite gate itself lives in the database; this component only decides
 * which screen to show. Signing out also clears the local image cache so a shared phone
 * never keeps another member's garments.
 */
export function App() {
  return (
    <>
      <OfflineBanner />
      <InstallBanner />
      <Screens />
    </>
  );
}

/**
 * Chooses the screen for the current session.
 *
 * @returns A status screen, onboarding or the main app.
 */
function Screens() {
  const [theme, setTheme] = useTheme();
  const { session, setProfile, retry } = useAtelierSession();

  switch (session.status) {
    case 'loading':
      return <StatusScreen title="Preparing your personal studio…" />;
    case 'unconfigured':
      return (
        <StatusScreen title="The atelier is almost ready">
          {import.meta.env.DEV
            ? 'Copy .env.example to .env, add your Supabase details, then restart the dev server.'
            : 'It is not open just yet. Please check back shortly.'}
        </StatusScreen>
      );
    case 'unreachable':
      return (
        <StatusScreen title="We could not reach your atelier" action="Try again" onAction={retry}>
          Please check your connection.
        </StatusScreen>
      );
    case 'signed-out':
      return <OnboardingView profile={null} onProfile={setProfile} />;
    case 'onboarding':
      return <OnboardingView profile={session.profile} onProfile={setProfile} />;
    case 'ready':
      return (
        <MainShell
          profile={session.profile}
          theme={theme}
          onThemeChange={setTheme}
          onSignOut={() => void signOut().then(clearImages)}
        />
      );
  }
}