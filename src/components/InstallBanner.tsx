/**
 * Quiet Luxury install banner inviting browser visitors to add Kapaat to their home
 * screen for a full-screen native app experience. Depends on {@link useInstallPrompt}.
 */
import { useInstallPrompt } from '../hooks/useInstallPrompt';

/**
 * Home-screen installation card.
 *
 * @returns An editorial banner when opened in a browser tab, or `null` once installed or dismissed.
 */
export function InstallBanner() {
  const { visible, canPrompt, isIos, isAndroid, isInAppBrowser, install, dismiss } = useInstallPrompt();
  if (!visible) return null;

  const message = canPrompt
    ? 'Install Kapaat to your home screen for full-screen access, haptics, and lock-screen alerts.'
    : isInAppBrowser
      ? 'You are inside an in-app browser. Tap the menu (⋮ or Share) and choose Open in Chrome or Safari to install Kapaat.'
      : isIos
        ? 'Tap Share in Safari, then choose Add to Home Screen to install Kapaat as an app.'
        : isAndroid
          ? 'Tap the browser menu (⋮) in the top corner and choose Install app or Add to Home screen.'
          : '';

  return (
    <div className="mx-auto max-w-lg px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
      <aside
        aria-label="Install Kapaat"
        className="rounded-3xl border border-stone bg-card px-5 py-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.65rem] font-medium tracking-[0.2em] text-brass uppercase">
              Private Atelier App
            </p>
            <p className="mt-1 font-serif text-xl font-medium tracking-wide">
              Install Kapaat
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{message}</p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss install banner"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {canPrompt ? (
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void install()}
              className="min-h-10 rounded-full bg-ink px-5 text-xs font-medium tracking-wide text-canvas"
            >
              Install app
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="min-h-10 rounded-full px-4 text-xs text-muted"
            >
              Not now
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={dismiss}
            className="mt-3 min-h-10 rounded-full border border-stone px-4 text-xs font-medium tracking-wide"
          >
            Got it
          </button>
        )}
      </aside>
    </div>
  );
}