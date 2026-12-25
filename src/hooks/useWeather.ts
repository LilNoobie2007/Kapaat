/**
 * Mumbai's weather as live state: fetched once at launch and again when the app returns
 * to the foreground (the 30-minute cache keeps that cheap). Depends on React and the
 * weather service.
 */
import { useCallback, useEffect, useState } from 'react';
import { fetchForecast, MUMBAI, type Forecast } from '../lib/weather';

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
 * Loads Mumbai's weather.
 *
 * @returns The current weather state.
 * @remarks Refreshing on `visibilitychange` means a phone left open overnight shows the
 * morning's weather, not yesterday's.
 */
export function useWeather(): WeatherState {
  const [state, setState] = useState<WeatherState>({ status: 'loading', forecast: null, stale: false });

  const load = useCallback((alive: { current: boolean }) => {
    void fetchForecast(MUMBAI).then((result) => {
      if (!alive.current) return;
      setState(result ? { status: 'ready', forecast: result.forecast, stale: result.stale } : (prev) => (prev.forecast ? prev : { status: 'unavailable', forecast: null, stale: false }));
    });
  }, []);

  useEffect(() => {
    const alive = { current: true };
    load(alive);
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') load(alive);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  return state;
}
