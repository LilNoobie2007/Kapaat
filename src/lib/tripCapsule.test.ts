/**
 * Unit tests for the trip capsule solver, trip weather and checklist. Depends on Vitest.
 */
import { describe, expect, it } from 'vitest';
import type { Garment } from '../types/garment';
import type { GarmentCategory } from '../types/taxonomy';
import { INDIA_CITIES, geocodeUrl, parseGeocode, searchCities } from './cities';
import { buildTripDays, carryTicks, dateRange, packingChecklist, solveCapsule, type TripDay } from './tripCapsule';
import type { Forecast } from './weather';

const g = (id: string, category: GarmentCategory, hex: string, extra: Partial<Garment> = {}): Garment => ({
  id, user_id: 'u', category, fabric: 'cotton', fabric_weight: 'light', dominant_hex: hex, accent_hex: null, occasion_tags: [], purchase_price_inr: null,
  in_wash: false, cutout_path: 'c', thumb_path: 't', created_at: '', updated_at: '', ...extra,
});
const day = (date: string, tempC = 28, humidity = 55, rainChance = 5, minC = 22): TripDay => ({ date, conditions: { tempC, humidity, rainChance }, minC, estimated: false });
const dates = (n: number): string[] => dateRange('2026-08-01', `2026-08-${String(n).padStart(2, '0')}`);

const RICH: Garment[] = [
  g('t1', 'shirt', '#fafafa'), g('t2', 'shirt', '#9cc8ee'), g('t3', 't_shirt', '#1c1917'), g('t4', 'kurta', '#1f3a32'), g('t5', 'kurti', '#b85d3b'), g('t6', 't_shirt', '#c9a227'),
  g('b1', 'jeans', '#1f2a5c'), g('b2', 'chinos', '#b08d57'), g('b3', 'trousers', '#333333'), g('b4', 'palazzo', '#1c1917'),
  g('d1', 'dress', '#1f3a32'), g('s1', 'sneakers', '#fafafa'), g('s2', 'sandals', '#5a3d2b'), g('s3', 'juttis', '#a6894b'),
  g('o1', 'overshirt', '#808080'), g('j1', 'jacket', '#333333', { fabric: 'wool', fabric_weight: 'heavy' }),
];
const main = (o: { items: Garment[] }): string => o.items.filter((x) => !['sneakers', 'sandals', 'juttis', 'loafers', 'kolhapuris'].includes(x.category)).map((x) => x.id).join('+');

describe('trip dates and weather', () => {
  it('lists dates inclusively, across month ends, capped at 14', () => {
    expect(dateRange('2026-07-30', '2026-08-02')).toEqual(['2026-07-30', '2026-07-31', '2026-08-01', '2026-08-02']);
    expect(dateRange('2026-08-01', '2026-09-30')).toHaveLength(14);
    expect(dateRange('2026-08-05', '2026-08-01')).toEqual([]);
    expect(dateRange('bad', '2026-08-01')).toEqual([]);
  });
  const forecast: Forecast = {
    place: INDIA_CITIES[0]!, fetchedAt: 0, now: { tempC: 30, humidity: 50, rainChance: 10 },
    days: [{ date: '2026-08-01', maxC: 31, minC: 24, humidity: 50, rainChance: 10 }, { date: '2026-08-02', maxC: 29, minC: 23, humidity: 70, rainChance: 80 }],
  };
  it('uses the forecast and marks days beyond it as estimated, reusing the last day', () => {
    const trip = buildTripDays(forecast, '2026-08-01', '2026-08-04');
    expect(trip.map((d) => d.estimated)).toEqual([false, false, true, true]);
    expect(trip[1]!.conditions).toEqual({ tempC: 29, humidity: 70, rainChance: 80 });
    expect(trip[3]!.conditions.rainChance).toBe(80);
    expect(trip[0]!.minC).toBe(24);
  });
  it('uses the first day for dates before the forecast', () => {
    expect(buildTripDays(forecast, '2026-07-31', '2026-07-31')[0]).toMatchObject({ estimated: true, conditions: { tempC: 31 } });
  });
  it('returns nothing for an empty forecast', () => expect(buildTripDays({ ...forecast, days: [] }, '2026-08-01', '2026-08-02')).toEqual([]));
});

describe('solveCapsule', () => {
  const trip5 = dates(5).map((d) => day(d));
  it('gives a different look every day from a handful of pieces', () => {
    const capsule = solveCapsule(RICH, trip5)!;
    expect(capsule.days).toHaveLength(5);
    expect(new Set(capsule.days.map((d) => main(d.outfit))).size).toBe(5);
    expect(capsule.repeats).toBe(false);
    expect(capsule.pieces.length).toBeLessThanOrEqual(10);
  });
  it('packs far fewer pieces than dressing each day from scratch', () => {
    const capsule = solveCapsule(RICH, trip5)!;
    expect(capsule.pieces.length).toBeLessThan(5 * 3);
  });
  it('makes more outfits possible than days, from what it packs', () => {
    const capsule = solveCapsule(RICH, trip5)!;
    expect(capsule.outfitsPossible).toBeGreaterThanOrEqual(5);
  });
  it('every day\'s look only uses packed pieces', () => {
    const capsule = solveCapsule(RICH, trip5)!;
    const packed = new Set(capsule.pieces.map((p) => p.id));
    capsule.days.forEach((d) => d.outfit.items.forEach((i) => expect(packed.has(i.id)).toBe(true)));
  });
  it('is deterministic', () => {
    expect(solveCapsule(RICH, trip5)!.pieces.map((p) => p.id)).toEqual(solveCapsule(RICH, trip5)!.pieces.map((p) => p.id));
  });
  it('never packs a piece that is in the wash', () => {
    const closet = RICH.map((x) => (['t1', 'b1', 's1'].includes(x.id) ? { ...x, in_wash: true } : x));
    expect(solveCapsule(closet, trip5)!.pieces.map((p) => p.id)).not.toEqual(expect.arrayContaining(['t1']));
    solveCapsule(closet, trip5)!.pieces.forEach((p) => expect(['t1', 'b1', 's1']).not.toContain(p.id));
  });
  it('dresses for each day\'s own weather: dark bottoms on the rainy day', () => {
    const closet = [g('sh', 'shirt', '#9cc8ee'), g('w', 'chinos', '#fafafa'), g('n', 'chinos', '#1f2a5c'), g('sn', 'sneakers', '#fafafa')];
    const capsule = solveCapsule(closet, [day('2026-08-01', 26, 40, 0), day('2026-08-02', 28, 85, 90)])!;
    expect(capsule.days[1]!.outfit.items.map((i) => i.id)).toContain('n');
    expect(capsule.days[0]!.outfit.items.map((i) => i.id)).toContain('w');
  });
  it('adds a warm layer for a cold trip', () => {
    const capsule = solveCapsule(RICH, [day('2026-12-01', 9, 40, 0, 2), day('2026-12-02', 10, 40, 0, 3)])!;
    expect(capsule.days.some((d) => d.outfit.layer?.reason === 'cold')).toBe(true);
    expect(capsule.pieces.some((p) => p.category === 'jacket')).toBe(true);
  });
  it('reuses the best looks when the closet is too small, and says so', () => {
    const tiny = [g('a', 'shirt', '#fafafa'), g('b', 'jeans', '#1f2a5c')];
    const capsule = solveCapsule(tiny, dates(4).map((d) => day(d)))!;
    expect(capsule.repeats).toBe(true);
    expect(capsule.days).toHaveLength(4);
    expect(capsule.pieces).toHaveLength(2);
  });
  it('returns null when no look can be made', () => {
    expect(solveCapsule([], trip5)).toBeNull();
    expect(solveCapsule([g('a', 'shirt', '#fafafa')], trip5)).toBeNull();
    expect(solveCapsule(RICH, [])).toBeNull();
  });
  it('handles a one-day trip and a fourteen-day trip', () => {
    expect(solveCapsule(RICH, [day('2026-08-01')])!.pieces.length).toBeGreaterThanOrEqual(2);
    const long = solveCapsule(RICH, dateRange('2026-08-01', '2026-08-14').map((d) => day(d)))!;
    expect(long.days).toHaveLength(14);
    expect(long.pieces.length).toBeLessThanOrEqual(RICH.length);
  });
  it('stays fast on a large closet', () => {
    const cats: GarmentCategory[] = ['kurta', 'shirt', 't_shirt', 'jeans', 'chinos', 'trousers', 'palazzo', 'dress', 'sneakers', 'sandals', 'overshirt'];
    const hexes = ['#1f2a5c', '#fafafa', '#b85d3b', '#1f3a32', '#c0392b', '#a6894b', '#333333'];
    const big = Array.from({ length: 150 }, (_, i) => g(`g${i}`, cats[i % cats.length]!, hexes[i % hexes.length]!));
    const start = performance.now();
    expect(solveCapsule(big, dates(7).map((d) => day(d)))).not.toBeNull();
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('packing checklist', () => {
  const capsule = solveCapsule(RICH, dates(3).map((d) => day(d)))!;
  const label = (x: Garment): string => x.category;
  it('lists every packed piece then the essentials, all unticked', () => {
    const list = packingChecklist(capsule, dates(3).map((d) => day(d)), 'editorial_en', label);
    expect(list.filter((i) => i.garmentId).map((i) => i.garmentId)).toEqual(capsule.pieces.map((p) => p.id));
    expect(list.map((i) => i.label)).toEqual(expect.arrayContaining(['Phone charger and power bank', 'ID and tickets', 'Toiletries']));
    expect(list.every((i) => !i.checked)).toBe(true);
    expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
  });
  it('adds weather essentials only when needed', () => {
    const labels = (days: TripDay[]): string[] => packingChecklist(capsule, days, 'editorial_en', label).map((i) => i.label);
    expect(labels([day('2026-08-01')])).not.toContain('Compact umbrella or rain cover');
    expect(labels([day('2026-08-01', 28, 80, 60)])).toContain('Compact umbrella or rain cover');
    expect(labels([day('2026-08-01', 34)])).toContain('Sunscreen and sunglasses');
    expect(labels([day('2026-08-01', 15, 40, 0, 4)])).toContain('Warm socks and a muffler');
  });
  it('speaks the member\'s language', () => {
    expect(packingChecklist(capsule, [day('2026-08-01')], 'clean_hindi', label).some((i) => /[\u0900-\u097F]/.test(i.label))).toBe(true);
  });
  it('keeps ticks when rebuilt', () => {
    const list = packingChecklist(capsule, [day('2026-08-01')], 'editorial_en', label);
    const ticked = list.map((i, n) => ({ ...i, checked: n === 0 }));
    expect(carryTicks(list, ticked).map((i) => i.checked)).toEqual(list.map((_, n) => n === 0));
    expect(carryTicks(list, []).every((i) => !i.checked)).toBe(true);
  });
});

describe('cities', () => {
  it('offers the six preset cities with sensible coordinates', () => {
    expect(INDIA_CITIES.map((c) => c.name)).toEqual(['Jaipur', 'Goa', 'Udaipur', 'Manali', 'Delhi', 'Bengaluru']);
    INDIA_CITIES.forEach((c) => { expect(c.latitude).toBeGreaterThan(8); expect(c.latitude).toBeLessThan(35); expect(c.longitude).toBeGreaterThan(68); expect(c.longitude).toBeLessThan(98); });
  });
  it('builds and parses geocoding', () => {
    expect(new URL(geocodeUrl(' Pune ')).searchParams.get('name')).toBe('Pune');
    const places = parseGeocode({ results: [{ name: 'Pune', admin1: 'Maharashtra', latitude: 18.5, longitude: 73.8 }, { name: 'Bad' }, { name: 'Delhi', admin1: 'Delhi', latitude: 28.6, longitude: 77.2 }] });
    expect(places).toEqual([{ name: 'Pune, Maharashtra', latitude: 18.5, longitude: 73.8 }, { name: 'Delhi', latitude: 28.6, longitude: 77.2 }]);
    expect(parseGeocode(null)).toEqual([]);
    expect(parseGeocode({ results: 'x' })).toEqual([]);
  });
  it('searches politely', async () => {
    expect(await searchCities('p')).toEqual([]);
    const ok: typeof fetch = (async () => ({ ok: true, json: async () => ({ results: [{ name: 'Pune', latitude: 1, longitude: 2 }] }) }) as Response) as typeof fetch;
    expect(await searchCities('Pune', ok)).toHaveLength(1);
    const bad: typeof fetch = (async () => { throw new Error('offline'); }) as typeof fetch;
    expect(await searchCities('Pune', bad)).toEqual([]);
    expect(await searchCities('Pune', (async () => ({ ok: false }) as Response) as typeof fetch)).toEqual([]);
  });
});
