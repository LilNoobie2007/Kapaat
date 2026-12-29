/**
 * PWA installation prompt state for Android/Chrome native install dialogs, in-app
 * browser detection, and iOS Safari "Add to Home Screen" guidance. Captures
 * `beforeinstallprompt` at module load so it is never missed during auth or gates.
 */
import { useCallback, useEffect, useState } from 'react';

const DISMISSED_KEY = 'kapaat.install.dismissed.v2';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Public state returned by {@link useInstallPrompt}. */
export interface InstallPromptState {
  /** True when the install card should be shown to the visitor. */
  visible: boolean;
  /** True when the browser exposed a native 1-tap install prompt. */
  canPrompt: boolean;
  /** True on iPhone/iPad browsers where members install via the Share sheet. */
  isIos: boolean;
  /** True on Android browsers when showing menu-install guidance as fallback. */
  isAndroid: boolean;
  /** True when opened inside an embedded WebView (e.g. WhatsApp or Instagram). */
  isInAppBrowser: boolean;
  /** Triggers the native browser install dialog when available. */
  install: () => Promise<void>;
  /** Hides the install card on this device. */
  dismiss: () => void;
}

let capturedPrompt: BeforeInstallPromptEvent | null = null;
let capturedInstalled = false;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    capturedPrompt = event as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    capturedPrompt = null;
    capturedInstalled = true;
    notifyListeners();
  });
}

/** True when the app is already running as an installed standalone PWA. */
function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return true;
  if (capturedInstalled) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

function userAgent(): string {
  return typeof navigator === 'undefined' ? '' : navigator.userAgent;
}

function isIosDevice(): boolean {
  return /iphone|ipad|ipod/i.test(userAgent());
}

function isAndroidDevice(): boolean {
  return /android/i.test(userAgent());
}

function isEmbeddedWebView(): boolean {
  return /FBAN|FBAV|Instagram|WhatsApp|Line|Snapchat|Twitter|;\s*wv\)/i.test(userAgent());
}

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
  const [, setTick] = useState(0);
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());
  const [dismissed, setDismissed] = useState<boolean>(() => wasDismissed());

  useEffect(() => {
    const sync = (): void => {
      if (isStandaloneMode()) setInstalled(true);
      setTick((n) => n + 1);
    };
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const dismiss = useCallback((): void => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Private browsing may block storage; hiding in memory is enough.
    }
  }, []);

  const install = useCallback(async (): Promise<void> => {
    const deferred = capturedPrompt;
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    capturedPrompt = null;
    if (choice.outcome === 'accepted') {
      capturedInstalled = true;
      setInstalled(true);
    }
    notifyListeners();
  }, []);

  const canPrompt = capturedPrompt !== null;
  const isIos = !installed && isIosDevice();
  const isAndroid = !installed && isAndroidDevice();
  const isInAppBrowser = !installed && isEmbeddedWebView();
  const visible = !installed && !dismissed && (canPrompt || isIos || isAndroid || isInAppBrowser);

  return { visible, canPrompt, isIos, isAndroid, isInAppBrowser, install, dismiss };
}