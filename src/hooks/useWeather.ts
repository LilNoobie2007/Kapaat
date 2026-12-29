/**
 * Live weather state: uses the member's granted location or Mumbai as default,
 * fetched at launch, on location updates, and when returning to the foreground.
 * Depends on React, the location helper, and the weather service.
 */
import { useCallback, useEffect, useState } from 'react';
import { LOCATION_CHANGED_EVENT, readSavedPlace } from '../lib/location';
import { fetchForecast, type Forecast } from '../lib/weather';

/** Weather state for the Today tab. */
export interface WeatherState {
  /** `loading` until the first answer, then `ready` or `unavailable` (no network, nothing cached). */
  status: 'loading' | 'ready' | 'unavailable';
  /** The forecast when ready. */
  forecast: Forecast | null;
  /** True when an older cached forecast is being shown because the network failed. */
  stale: boolean;
}

/**
 * Loads live weather for the member's location (or Mumbai by default).
 *
 * @returns The current weather state.
 * @remarks Refreshing on `visibilitychange` means a phone left open overnight shows the
 * fresh forecast, not yesterday's.
 */
export function useWeather(): WeatherState {
  const [state, setState] = useState<WeatherState>({ status: 'loading', forecast: null, stale: false });

  const load = useCallback((alive: { current: boolean }) => {
    const place = readSavedPlace();
    void fetchForecast(place).then((result) => {
      if (!alive.current) return;
      setState(
        result
          ? { status: 'ready', forecast: result.forecast, stale: result.stale }
          : (prev) => (prev.forecast ? prev : { status: 'unavailable', forecast: null, stale: false }),
      );
    });
  }, []);

  useEffect(() => {
    const alive = { current: true };
    load(alive);
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') load(alive);
    };
    const onLocation = (): void => load(alive);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(LOCATION_CHANGED_EVENT, onLocation);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(LOCATION_CHANGED_EVENT, onLocation);
    };
  }, [load]);

  return state;
}