/**
 * Full-screen Atelier Setup gate requiring Camera and Notification permissions before
 * unlocking Kapaat, with optional GPS Location for live local weather.
 */
import type { PermissionsState } from '../hooks/usePermissions';

/** Status pill shown on each permission card. */
function Badge({ label, tone }: { label: string; tone: 'ready' | 'required' | 'blocked' | 'optional' }) {
  const styles =
    tone === 'ready'
      ? 'border-forest/40 bg-forest/10 text-forest'
      : tone === 'blocked'
        ? 'border-terracotta/50 bg-terracotta/10 text-terracotta'
        : tone === 'required'
          ? 'border-brass/50 bg-brass/10 text-brass'
          : 'border-stone bg-canvas text-muted';

  return (
    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[0.65rem] font-medium tracking-[0.14em] uppercase ${styles}`}>
      {label}
    </span>
  );
}

/**
 * Mandatory first-launch and continuous permissions screen.
 *
 * @param props - Component props.
 * @param props.permissions - Live permission state and request handlers.
 * @param props.onSignOut - Allows switching accounts if needed.
 * @returns The locked setup screen until Camera and Notifications are granted.
 */
export function PermissionGate({
  permissions,
  onSignOut,
}: {
  permissions: PermissionsState;
  onSignOut: () => void;
}) {
  const cameraReady = permissions.camera === 'granted' || permissions.camera === 'no-hardware';
  const cameraBlocked = permissions.camera === 'denied';
  const notifReady = permissions.notifications === 'granted';
  const notifBlocked =
    permissions.notifications === 'denied' ||
    permissions.notifications === 'ios-install-required' ||
    permissions.notifications === 'unsupported';
  const locationReady = permissions.location === 'granted';

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-6 pt-[calc(env(safe-area-inset-top)+2.25rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      <p className="text-xs font-medium tracking-[0.2em] text-muted uppercase">Atelier Access</p>
      <h1 className="mt-2 font-serif text-4xl font-medium tracking-wide">Prepare your device</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Kapaat needs Camera and Notification access to open your atelier. Location is optional and tunes weather to your sky.
      </p>

      <div className="mt-7 space-y-4">
        {/* Camera (Required) */}
        <section className="rounded-3xl border border-stone bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-medium">Camera</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Capture garments cleanly in the private on-device Studio. Photos are processed locally on your device.
              </p>
            </div>
            <Badge
              label={
                permissions.camera === 'granted'
                  ? 'Allowed'
                  : permissions.camera === 'no-hardware'
                    ? 'Desktop'
                    : cameraBlocked
                      ? 'Denied'
                      : 'Required'
              }
              tone={cameraReady ? 'ready' : cameraBlocked ? 'blocked' : 'required'}
            />
          </div>

          {permissions.camera === 'no-hardware' && (
            <p className="mt-3 text-xs text-muted">
              No camera hardware detected on this device. You can still upload garment photos from files.
            </p>
          )}

          {cameraBlocked && (
            <p role="alert" className="mt-3 rounded-2xl border border-terracotta/40 bg-canvas px-4 py-3 text-xs leading-relaxed text-terracotta">
              Camera access is blocked. Kapaat cannot open without it — enable Camera for this site in your browser or phone Settings, then tap Check again.
            </p>
          )}

          {!cameraReady && (
            <button
              type="button"
              onClick={() => void permissions.requestCamera()}
              className="mt-4 min-h-11 w-full rounded-full border border-ink text-sm font-medium tracking-wide"
            >
              {cameraBlocked ? 'Retry camera access' : 'Allow camera'}
            </button>
          )}
        </section>

        {/* Notifications (Required) */}
        <section className="rounded-3xl border border-stone bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-medium">Notifications</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Receive curated look notes, rain protection alerts, laundry reminders, and wardrobe nudges.
              </p>
            </div>
            <Badge
              label={
                notifReady
                  ? 'Allowed'
                  : permissions.notifications === 'ios-install-required'
                    ? 'Install First'
                    : notifBlocked
                      ? 'Blocked'
                      : 'Required'
              }
              tone={notifReady ? 'ready' : notifBlocked ? 'blocked' : 'required'}
            />
          </div>

          {permissions.notifications === 'ios-install-required' && (
            <div role="alert" className="mt-3 rounded-2xl border border-brass/50 bg-canvas px-4 py-3 text-xs leading-relaxed">
              <p className="font-medium text-ink">Install Kapaat on your iPhone first</p>
              <p className="mt-1 text-muted">
                Apple Safari requires apps to be added to your Home Screen before enabling notifications. Tap the Share button, choose <strong className="font-medium text-ink">Add to Home Screen</strong>, then open Kapaat from your Home Screen.
              </p>
            </div>
          )}

          {permissions.notifications === 'denied' && (
            <p role="alert" className="mt-3 rounded-2xl border border-terracotta/40 bg-canvas px-4 py-3 text-xs leading-relaxed text-terracotta">
              Notifications are blocked. Kapaat requires notification access to continue — enable Notifications for this site in your browser or phone Settings, then tap Check again.
            </p>
          )}

          {permissions.notifications === 'unsupported' && (
            <p role="alert" className="mt-3 rounded-2xl border border-terracotta/40 bg-canvas px-4 py-3 text-xs leading-relaxed text-terracotta">
              This browser does not support Notifications. Please open Kapaat in Chrome, Edge, or installed iOS Safari.
            </p>
          )}

          {!notifReady && permissions.notifications !== 'ios-install-required' && permissions.notifications !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void permissions.requestNotifications()}
              className="mt-4 min-h-11 w-full rounded-full border border-ink text-sm font-medium tracking-wide"
            >
              {permissions.notifications === 'denied' ? 'Retry notifications' : 'Allow notifications'}
            </button>
          )}
        </section>

        {/* Location (Optional) */}
        <section className="rounded-3xl border border-stone bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-medium">Location</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Tunes live temperature, humidity, and rain forecasts to where you are. Defaults to Mumbai if skipped.
              </p>
            </div>
            <Badge
              label={locationReady ? 'Allowed' : permissions.location === 'denied' ? 'Mumbai Default' : 'Optional'}
              tone={locationReady ? 'ready' : 'optional'}
            />
          </div>

          {!locationReady && (
            <button
              type="button"
              onClick={() => void permissions.requestLocation()}
              className="mt-4 min-h-11 w-full rounded-full border border-stone bg-canvas text-sm font-medium tracking-wide text-ink"
            >
              Share location for weather
            </button>
          )}
        </section>
      </div>

      <div className="mt-7 space-y-3">
        <button
          type="button"
          onClick={permissions.completeSetup}
          disabled={!permissions.canContinue}
          className="min-h-12 w-full rounded-full bg-ink text-sm font-medium tracking-wide text-canvas disabled:opacity-40"
        >
          {permissions.canContinue ? 'Enter your atelier' : 'Allow Camera & Notifications to continue'}
        </button>

        {!permissions.canContinue && (
          <button
            type="button"
            onClick={() => void permissions.recheck()}
            className="min-h-11 w-full rounded-full border border-stone bg-card text-sm font-medium tracking-wide text-ink"
          >
            Check permissions again
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="min-h-11 w-full text-sm text-muted underline underline-offset-4"
        >
          Sign out
        </button>
      </div>
    </main>
  );
}