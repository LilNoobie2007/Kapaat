/**
 * Mandatory first-launch and continuous permission guard for Camera, Notifications
 * and optional Location. Strictly locks the app whenever Camera or Notifications
 * are denied or not granted.
 */
import { useCallback, useEffect, useState } from 'react';
import { requestCurrentPlace } from '../lib/location';
import { subscribeWebPush } from '../lib/notifications';

const CAMERA_GRANTED_KEY = 'kapaat.perm.camera.v1';
const SETUP_DONE_KEY = 'kapaat.perm.setup.v1';

/** Camera access status. */
export type CameraStatus = 'checking' | 'prompt' | 'granted' | 'denied' | 'no-hardware';

/** Notification access status. */
export type NotificationPermStatus =
  | 'checking'
  | 'prompt'
  | 'granted'
  | 'denied'
  | 'ios-install-required'
  | 'unsupported';

/** Optional location access status. */
export type LocationStatus = 'prompt' | 'granted' | 'denied' | 'skipped';

/** Public state and actions returned by {@link usePermissions}. */
export interface PermissionsState {
  /** Camera permission state (required). */
  camera: CameraStatus;
  /** Notification permission state (required). */
  notifications: NotificationPermStatus;
  /** Location permission state (optional, falls back to Mumbai). */
  location: LocationStatus;
  /** True while either required permission is missing or denied, or first-time setup is incomplete. */
  locked: boolean;
  /** True once both required permissions are granted and the member can enter the app. */
  canContinue: boolean;
  /** Requests live camera access and releases the stream immediately. */
  requestCamera: () => Promise<void>;
  /** Requests notification permission and registers Web Push. */
  requestNotifications: () => Promise<void>;
  /** Requests live GPS coordinates for weather. */
  requestLocation: () => Promise<void>;
  /** Re-checks browser permissions (e.g. after returning from phone Settings). */
  recheck: () => Promise<void>;
  /** Marks the first-time permissions screen completed once required permissions are granted. */
  completeSetup: () => void;
}

function isIosBrowserTab(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const nav = navigator as Navigator & { standalone?: boolean };
  const standalone = window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
  return ios && !standalone;
}

function readNotificationStatus(): NotificationPermStatus {
  if (isIosBrowserTab()) return 'ios-install-required';
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

function readSavedCameraGranted(): boolean {
  try {
    return window.localStorage.getItem(CAMERA_GRANTED_KEY) === '1';
  } catch {
    return false;
  }
}

function readSetupDone(): boolean {
  try {
    return window.localStorage.getItem(SETUP_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Queries and requests Camera, Notification and Location permissions.
 *
 * @param userId - Signed-in member id (used to save the Web Push subscription).
 * @returns Permission statuses, lock flag, and action callbacks.
 * @remarks Re-checks automatically on `visibilitychange` so revoking or re-enabling
 * permissions in Android/iOS Settings takes effect immediately.
 */
export function usePermissions(userId: string): PermissionsState {
  const [camera, setCamera] = useState<CameraStatus>('checking');
  const [notifications, setNotifications] = useState<NotificationPermStatus>('checking');
  const [location, setLocation] = useState<LocationStatus>('prompt');
  const [setupDone, setSetupDone] = useState<boolean>(() => readSetupDone());

  const recheck = useCallback(async (): Promise<void> => {
    setNotifications(readNotificationStatus());

    // Check Camera via Permissions API when supported; falls back to saved grant flag on Safari.
    let nextCam: CameraStatus = readSavedCameraGranted() ? 'granted' : 'prompt';
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({ name: 'camera' as PermissionName });
        if (res.state === 'granted') nextCam = 'granted';
        else if (res.state === 'denied') {
          nextCam = 'denied';
          try {
            window.localStorage.removeItem(CAMERA_GRANTED_KEY);
          } catch {
            /* ignore */
          }
        }
      } catch {
        // Safari/older browsers throw for camera permission query; keep saved flag.
      }
    }
    setCamera(nextCam);

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const geo = await navigator.permissions.query({ name: 'geolocation' });
        if (geo.state === 'granted') setLocation('granted');
        else if (geo.state === 'denied') setLocation('denied');
      } catch {
        /* ignore */
      }
    }
  }, []);

  useEffect(() => {
    void recheck();
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void recheck();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [recheck]);

  const requestCamera = useCallback(async (): Promise<void> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCamera('no-hardware');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      stream.getTracks().forEach((track) => track.stop());
      try {
        window.localStorage.setItem(CAMERA_GRANTED_KEY, '1');
      } catch {
        /* ignore */
      }
      setCamera('granted');
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCamera('no-hardware');
      } else {
        try {
          window.localStorage.removeItem(CAMERA_GRANTED_KEY);
        } catch {
          /* ignore */
        }
        setCamera('denied');
      }
    }
  }, []);

  const requestNotifications = useCallback(async (): Promise<void> => {
    if (isIosBrowserTab()) {
      setNotifications('ios-install-required');
      return;
    }
    if (typeof Notification === 'undefined') {
      setNotifications('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        setNotifications('granted');
        void subscribeWebPush(userId);
      } else if (result === 'denied') {
        setNotifications('denied');
      } else {
        setNotifications('prompt');
      }
    } catch {
      setNotifications('denied');
    }
  }, [userId]);

  const requestLocation = useCallback(async (): Promise<void> => {
    const result = await requestCurrentPlace();
    setLocation(result === 'granted' ? 'granted' : result === 'denied' ? 'denied' : 'skipped');
  }, []);

  const cameraOk = camera === 'granted' || camera === 'no-hardware';
  const notificationsOk = notifications === 'granted';
  const canContinue = cameraOk && notificationsOk;

  const completeSetup = useCallback((): void => {
    if (!canContinue) return;
    setSetupDone(true);
    try {
      window.localStorage.setItem(SETUP_DONE_KEY, '1');
    } catch {
      /* ignore */
    }
  }, [canContinue]);

  const checking = camera === 'checking' || notifications === 'checking';
  const locked = !checking && (!canContinue || !setupDone);

  return {
    camera,
    notifications,
    location,
    locked,
    canContinue,
    requestCamera,
    requestNotifications,
    requestLocation,
    recheck,
    completeSetup,
  };
}