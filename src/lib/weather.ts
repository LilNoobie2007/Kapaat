/**
 * Keyless Open-Meteo weather: Mumbai's live conditions and up to 14-day city forecasts,
 * with a small localStorage cache so the app stays useful on patchy mobile data.
 * No dependencies; `fetch` and storage are injectable so the logic is unit-testable.
 */

/** A named place on the map. */
export interface Place {
  /** Display name. */
  name: string;
  /** Latitude in degrees. */
  latitude: number;
  /** Longitude in degrees. */
  longitude: number;
}

/** Mumbai, the default place. */
export const MUMBAI: Place = { name: 'Mumbai', latitude: 19.076, longitude: 72.8777 };

/** The weather right now. */
export interface WeatherNow {
  /** Air temperature in degrees Celsius. */
  tempC: number;
  /** Relative humidity, 0 to 100. */
  humidity: number;
  /** Chance of rain at some point today, 0 to 100. */
  rainChance: number;
}

/** One forecast day. */
export interface DayForecast {
  /** Local calendar date, `YYYY-MM-DD`. */
  date: string;
  /** Daytime high in degrees Celsius. */
  maxC: number;
  /** Overnight low in degrees Celsius. */
  minC: number;
  /** Average relative humidity over the day, 0 to 100. */
  humidity: number;
  /** Highest hourly chance of rain that day, 0 to 100. */
  rainChance: number;
}

/** A complete forecast for one place. */
export interface Forecast {
  /** Where it applies. */
  place: Place;
  /** Conditions now. */
  now: WeatherNow;
  /** Today first, then each following day. */
  days: DayForecast[];
  /** When it was fetched, in milliseconds since the epoch. */
  fetchedAt: number;
}

/** What the stylist needs to know about the weather. */
export interface Conditions {
  /** Air temperature in degrees Celsius. */
  tempC: number;
  /** Relative humidity, 0 to 100. */
  humidity: number;
  /** Chance of rain, 0 to 100. */
  rainChance: number;
}

/** Longest forecast requested (Open-Meteo allows up to 16 days). */
export const FORECAST_DAYS = 14;

/** How long a cached forecast counts as fresh, in milliseconds (30 minutes). */
export const CACHE_TTL_MS = 30 * 60 * 1000;

const API = 'https://api.open-meteo.com/v1/forecast';
const REQUEST_TIMEOUT_MS = 8000;

/** The slice of `Storage` this module uses. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const numberArray = (value: unknown): number[] | null =>
  Array.isArray(value) && value.every((item) => typeof item === 'number' && Number.isFinite(item)) ? (value as number[]) : null;

const stringArray = (value: unknown): string[] | null =>
  Array.isArray(value) && value.every((item) => typeof item === 'string') ? (value as string[]) : null;

const clampPercent = (value: number): number => Math.min(100, Math.max(0, Math.round(value)));

/**
 * Builds the request address.
 *
 * @param place - Where to forecast.
 * @param days - Forecast length (1 to 16).
 * @returns The full Open-Meteo URL.
 * @remarks Daily humidity is averaged from the hourly series rather than requested as a
 * daily variable, because the hourly name is the one the service documents. Timezone is
 * `auto`, so every date is the place's own local date.
 */
export function forecastUrl(place: Place, days: number = FORECAST_DAYS): string {
  const params = new URLSearchParams({
    latitude: place.latitude.toFixed(4),
    longitude: place.longitude.toFixed(4),
    current: 'temperature_2m,relative_humidity_2m',
    hourly: 'relative_humidity_2m',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: String(Math.min(16, Math.max(1, Math.round(days)))),
  });
  return `${API}?${params.toString()}`;
}

/**
 * Turns an Open-Meteo response into a {@link Forecast}.
 *
 * @param json - The decoded response body.
 * @param place - The place it was requested for.
 * @param now - Current time in milliseconds.
 * @returns The forecast, or `null` when the response is missing anything essential.
 * @remarks Every field is checked, so a changed or partial response yields `null` instead
 * of `NaN` leaking into the stylist. A day with no usable hourly humidity falls back to the
 * current humidity.
 */
export function parseForecast(json: unknown, place: Place, now: number): Forecast | null {
  if (!isRecord(json) || !isRecord(json.current) || !isRecord(json.daily)) return null;
  const { current, daily } = json;
  const tempC = current.temperature_2m;
  const humidity = current.relative_humidity_2m;
  if (typeof tempC !== 'number' || typeof humidity !== 'number') return null;

  const dates = stringArray(daily.time);
  const maxes = numberArray(daily.temperature_2m_max);
  const mins = numberArray(daily.temperature_2m_min);
  const rain = numberArray(daily.precipitation_probability_max);
  if (!dates || !maxes || !mins || !rain || dates.length === 0) return null;
  if (maxes.length < dates.length || mins.length < dates.length || rain.length < dates.length) return null;

  const hourlyTimes = isRecord(json.hourly) ? stringArray(json.hourly.time) : null;
  const hourlyHumidity = isRecord(json.hourly) ? numberArray(json.hourly.relative_humidity_2m) : null;
  const byDate = new Map<string, number[]>();
  if (hourlyTimes && hourlyHumidity) {
    hourlyTimes.forEach((time, index) => {
      const value = hourlyHumidity[index];
      if (value === undefined) return;
      const date = time.slice(0, 10);
      byDate.set(date, [...(byDate.get(date) ?? []), value]);
    });
  }

  const days: DayForecast[] = dates.map((date, index) => {
    const samples = byDate.get(date);
    const mean = samples && samples.length > 0 ? samples.reduce((a, b) => a + b, 0) / samples.length : humidity;
    return {
      date,
      maxC: Math.round((maxes[index] ?? tempC) * 10) / 10,
      minC: Math.round((mins[index] ?? tempC) * 10) / 10,
      humidity: clampPercent(mean),
      rainChance: clampPercent(rain[index] ?? 0),
    };
  });

  const today = days[0];
  if (!today) return null;
  return {
    place,
    now: { tempC: Math.round(tempC * 10) / 10, humidity: clampPercent(humidity), rainChance: today.rainChance },
    days,
    fetchedAt: now,
  };
}

/**
 * Conditions to style for the current moment.
 *
 * @param forecast - A forecast.
 * @returns Temperature and humidity now, and today's chance of rain.
 */
export function conditionsNow(forecast: Forecast): Conditions {
  return { ...forecast.now };
}

/**
 * Conditions to style for one forecast day.
 *
 * @param day - A forecast day.
 * @returns The daytime high, the day's average humidity and its chance of rain.
 * @remarks The high is used because that is the temperature the outfit must survive.
 */
export function conditionsForDay(day: DayForecast): Conditions {
  return { tempC: day.maxC, humidity: day.humidity, rainChance: day.rainChance };
}

/**
 * Cache key for a place.
 *
 * @param place - The place.
 * @returns A storage key; places within about a kilometre share one entry.
 */
export function cacheKey(place: Place): string {
  return `kapaat.weather.v1.${place.latitude.toFixed(2)},${place.longitude.toFixed(2)}`;
}

/**
 * Reads a cached forecast.
 *
 * @param store - Storage to read.
 * @param place - The place.
 * @returns The stored forecast, or `null` when absent, unreadable or malformed.
 * @remarks Storage can throw (private windows) or hold junk; both give `null`.
 */
export function readCache(store: KeyValueStore | null, place: Place): Forecast | null {
  if (!store) return null;
  try {
    const raw = store.getItem(cacheKey(place));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.fetchedAt !== 'number' || !isRecord(parsed.now) || !Array.isArray(parsed.days)) return null;
    const { now, days } = parsed;
    if (![now.tempC, now.humidity, now.rainChance].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    const dayOk = (d: unknown): d is DayForecast =>
      isRecord(d) && typeof d.date === 'string' && [d.maxC, d.minC, d.humidity, d.rainChance].every((n) => typeof n === 'number' && Number.isFinite(n));
    if (days.length === 0 || !days.every(dayOk)) return null;
    return {
      place,
      now: { tempC: now.tempC as number, humidity: now.humidity as number, rainChance: now.rainChance as number },
      days: days as DayForecast[],
      fetchedAt: parsed.fetchedAt,
    };
  } catch {
    return null;
  }
}

/**
 * Writes a forecast to the cache, ignoring storage failures.
 *
 * @param store - Storage to write.
 * @param forecast - The forecast to keep.
 */
export function writeCache(store: KeyValueStore | null, forecast: Forecast): void {
  if (!store) return;
  try {
    store.setItem(cacheKey(forecast.place), JSON.stringify(forecast));
  } catch {
    /* A full or blocked store only costs a refetch next time. */
  }
}

/** Where a forecast came from. */
export interface ForecastResult {
  /** The forecast. */
  forecast: Forecast;
  /** True when the network failed and an older cached forecast is being shown. */
  stale: boolean;
}

/** Things {@link fetchForecast} needs from the outside world. */
export interface WeatherDeps {
  /** Network function (defaults to the browser's `fetch`). */
  fetch?: typeof fetch;
  /** Cache store (defaults to `localStorage` when available). */
  store?: KeyValueStore | null;
  /** Current time in milliseconds (defaults to `Date.now()`). */
  now?: number;
}

function defaultStore(): KeyValueStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Gets a forecast for a place.
 *
 * @param place - Where (defaults to Mumbai).
 * @param deps - Optional overrides for tests.
 * @returns A fresh or cached forecast, or `null` when there is no network and nothing cached.
 * @remarks A cache entry younger than {@link CACHE_TTL_MS} is returned without any request,
 * so opening the app repeatedly in a morning costs one call. When the request fails or
 * times out (8 seconds) the last cached forecast is returned marked `stale`, however old.
 */
export async function fetchForecast(place: Place = MUMBAI, deps: WeatherDeps = {}): Promise<ForecastResult | null> {
  const store = deps.store === undefined ? defaultStore() : deps.store;
  const now = deps.now ?? Date.now();
  const cached = readCache(store, place);
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS && now >= cached.fetchedAt) return { forecast: cached, stale: false };

  const doFetch = deps.fetch ?? (typeof fetch === 'undefined' ? null : fetch.bind(globalThis));
  if (doFetch) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await doFetch(forecastUrl(place), { signal: controller.signal });
      if (response.ok) {
        const forecast = parseForecast(await response.json(), place, now);
        if (forecast) {
          writeCache(store, forecast);
          return { forecast, stale: false };
        }
      }
    } catch {
      /* Fall through to the cached copy. */
    } finally {
      clearTimeout(timer);
    }
  }
  return cached ? { forecast: cached, stale: true } : null;
}
