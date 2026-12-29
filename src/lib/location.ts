/**
 * Browser geolocation storage and request helpers for tuning live weather to the
 * member's current sky while falling back gracefully to Mumbai.
 */
import { MUMBAI, type Place } from './weather';

const LOCATION_KEY = 'kapaat.location.v1';

/** Custom window event fired whenever the saved weather location updates. */
export const LOCATION_CHANGED_EVENT = 'kapaat:location-changed';

/**
 * Reads the member's saved GPS place, or returns Mumbai as default.
 *
 * @returns The saved coordinates or {@link MUMBAI}.
 */
export function readSavedPlace(): Place {
  try {
    const raw = window.localStorage.getItem(LOCATION_KEY);
    if (!raw) return MUMBAI;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as Place).latitude === 'number' &&
      typeof (parsed as Place).longitude === 'number' &&
      Number.isFinite((parsed as Place).latitude) &&
      Number.isFinite((parsed as Place).longitude)
    ) {
      return {
        name: typeof (parsed as Place).name === 'string' ? (parsed as Place).name : 'Near you',
        latitude: (parsed as Place).latitude,
        longitude: (parsed as Place).longitude,
      };
    }
  } catch {
    // Fall back to Mumbai when storage is blocked or malformed.
  }
  return MUMBAI;
}

/**
 * Saves a weather location and notifies active weather hooks to refresh.
 *
 * @param place - Coordinates to save.
 */
export function savePlace(place: Place): void {
  try {
    window.localStorage.setItem(LOCATION_KEY, JSON.stringify(place));
  } catch {
    // Private browsing may block storage.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(LOCATION_CHANGED_EVENT));
  }
}

/**
 * Prompts the browser for the member's current GPS coordinates.
 *
 * @returns `'granted'` when coordinates were saved, `'denied'` if blocked, or `'unavailable'`.
 */
export function requestCurrentPlace(): Promise<'granted' | 'denied' | 'unavailable'> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve('unavailable');
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        savePlace({
          name: 'Near you',
          latitude: Math.round(pos.coords.latitude * 10000) / 10000,
          longitude: Math.round(pos.coords.longitude * 10000) / 10000,
        });
        resolve('granted');
      },
      (err) => {
        resolve(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
    );
  });
}