/**
 * Unit tests for the Open-Meteo service: URL, parsing, cache TTL and offline fallback.
 * Depends on Vitest and the weather module.
 */
import { describe, expect, it } from 'vitest';
import {
  CACHE_TTL_MS,
  MUMBAI,
  conditionsForDay,
  conditionsNow,
  fetchForecast,
  forecastUrl,
  parseForecast,
  readCache,
  type KeyValueStore,
} from './weather';

const hours = (date: string, value: number): { t: string[]; h: number[] } => ({
  t: Array.from({ length: 24 }, (_, i) => `${date}T${String(i).padStart(2, '0')}:00`),
  h: Array.from({ length: 24 }, () => value),
});
const d1 = hours('2026-07-10', 80);
const d2 = hours('2026-07-11', 60);
const body = {
  current: { time: '2026-07-10T09:00', temperature_2m: 29.44, relative_humidity_2m: 82 },
  hourly: { time: [...d1.t, ...d2.t], relative_humidity_2m: [...d1.h, ...d2.h] },
  daily: {
    time: ['2026-07-10', '2026-07-11'],
    temperature_2m_max: [31.2, 30],
    temperature_2m_min: [26, 25.5],
    precipitation_probability_max: [75, 20],
  },
};

const memory = (): KeyValueStore & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};
const respond = (data: unknown, ok = true): typeof fetch => (async () => ({ ok, json: async () => data }) as Response) as typeof fetch;

describe('forecastUrl', () => {
  it('asks for current, hourly humidity and daily rain, in the place\'s own timezone', () => {
    const url = new URL(forecastUrl(MUMBAI));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('latitude')).toBe('19.0760');
    expect(url.searchParams.get('current')).toContain('relative_humidity_2m');
    expect(url.searchParams.get('daily')).toContain('precipitation_probability_max');
    expect(url.searchParams.get('timezone')).toBe('auto');
    expect(url.searchParams.get('forecast_days')).toBe('14');
  });

  it('keeps the forecast length within 1 to 16 days', () => {
    expect(new URL(forecastUrl(MUMBAI, 99)).searchParams.get('forecast_days')).toBe('16');
    expect(new URL(forecastUrl(MUMBAI, 0)).searchParams.get('forecast_days')).toBe('1');
  });
});

describe('parseForecast', () => {
  it('reads conditions now and each day, averaging hourly humidity', () => {
    const f = parseForecast(body, MUMBAI, 1000);
    expect(f?.now).toEqual({ tempC: 29.4, humidity: 82, rainChance: 75 });
    expect(f?.days).toEqual([
      { date: '2026-07-10', maxC: 31.2, minC: 26, humidity: 80, rainChance: 75 },
      { date: '2026-07-11', maxC: 30, minC: 25.5, humidity: 60, rainChance: 20 },
    ]);
    expect(f?.fetchedAt).toBe(1000);
  });

  it('falls back to current humidity when a day has no hourly data', () => {
    const f = parseForecast({ ...body, hourly: undefined }, MUMBAI, 0);
    expect(f?.days.map((d) => d.humidity)).toEqual([82, 82]);
  });

  it('rejects anything malformed instead of leaking NaN', () => {
    expect(parseForecast(null, MUMBAI, 0)).toBeNull();
    expect(parseForecast({}, MUMBAI, 0)).toBeNull();
    expect(parseForecast({ ...body, current: { temperature_2m: 'hot' } }, MUMBAI, 0)).toBeNull();
    expect(parseForecast({ ...body, daily: { ...body.daily, precipitation_probability_max: [null, null] } }, MUMBAI, 0)).toBeNull();
    expect(parseForecast({ ...body, daily: { ...body.daily, time: [] } }, MUMBAI, 0)).toBeNull();
  });

  it('clamps percentages into 0 to 100', () => {
    const f = parseForecast({ ...body, current: { temperature_2m: 20, relative_humidity_2m: 140 } }, MUMBAI, 0);
    expect(f?.now.humidity).toBe(100);
  });

  it('turns a forecast into stylist conditions', () => {
    const f = parseForecast(body, MUMBAI, 0);
    expect(f && conditionsNow(f)).toEqual({ tempC: 29.4, humidity: 82, rainChance: 75 });
    expect(f && conditionsForDay(f.days[1]!)).toEqual({ tempC: 30, humidity: 60, rainChance: 20 });
  });
});

describe('fetchForecast', () => {
  it('fetches, caches, and then serves from the cache inside the TTL', async () => {
    const store = memory();
    let calls = 0;
    const fetcher: typeof fetch = (async () => { calls++; return { ok: true, json: async () => body } as Response; }) as typeof fetch;
    const first = await fetchForecast(MUMBAI, { fetch: fetcher, store, now: 10_000 });
    expect(first).toMatchObject({ stale: false });
    const second = await fetchForecast(MUMBAI, { fetch: fetcher, store, now: 10_000 + CACHE_TTL_MS - 1 });
    expect(second?.stale).toBe(false);
    expect(calls).toBe(1);
    expect(readCache(store, MUMBAI)?.days).toHaveLength(2);
  });

  it('refetches once the cache has expired', async () => {
    const store = memory();
    let calls = 0;
    const fetcher: typeof fetch = (async () => { calls++; return { ok: true, json: async () => body } as Response; }) as typeof fetch;
    await fetchForecast(MUMBAI, { fetch: fetcher, store, now: 0 });
    await fetchForecast(MUMBAI, { fetch: fetcher, store, now: CACHE_TTL_MS + 1 });
    expect(calls).toBe(2);
  });

  it('serves the old cache, marked stale, when the network fails', async () => {
    const store = memory();
    await fetchForecast(MUMBAI, { fetch: respond(body), store, now: 0 });
    const failing: typeof fetch = (async () => { throw new Error('offline'); }) as typeof fetch;
    const result = await fetchForecast(MUMBAI, { fetch: failing, store, now: CACHE_TTL_MS * 10 });
    expect(result?.stale).toBe(true);
    expect(result?.forecast.now.humidity).toBe(82);
  });

  it('serves the old cache when the service answers with an error or nonsense', async () => {
    const store = memory();
    await fetchForecast(MUMBAI, { fetch: respond(body), store, now: 0 });
    expect((await fetchForecast(MUMBAI, { fetch: respond({}, false), store, now: CACHE_TTL_MS * 2 }))?.stale).toBe(true);
    expect((await fetchForecast(MUMBAI, { fetch: respond({ junk: 1 }), store, now: CACHE_TTL_MS * 2 }))?.stale).toBe(true);
  });

  it('returns null with no network and nothing cached', async () => {
    const failing: typeof fetch = (async () => { throw new Error('offline'); }) as typeof fetch;
    expect(await fetchForecast(MUMBAI, { fetch: failing, store: memory(), now: 0 })).toBeNull();
  });

  it('survives a storage that throws', async () => {
    const broken: KeyValueStore = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect((await fetchForecast(MUMBAI, { fetch: respond(body), store: broken, now: 0 }))?.stale).toBe(false);
  });

  it('keeps places apart in the cache', async () => {
    const store = memory();
    await fetchForecast(MUMBAI, { fetch: respond(body), store, now: 0 });
    expect(readCache(store, { name: 'Jaipur', latitude: 26.9124, longitude: 75.7873 })).toBeNull();
  });
});
