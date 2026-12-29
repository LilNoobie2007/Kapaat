/**
 * PWA installation prompt state for Android/Chrome native install dialogs and iOS
 * Safari "Add to Home Screen" guidance. Depends only on React and browser APIs.
 */
import { useCallback, useEffect, useState } from 'react';

const DISMISSED_KEY = 'kapaat.install.dismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Public state returned by {@link useInstallPrompt}. */
export interface InstallPromptState {
  /** True when the install card should be shown to the member. */
  visible: boolean;
  /** True when the browser exposed a native 1-tap install prompt. */
  canPrompt: boolean;
  /** True on iOS browsers where members install via the Share sheet. */
  isIos: boolean;
  /** Triggers the native browser install dialog when available. */
  install: () => Promise<void>;
  /** Hides the install card on this device. */
  dismiss: () => void;
}

/** True when the app is already running as an installed standalone PWA. */
function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

/** True on iPhone or iPad browsers that do not fire `beforeinstallprompt`. */
function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/** Reads whether the member previously dismissed the install card. */
function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Tracks whether Kapaat can be installed onto the device's home screen.
 *
 * @returns Visibility flags plus `install` and `dismiss` callbacks.
 * @remarks Disappears permanently once opened in standalone mode or dismissed.
 */
export function useInstallPrompt(): InstallPromptState {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());
  const [dismissed, setDismissed] = useState<boolean>(() => wasDismissed());
  const isIos = !installed && isIosDevice();

  useEffect(() => {
    if (installed) return;

    const onPrompt = (event: Event): void => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };

    const onInstalled = (): void => {
      setDeferred(null);
      setInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [installed]);

  const dismiss = useCallback((): void => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Private browsing may block storage; hiding in memory is enough.
    }
  }, []);

  const install = useCallback(async (): Promise<void> => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    if (choice.outcome === 'accepted') setInstalled(true);
  }, [deferred]);

  const canPrompt = deferred !== null;
  const visible = !installed && !dismissed && (canPrompt || isIos);
  return { visible, canPrompt, isIos, install, dismiss };
}