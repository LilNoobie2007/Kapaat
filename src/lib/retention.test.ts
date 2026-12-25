/**
 * Unit tests for Repeat Guard, the Dust-Off nudge and closet analytics. Depends on Vitest.
 */
import { describe, expect, it } from 'vitest';
import type { Garment } from '../types/garment';
import { arcPath, colorWheel, costPerWear, wearCounts } from './closetAnalytics';
import { DISMISS_DAYS, dismiss, findForgottenGems, readDismissed } from './forgottenGems';
import { repeatGuard, repeatMessage } from './repeatGuard';
import type { KeyValueStore } from './weather';
import type { WearRow } from './wearLog';

const g = (id: string, category: Garment['category'], hex = '#1f2a5c', extra: Partial<Garment> = {}): Garment => ({
  id, user_id: 'u', category, fabric: 'cotton', fabric_weight: 'light', dominant_hex: hex, accent_hex: null, occasion_tags: [], purchase_price_inr: null,
  in_wash: false, cutout_path: 'c', thumb_path: 't', created_at: '2026-01-01T00:00:00Z', updated_at: '', ...extra,
});
const row = (garment_id: string, worn_on: string, outfit_id: string | null, social_group: WearRow['social_group']): WearRow => ({ garment_id, worn_on, outfit_id, social_group });
const TODAY = '2026-07-10';
const memory = (): KeyValueStore => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };

describe('Repeat Guard', () => {
  const kurta = g('k', 'kurta'); const jeans = g('j', 'jeans'); const shoes = g('s', 'sneakers'); const tee = g('t', 't_shirt');
  const history = [row('k', '2026-07-03', 'o1', 'college_gang'), row('j', '2026-07-03', 'o1', 'college_gang'), row('s', '2026-07-03', 'o1', 'college_gang')];
  it('does nothing when no group is chosen', () => expect(repeatGuard(history, [kurta, jeans], null, TODAY)).toBeNull());
  it('warns when the same main pieces were worn with the same group', () => {
    expect(repeatGuard(history, [kurta, jeans, shoes], 'college_gang', TODAY)).toEqual({ level: 'same_outfit', daysAgo: 7 });
  });
  it('ignores footwear when comparing', () => {
    expect(repeatGuard(history, [kurta, jeans, g('other', 'loafers')], 'college_gang', TODAY)?.level).toBe('same_outfit');
  });
  it('does not warn for a different group', () => expect(repeatGuard(history, [kurta, jeans], 'office', TODAY)).toBeNull());
  it('gives a gentle same-piece note when only the lead piece repeats, within 14 days', () => {
    expect(repeatGuard(history, [kurta, g('p', 'palazzo')], 'college_gang', TODAY)).toEqual({ level: 'same_piece', daysAgo: 7, garmentId: 'k' });
    expect(repeatGuard([row('k', '2026-06-20', 'o9', 'college_gang')], [kurta, g('p', 'palazzo')], 'college_gang', TODAY)).toBeNull();
  });
  it('does not warn when a different lead piece is new', () => expect(repeatGuard(history, [tee, jeans], 'college_gang', TODAY)).toBeNull());
  it('lets a full repeat reach back 90 days, not further', () => {
    expect(repeatGuard([row('k', '2026-04-20', 'o', 'family'), row('j', '2026-04-20', 'o', 'family')], [kurta, jeans], 'family', TODAY)?.level).toBe('same_outfit');
    expect(repeatGuard([row('k', '2026-03-01', 'o', 'family'), row('j', '2026-03-01', 'o', 'family')], [kurta, jeans], 'family', TODAY)).toBeNull();
  });
  it('ignores today\'s own wear and reports the most recent repeat', () => {
    const rows = [...history, row('k', TODAY, 'o2', 'college_gang'), row('j', TODAY, 'o2', 'college_gang'), row('k', '2026-07-08', 'o3', 'college_gang'), row('j', '2026-07-08', 'o3', 'college_gang')];
    expect(repeatGuard(rows, [kurta, jeans], 'college_gang', TODAY)).toEqual({ level: 'same_outfit', daysAgo: 2 });
  });
  it('treats rows without an outfit as one look per day', () => {
    expect(repeatGuard([row('k', '2026-07-08', null, 'date'), row('j', '2026-07-08', null, 'date')], [kurta, jeans], 'date', TODAY)?.level).toBe('same_outfit');
  });
  it('never returns a verdict for an empty look', () => expect(repeatGuard(history, [shoes], 'college_gang', TODAY)).toBeNull());
  it('words the warning kindly in every tone', () => {
    for (const tone of ['editorial_en', 'mumbai_hinglish', 'clean_hindi'] as const) {
      const full = repeatMessage({ level: 'same_outfit', daysAgo: 7 }, 'College Gang', tone, 'Kurta');
      const piece = repeatMessage({ level: 'same_piece', daysAgo: 1, garmentId: 'k' }, 'Office', tone, 'Kurta');
      expect(full).toContain('College Gang'); expect(piece).toContain('Kurta'); expect(full + piece).not.toMatch(/undefined/);
    }
    expect(repeatMessage({ level: 'same_outfit', daysAgo: 7 }, 'Family', 'clean_hindi', 'Kurta')).toMatch(/[\u0900-\u097F]/);
  });
});

describe('Dust-Off forgotten gems', () => {
  const closet = [g('old', 'kurta', '#1f2a5c', { created_at: '2026-03-01T00:00:00Z' }), g('rested', 'shirt'), g('new', 'jeans', '#1f2a5c', { created_at: '2026-07-01T00:00:00Z' }), g('wash', 'dress', '#1f2a5c', { created_at: '2026-01-01T00:00:00Z', in_wash: true })];
  const rows = [row('rested', '2026-05-30', null, null), row('rested', '2026-05-01', null, null)];
  it('finds pieces untouched for 30+ days, longest first', () => {
    const gems = findForgottenGems(closet, rows, TODAY);
    expect(gems.map((x) => x.garment.id)).toEqual(['old', 'rested']);
    expect(gems[0]).toMatchObject({ neverWorn: true, idleDays: 131 });
    expect(gems[1]).toMatchObject({ neverWorn: false, idleDays: 41 });
  });
  it('does not call a recent purchase forgotten, nor a piece in the wash', () => {
    const ids = findForgottenGems(closet, rows, TODAY).map((x) => x.garment.id);
    expect(ids).not.toContain('new'); expect(ids).not.toContain('wash');
  });
  it('counts from the latest wear', () => expect(findForgottenGems(closet, [...rows, row('old', '2026-07-01', null, null)], TODAY).map((x) => x.garment.id)).toEqual(['rested']));
  it('respects a custom threshold', () => expect(findForgottenGems(closet, rows, TODAY, 100).map((x) => x.garment.id)).toEqual(['old']));
  it('remembers dismissals for a week', () => {
    const store = memory();
    dismiss(store, 'old', TODAY);
    expect(readDismissed(store, TODAY).has('old')).toBe(true);
    expect(readDismissed(store, '2026-07-16').has('old')).toBe(true);
    expect(readDismissed(store, '2026-07-17').has('old')).toBe(false);
    expect(DISMISS_DAYS).toBe(7);
  });
  it('survives broken storage and junk', () => {
    const broken: KeyValueStore = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(readDismissed(broken, TODAY).size).toBe(0);
    expect(() => dismiss(broken, 'a', TODAY)).not.toThrow();
    expect(readDismissed({ getItem: () => '"junk"', setItem: () => undefined }, TODAY).size).toBe(0);
    expect(readDismissed(null, TODAY).size).toBe(0);
  });
});

describe('Color DNA wheel', () => {
  const closet = [g('a', 'kurta', '#1f2a5c'), g('b', 'shirt', '#1f5fbf'), g('c', 'jeans', '#3a5f8a'), g('d', 'saree', '#c0392b'), g('e', 'dress', '#fafafa')];
  it('makes one segment per family, largest first, covering the full circle', () => {
    const wheel = colorWheel(closet);
    expect(wheel[0]).toMatchObject({ family: 'blue', count: 3 });
    expect(wheel.map((s) => s.count)).toEqual([3, 1, 1]);
    expect(wheel[0]!.start).toBe(0);
    expect(wheel.at(-1)!.end).toBe(360);
    expect(wheel.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1);
    wheel.slice(1).forEach((s, i) => expect(s.start).toBeCloseTo(wheel[i]!.end));
  });
  it('is empty for an empty closet', () => expect(colorWheel([])).toEqual([]));
  it('draws slices and a full ring', () => {
    expect(arcPath(100, 100, 80, 50, 0, 90)).toMatch(/^M [\d. ]+A 80 80 0 0 1/);
    expect(arcPath(100, 100, 80, 50, 0, 270)).toContain('A 80 80 0 1 1');
    const ring = arcPath(100, 100, 80, 50, 0, 360);
    expect((ring.match(/Z/g) ?? []).length).toBe(2);
    expect(ring).not.toMatch(/NaN/);
  });
});

describe('Cost-per-wear leaderboard', () => {
  const closet = [g('a', 'kurta', '#1f2a5c', { purchase_price_inr: 3000 }), g('b', 'shirt', '#1f2a5c', { purchase_price_inr: 1200 }), g('c', 'jeans', '#1f2a5c', { purchase_price_inr: 2500 }), g('d', 'saree', '#1f2a5c', { purchase_price_inr: 9000 }), g('e', 'dress')];
  const rows = [row('a', '2026-07-01', null, null), row('a', '2026-07-02', null, null), row('a', '2026-07-02', 'x', null), row('b', '2026-07-01', null, null), row('c', '2026-07-01', null, null), row('c', '2026-07-05', null, null)];
  it('counts distinct days only', () => expect(wearCounts(rows).get('a')).toBe(2));
  it('ranks best value first and lists unworn pieces by price', () => {
    const { ranked, waiting } = costPerWear(closet, wearCounts(rows));
    expect(ranked.map((r) => [r.garment.id, r.cpw])).toEqual([['b', 1200], ['c', 1250], ['a', 1500]]);
    expect(waiting.map((w) => w.garment.id)).toEqual(['d']);
    expect(waiting[0]).toMatchObject({ price: 9000, wears: 0, cpw: 9000 });
  });
  it('leaves out pieces with no price', () => {
    const { ranked, waiting } = costPerWear(closet, wearCounts(rows));
    expect([...ranked, ...waiting].some((r) => r.garment.id === 'e')).toBe(false);
  });
  it('rounds to paise', () => expect(costPerWear([g('z', 'kurta', '#000', { purchase_price_inr: 1000 })], new Map([['z', 3]])).ranked[0]!.cpw).toBe(333.33));
});
