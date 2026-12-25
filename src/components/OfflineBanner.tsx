/**
 * Quiet banner shown while the phone is offline. Depends on the online-status hook.
 */
import { useOnlineStatus } from '../hooks/useOnlineStatus';

/**
 * Offline notice.
 *
 * @returns A slim banner pinned under the notch while offline, otherwise nothing.
 * @remarks Reassures first (the closet and cached photos still open), then says what waits.
 * No technical wording, and `role="status"` so screen readers announce it politely.
 */
export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div role="status" className="sticky top-0 z-30 border-b border-brass bg-card px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2 text-center text-sm">
      You are offline. Your closet is still here to browse; weather and saving return with your connection.
    </div>
  );
}
