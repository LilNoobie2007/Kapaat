/**
 * Live "is the phone online" flag. Depends on React and the browser's online/offline events.
 */
import { useSyncExternalStore } from 'react';

function subscribe(notify: () => void): () => void {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
}

/**
 * Tracks connectivity.
 *
 * @returns `true` while the browser reports a connection.
 * @remarks `navigator.onLine` can say "online" on a captive or dead Wi-Fi, so it is only a
 * hint: it reliably detects airplane mode and lost signal, which is what the banner is for.
 * Network calls elsewhere still handle their own failures.
 */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}
