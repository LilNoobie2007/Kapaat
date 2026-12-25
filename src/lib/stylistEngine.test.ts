/**
 * Unit tests for the stylist engine: OKLCH harmony, Monsoon Guard, humidity and AC
 * layering, freshness, laundry exclusion, Style This Piece and speed. Depends on Vitest.
 */
import { describe, expect, it } from 'vitest';
import type { Garment } from '../types/garment';
import type { GarmentCategory } from '../types/taxonomy';
import {
  applyWishToConditions,
  daysBetween,
  lightnessContrast,
  freshnessAdjustment,
  rankOutfits,
  scoreHarmony,
  styleThisPiece,
  weatherAdjustment,
  type StylistInput,
} from './stylistEngine';
import type { Conditions } from './weather';

let counter = 0;
const mk = (id: string, category: GarmentCategory, hex: string, extra: Partial<Garment> = {}): Garment => ({
  id, user_id: 'u', category, fabric: 'cotton', fabric_weight: 'light', dominant_hex: hex, accent_hex: null, occasion_tags: [],
  purchase_price_inr: null, in_wash: false, cutout_path: `c${counter++}`, thumb_path: `t${counter}`, created_at: '', updated_at: '', ...extra,
});
const TODAY = '2026-07-10';
const input = (garments: Garment[], conditions: Conditions | null = null, lastWorn: [string, string][] = []): StylistInput => ({
  garments, conditions, today: TODAY, lastWorn: new Map(lastWorn),
});
const DRY: Conditions = { tempC: 26, humidity: 50, rainChance: 5 };
const RAIN: Conditions = { tempC: 28, humidity: 85, rainChance: 70 };
const ids = (items: Garment[]): string[] => items.map((g) => g.id);

describe('scoreHarmony (OKLCH)', () => {
  it('a single piece scores nothing', () => expect(scoreHarmony(['#1f2a5c'])).toEqual({ kind: 'single', score: 0 }));
  it('recognises a neutral anchor: one colour with white', () => expect(scoreHarmony(['#1f2a5c', '#fafafa'])).toMatchObject({ kind: 'neutral_anchor', score: 1.3 }));
  it('recognises an all-neutral tonal look as monochrome', () => expect(scoreHarmony(['#1c1917', '#808080', '#fafafa'])).toMatchObject({ kind: 'monochrome', score: 1.2 }));
  it('recognises monochrome: hues within 25 degrees, with a bonus for a lightness step', () => {
    const result = scoreHarmony(['#1f2a5c', '#3a5f8a']);
    expect(result.kind).toBe('monochrome');
    expect(result.score).toBeGreaterThanOrEqual(1.4);
  });
  it('recognises earth tones', () => expect(scoreHarmony(['#6b6b2f', '#8b3a1e'])).toMatchObject({ kind: 'earth_tone' }));
  it('recognises complementary colours (blue with orange)', () => expect(scoreHarmony(['#1f5fbf', '#e67e22'])).toMatchObject({ kind: 'complementary', score: 1.0 }));
  it('scores loud complementary pairs lower than calm ones', () => {
    expect(scoreHarmony(['#1f5fbf', '#e8590c']).score).toBeLessThanOrEqual(scoreHarmony(['#3a5f8a', '#e67e22']).score);
  });
  it('recognises analogous neighbours (blue with purple)', () => expect(scoreHarmony(['#1f5fbf', '#6a3d9a'])).toMatchObject({ kind: 'analogous', score: 0.7 }));
  it('penalises a clash, less so when a neutral calms it', () => {
    const clash = scoreHarmony(['#c0392b', '#2e7d32']);
    const calmed = scoreHarmony(['#c0392b', '#2e7d32', '#fafafa']);
    expect(clash).toMatchObject({ kind: 'clash', score: -1.2 });
    expect(calmed).toMatchObject({ kind: 'clash', score: -0.5 });
  });
  it('treats unparseable colours as a neutral grey', () => expect(scoreHarmony(['nonsense', '#1f2a5c']).kind).toBe('neutral_anchor'));
});

describe('freshness', () => {
  it('boosts a piece that was never worn the most', () => expect(freshnessAdjustment(null)).toEqual({ score: 1.0, note: 'fresh_unworn' }));
  it('penalises anything worn in the last 4 days, more the more recent', () => {
    expect(freshnessAdjustment(0).score).toBeCloseTo(-3.5);
    expect(freshnessAdjustment(1).score).toBeCloseTo(-2.8);
    expect(freshnessAdjustment(4).score).toBeCloseTo(-0.7);
    expect(freshnessAdjustment(2).note).toBe('recent_repeat');
  });
  it('recovers from day 5 and caps at 30 days', () => {
    expect(freshnessAdjustment(5).score).toBeGreaterThan(0);
    expect(freshnessAdjustment(30).score).toBeCloseTo(0.6);
    expect(freshnessAdjustment(200).score).toBeCloseTo(0.6);
    expect(freshnessAdjustment(20).note).toBe('fresh_rested');
    expect(freshnessAdjustment(6).note).toBeNull();
  });
  it('counts calendar days across month ends and ignores bad dates', () => {
    expect(daysBetween('2026-06-29', '2026-07-02')).toBe(3);
    expect(daysBetween('2026-07-10', '2026-07-10')).toBe(0);
    expect(daysBetween('2026-07-12', '2026-07-10')).toBe(0);
    expect(daysBetween('nope', '2026-07-10')).toBeNull();
  });
});

describe('Monsoon Guard', () => {
  const whiteChinos = mk('w', 'chinos', '#fafafa');
  const navyChinos = mk('n', 'chinos', '#1f2a5c');
  it('penalises white bottoms and favours dark ones when rain is likely', () => {
    expect(weatherAdjustment(whiteChinos, RAIN).score).toBeLessThan(weatherAdjustment(navyChinos, RAIN).score - 3);
    expect(weatherAdjustment(navyChinos, RAIN).notes).toContain('rain_dark_bottom');
  });
  it('applies only above 40% rain', () => {
    expect(weatherAdjustment(whiteChinos, { ...DRY, rainChance: 40 }).score).toBe(0);
    expect(weatherAdjustment(whiteChinos, { ...DRY, rainChance: 41 }).score).toBeLessThan(0);
  });
  it('penalises floor-length hems and suede-like shoes, favours sandals', () => {
    const rainOnly: Conditions = { tempC: 24, humidity: 50, rainChance: 80 };
    expect(weatherAdjustment(mk('l', 'lehenga', '#b85d3b'), rainOnly).score).toBe(-1.5);
    expect(weatherAdjustment(mk('p', 'palazzo', '#b85d3b'), rainOnly).score).toBe(-1.5);
    expect(weatherAdjustment(mk('lo', 'loafers', '#5a3d2b'), rainOnly).score).toBe(-2.0);
    expect(weatherAdjustment(mk('j', 'juttis', '#b08d57'), rainOnly).score).toBe(-2.0);
    expect(weatherAdjustment(mk('s', 'sandals', '#5a3d2b'), rainOnly)).toMatchObject({ score: 0.8, notes: ['rain_footwear'] });
  });
  it('surfaces quick-dry synthetics and shuns wool', () => {
    const rainOnly: Conditions = { tempC: 24, humidity: 50, rainChance: 80 };
    expect(weatherAdjustment(mk('sy', 'shirt', '#1f5fbf', { fabric: 'synthetic' }), rainOnly).notes).toContain('rain_quick_dry');
    expect(weatherAdjustment(mk('wo', 'jacket', '#333333', { fabric: 'wool' }), rainOnly).score).toBe(-1.5);
  });
  it('picks dark trousers over white ones for the same shirt in the rain, and the reverse when dry', () => {
    const closet = [mk('shirt', 'shirt', '#9cc8ee'), whiteChinos, navyChinos];
    const wet = rankOutfits(input(closet, RAIN));
    const dry = rankOutfits(input(closet, DRY));
    expect(ids(wet[0]!.items)).toEqual(['shirt', 'n']);
    expect(ids(dry[0]!.items)).toEqual(['shirt', 'w']);
    expect(wet[0]!.notes).toContain('rain_dark_bottom');
  });
  it('keeps loafers off a rainy day when sandals are available', () => {
    const closet = [mk('shirt', 'shirt', '#9cc8ee'), mk('jn', 'jeans', '#1f2a5c'), mk('lo', 'loafers', '#5a3d2b'), mk('sa', 'sandals', '#5a3d2b')];
    expect(ids(rankOutfits(input(closet, RAIN))[0]!.items)).toContain('sa');
  });
  it('lets a lehenga fall behind a dress in the rain', () => {
    const closet = [mk('leh', 'lehenga', '#b85d3b'), mk('drs', 'dress', '#b85d3b')];
    expect(rankOutfits(input(closet, RAIN))[0]!.items[0]!.id).toBe('drs');
  });
});

describe('Humidity and AC layering', () => {
  const HUMID: Conditions = { tempC: 30, humidity: 85, rainChance: 10 };
  it('prefers breathable fabrics when humid', () => {
    const closet = [mk('cot', 'shirt', '#9cc8ee'), mk('syn', 'shirt', '#9cc8ee', { fabric: 'synthetic' }), mk('tr', 'trousers', '#1f2a5c')];
    expect(rankOutfits(input(closet, HUMID))[0]!.items[0]!.id).toBe('cot');
    expect(rankOutfits(input(closet, HUMID))[0]!.notes).toContain('humid_breathable');
  });
  it('suggests one removable overshirt for the AC on a western look', () => {
    const closet = [mk('t', 't_shirt', '#fafafa'), mk('j', 'jeans', '#1f2a5c'), mk('os', 'overshirt', '#808080')];
    const look = rankOutfits(input(closet, HUMID))[0]!;
    expect(look.layer).toMatchObject({ reason: 'ac' });
    expect(look.layer?.garment.id).toBe('os');
    expect(look.notes).toContain('ac_layer');
    expect(look.items.map((g) => g.id)).not.toContain('os');
  });
  it('suggests a stole for an Indian look', () => {
    const closet = [mk('k', 'kurta', '#1f2a5c'), mk('p', 'palazzo', '#fafafa'), mk('d', 'dupatta', '#c9a227')];
    expect(rankOutfits(input(closet, HUMID))[0]!.layer?.garment.id).toBe('d');
  });
  it('suggests no layer on a dry, mild day', () => {
    const closet = [mk('t', 't_shirt', '#fafafa'), mk('j', 'jeans', '#1f2a5c'), mk('os', 'overshirt', '#808080')];
    expect(rankOutfits(input(closet, DRY))[0]!.layer).toBeNull();
  });
  it('suggests a warm layer when it is cold', () => {
    const closet = [mk('t', 't_shirt', '#fafafa'), mk('j', 'jeans', '#1f2a5c'), mk('jk', 'jacket', '#333333', { fabric: 'wool', fabric_weight: 'heavy' })];
    const look = rankOutfits(input(closet, { tempC: 10, humidity: 40, rainChance: 0 }))[0]!;
    expect(look.layer).toMatchObject({ reason: 'cold' });
    expect(look.notes).toContain('cold_layer');
  });
  it('skips a layer whose colour would clash, and a layer in the wash', () => {
    const clashing = [mk('t', 't_shirt', '#c0392b'), mk('j', 'jeans', '#2e7d32'), mk('os', 'overshirt', '#6a3d9a')];
    expect(rankOutfits(input(clashing, HUMID))[0]!.layer).toBeNull();
    const washing = [mk('t', 't_shirt', '#fafafa'), mk('j', 'jeans', '#1f2a5c'), mk('os', 'overshirt', '#808080', { in_wash: true })];
    expect(rankOutfits(input(washing, HUMID))[0]!.layer).toBeNull();
  });
});

describe('Laundry exclusion', () => {
  const closet = [mk('a', 'shirt', '#9cc8ee', { in_wash: true }), mk('b', 'shirt', '#fafafa'), mk('c', 'jeans', '#1f2a5c'), mk('d', 'chinos', '#5a3d2b', { in_wash: true })];
  it('never uses a piece that is in the wash', () => {
    const all = rankOutfits(input(closet, DRY), 20).flatMap((o) => ids(o.items));
    expect(all).not.toContain('a');
    expect(all).not.toContain('d');
    expect(rankOutfits(input(closet, DRY)).length).toBeGreaterThan(0);
  });
  it('returns nothing when everything useful is in the wash', () => {
    expect(rankOutfits(input(closet.map((g) => ({ ...g, in_wash: true })), DRY))).toEqual([]);
  });
  it('returns nothing without a complete look', () => {
    expect(rankOutfits(input([mk('a', 'shirt', '#fafafa'), mk('b', 'shirt', '#1f2a5c')], DRY))).toEqual([]);
    expect(rankOutfits(input([], DRY))).toEqual([]);
  });
});

describe('Freshness in outfits', () => {
  const closet = [mk('s1', 'shirt', '#9cc8ee'), mk('s2', 'shirt', '#9cc8ee'), mk('tr', 'trousers', '#1f2a5c')];
  it('prefers the piece that was never worn over one worn yesterday', () => {
    const look = rankOutfits(input(closet, DRY, [['s1', '2026-07-09']]))[0]!;
    expect(ids(look.items)).toEqual(['s2', 'tr']);
    expect(look.notes).toContain('fresh_unworn');
  });
  it('avoids a piece worn today but does not forbid it', () => {
    const only = [closet[0]!, closet[2]!];
    const look = rankOutfits(input(only, DRY, [['s1', TODAY]]))[0]!;
    expect(ids(look.items)).toEqual(['s1', 'tr']);
    expect(look.notes).toContain('recent_repeat');
  });
  it('brings back a piece that has rested a few weeks', () => {
    const look = rankOutfits(input(closet, DRY, [['s1', '2026-06-01'], ['s2', '2026-07-09']]))[0]!;
    expect(look.items[0]!.id).toBe('s1');
  });
});

describe('Looks by template', () => {
  it('builds a saree with its blouse and ethnic footwear', () => {
    const closet = [mk('sr', 'saree', '#1f3a32'), mk('bl', 'blouse', '#a6894b'), mk('ju', 'juttis', '#a6894b'), mk('sn', 'sneakers', '#fafafa')];
    expect(ids(rankOutfits(input(closet, DRY))[0]!.items)).toEqual(['sr', 'bl', 'ju']);
  });
  it('adds a dupatta to a lehenga when one is owned', () => {
    const closet = [mk('le', 'lehenga', '#b85d3b'), mk('bl', 'blouse', '#fafafa'), mk('du', 'dupatta', '#fafafa')];
    expect(ids(rankOutfits(input(closet, DRY))[0]!.items)).toEqual(['le', 'bl', 'du']);
  });
  it('lets a dress and a co-ord set stand alone', () => {
    const closet = [mk('dr', 'dress', '#1f2a5c'), mk('co', 'co_ord_set', '#fafafa')];
    expect(rankOutfits(input(closet, DRY)).map((o) => o.items.length)).toEqual([1, 1]);
  });
  it('allows kurta with jeans, and does not repeat a piece more than twice where the closet is rich', () => {
    const closet = [mk('k1', 'kurta', '#1f2a5c'), mk('k2', 'kurti', '#fafafa'), mk('k3', 'kurta', '#b08d57'), mk('j1', 'jeans', '#1f2a5c'), mk('j2', 'jeans', '#3a5f8a'), mk('t1', 'trousers', '#333333'), mk('p1', 'palazzo', '#1c1917')];
    const looks = rankOutfits(input(closet, DRY), 12);
    const counts = new Map<string, number>();
    looks.slice(0, 6).forEach((o) => o.items.forEach((g) => counts.set(g.id, (counts.get(g.id) ?? 0) + 1)));
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
    expect(new Set(looks.map((o) => o.id)).size).toBe(looks.length);
  });
  it('is deterministic, and the seed reshuffles close calls', () => {
    const closet = [mk('a', 'shirt', '#fafafa'), mk('b', 't_shirt', '#fafafa'), mk('c', 'shirt', '#808080'), mk('j', 'jeans', '#1f2a5c'), mk('t', 'trousers', '#1f2a5c'), mk('ch', 'chinos', '#1f2a5c')];
    const first = rankOutfits(input(closet, DRY)).map((o) => o.id);
    expect(rankOutfits(input(closet, DRY)).map((o) => o.id)).toEqual(first);
    const seeds = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((seed) => rankOutfits({ ...input(closet, DRY), seed })[0]!.id));
    expect(seeds.size).toBeGreaterThan(1);
  });
});

describe('Style This Piece (Piece Lock)', () => {
  const closet = [
    mk('shirt', 'shirt', '#9cc8ee'), mk('tee', 't_shirt', '#fafafa'), mk('k', 'kurta', '#1f3a32'),
    mk('jn', 'jeans', '#1f2a5c'), mk('ch', 'chinos', '#b08d57'), mk('tr', 'trousers', '#333333'), mk('pz', 'palazzo', '#1c1917'),
    mk('dr', 'dress', '#b85d3b'), mk('sr', 'saree', '#1f3a32'), mk('bl', 'blouse', '#a6894b'), mk('le', 'lehenga', '#6b1f2a'),
    mk('sn', 'sneakers', '#fafafa'), mk('ju', 'juttis', '#a6894b'), mk('os', 'overshirt', '#808080'), mk('du', 'dupatta', '#a6894b'),
  ];
  it('returns three looks that each contain the chosen top, with different partners', () => {
    const { outfits, anchor } = styleThisPiece(input(closet, DRY), 'shirt');
    expect(anchor?.id).toBe('shirt');
    expect(outfits).toHaveLength(3);
    outfits.forEach((o) => expect(ids(o.items)).toContain('shirt'));
    expect(new Set(outfits.map((o) => o.items[1]!.id)).size).toBe(3);
    outfits.forEach((o) => expect(o.notes).toContain('style_anchor'));
  });
  it('builds around a bottom', () => {
    const { outfits } = styleThisPiece(input(closet, DRY), 'jn');
    expect(outfits.length).toBe(3);
    outfits.forEach((o) => expect(ids(o.items)).toContain('jn'));
  });
  it('builds around a one-piece, a blouse and a pair of shoes', () => {
    const dress = styleThisPiece(input(closet, DRY), 'dr').outfits;
    expect(dress.length).toBeGreaterThan(0);
    dress.forEach((o) => expect(o.items[0]!.id).toBe('dr'));
    const blouse = styleThisPiece(input(closet, DRY), 'bl').outfits;
    expect(blouse.length).toBeGreaterThan(0);
    blouse.forEach((o) => {
      expect(ids(o.items)).toContain('bl');
      expect(['sr', 'le']).toContain(o.items[0]!.id);
    });
    const shoes = styleThisPiece(input(closet, DRY), 'sn').outfits;
    shoes.forEach((o) => expect(o.items.at(-1)!.id).toBe('sn'));
    expect(shoes).toHaveLength(3);
  });
  it('carries a chosen overshirt as the look\'s layer', () => {
    const { outfits } = styleThisPiece(input(closet, DRY), 'os');
    expect(outfits.length).toBeGreaterThan(0);
    outfits.forEach((o) => expect(o.layer?.garment.id).toBe('os'));
  });
  it('ignores the chosen piece\'s own recent wear, because the member asked for it', () => {
    const { outfits } = styleThisPiece(input(closet, DRY, [['shirt', TODAY]]), 'shirt');
    expect(outfits).toHaveLength(3);
  });
  it('still avoids recently worn partners', () => {
    const { outfits } = styleThisPiece(input(closet, DRY, [['jn', TODAY], ['ch', TODAY], ['pz', TODAY]]), 'shirt');
    expect(outfits[0]!.items[1]!.id).toBe('tr');
  });
  it('refuses a piece in the wash, and an unknown piece', () => {
    const washing = closet.map((g) => (g.id === 'shirt' ? { ...g, in_wash: true } : g));
    expect(styleThisPiece(input(washing, DRY), 'shirt')).toMatchObject({ outfits: [], anchorInWash: true });
    expect(styleThisPiece(input(closet, DRY), 'ghost')).toEqual({ outfits: [], anchor: null, anchorInWash: false });
  });
  it('gives fewer looks when the closet has fewer partners, never repeats', () => {
    const small = [mk('shirt', 'shirt', '#9cc8ee'), mk('jn', 'jeans', '#1f2a5c')];
    const { outfits } = styleThisPiece(input(small, DRY), 'shirt');
    expect(outfits).toHaveLength(1);
  });
  it('lets the Monsoon Guard shape the partners chosen around a piece', () => {
    const wet = styleThisPiece(input([mk('shirt', 'shirt', '#9cc8ee'), mk('w', 'chinos', '#fafafa'), mk('n', 'chinos', '#1f2a5c')], RAIN), 'shirt');
    expect(wet.outfits[0]!.items[1]!.id).toBe('n');
  });
});

describe('Speed', () => {
  it('ranks a 400-piece closet in under 20 ms', () => {
    const cats: GarmentCategory[] = ['kurta', 'kurti', 'shirt', 't_shirt', 'jeans', 'chinos', 'trousers', 'palazzo', 'dress', 'co_ord_set', 'saree', 'blouse', 'lehenga', 'dupatta', 'overshirt', 'jacket', 'sneakers', 'loafers', 'kolhapuris', 'juttis', 'sandals'];
    const hexes = ['#1f2a5c', '#fafafa', '#b85d3b', '#1f3a32', '#c0392b', '#a6894b', '#333333', '#e0457b', '#6b6b2f', '#9cc8ee'];
    const big = Array.from({ length: 400 }, (_, i) => mk(`g${i}`, cats[i % cats.length]!, hexes[i % hexes.length]!, { in_wash: i % 7 === 0 }));
    const worn: [string, string][] = big.filter((_, i) => i % 3 === 0).map((g) => [g.id, '2026-07-07']);
    const run = (): number => { const t = performance.now(); rankOutfits(input(big, RAIN, worn)); return performance.now() - t; };
    run();
    const times = [run(), run(), run(), run(), run()];
    expect(Math.min(...times)).toBeLessThan(20);
    const lock = performance.now();
    styleThisPiece(input(big, RAIN, worn), 'g2');
    expect(performance.now() - lock).toBeLessThan(40);
  });
});

describe('Wishes from words', () => {
  const closet = [
    mk('k', 'kurta', '#1f2a5c', { occasion_tags: ['office'] }), mk('s', 'shirt', '#1f2a5c'), mk('t', 't_shirt', '#fafafa'),
    mk('j', 'jeans', '#3a5f8a'), mk('p', 'palazzo', '#1c1917'), mk('tr', 'trousers', '#333333'),
  ];
  it('lifts the requested category to the front', () => {
    const look = rankOutfits({ ...input(closet, DRY), wish: { category: 'kurta' } })[0]!;
    expect(look.items[0]!.id).toBe('k');
    expect(look.notes).toContain('wish_match');
  });
  it('lifts pieces tagged for the occasion', () => {
    expect(rankOutfits({ ...input(closet, DRY), wish: { occasion: 'office' } })[0]!.items[0]!.id).toBe('k');
  });
  it('lifts the requested colour family, ignoring shoes', () => {
    const look = rankOutfits({ ...input([...closet, mk('red', 'shirt', '#c0392b')], DRY), wish: { color: 'red' } })[0]!;
    expect(look.items[0]!.id).toBe('red');
  });
  it('dresses for a weather wish even when the sky says otherwise', () => {
    const c = [mk('shirt', 'shirt', '#9cc8ee'), mk('w', 'chinos', '#fafafa'), mk('n', 'chinos', '#1f2a5c')];
    expect(rankOutfits({ ...input(c, DRY), wish: { weather: 'rain' } })[0]!.items[1]!.id).toBe('n');
    expect(rankOutfits({ ...input(c, null), wish: { weather: 'rain' } })[0]!.items[1]!.id).toBe('n');
    expect(rankOutfits(input(c, DRY))[0]!.items[1]!.id).toBe('w');
  });
  it('makes conditions at least as extreme as the wish', () => {
    expect(applyWishToConditions(DRY, { weather: 'rain' })).toEqual({ ...DRY, rainChance: 70 });
    expect(applyWishToConditions(DRY, { weather: 'hot' })!.tempC).toBe(34);
    expect(applyWishToConditions(DRY, { weather: 'cold' })!.tempC).toBe(14);
    expect(applyWishToConditions({ ...DRY, humidity: 95 }, { weather: 'humid' })!.humidity).toBe(95);
    expect(applyWishToConditions(DRY, undefined)).toBe(DRY);
  });
});

describe('lightnessContrast', () => {
  it('reads high, balanced and soft contrast between main pieces', () => {
    expect(lightnessContrast([mk('a', 'shirt', '#fafafa'), mk('b', 'trousers', '#1c1917')])).toBe('high');
    expect(lightnessContrast([mk('a', 'shirt', '#9cc8ee'), mk('b', 'trousers', '#3a5f8a')])).toBe('balanced');
    expect(lightnessContrast([mk('a', 'shirt', '#9cc8ee'), mk('b', 'trousers', '#1f2a5c')])).toBe('high');
    expect(lightnessContrast([mk('a', 'shirt', '#9cc8ee'), mk('b', 'trousers', '#d9c8a9')])).toBe('soft');
    expect(lightnessContrast([mk('a', 'shirt', '#b08d57'), mk('b', 'trousers', '#3a5f8a')])).toBe('balanced');
    expect(lightnessContrast([mk('a', 'dress', '#fafafa'), mk('b', 'sneakers', '#000000')])).toBe('none');
  });
});
