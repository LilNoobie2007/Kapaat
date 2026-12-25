/**
 * The deterministic stylist brain: a pure scoring engine that turns a closet, the wear
 * history and the weather into ranked outfits. No network, no randomness beyond a seeded
 * nudge, and well under 20 ms for a closet of several hundred pieces.
 * Depends on `culori` (OKLCH colour maths), the colour-family helper and the taxonomy.
 *
 * HOW IT WORKS
 *  1. Pieces in the wash are dropped.
 *  2. Every remaining piece gets a base score: weather fit (Monsoon Guard, Humidity + AC
 *     Layering, heat and cold) plus freshness (unworn boosted, worn in the last 4 days
 *     penalised).
 *  3. Looks are assembled from templates: top + bottom, or a one-piece (dress, co-ord set,
 *     saree + blouse, lehenga + blouse + dupatta), each with the best footwear. Only the
 *     best few pieces per role are combined, which keeps the search tiny.
 *  4. Each look is scored for colour harmony in OKLCH and for how well its parts go together.
 *  5. A removable layer (AC overshirt or stole, or a warm layer when cold) is attached.
 */
import { converter, parse } from 'culori';
import type { Garment } from '../types/garment';
import { groupOf, type GarmentCategory } from '../types/taxonomy';
import { colorFamilyOf, type ColorFamily } from './colorFamily';
import type { Conditions } from './weather';

/** Rain chance above which the Monsoon Guard applies (percent). */
export const MONSOON_RAIN_ABOVE = 40;
/** Humidity at or above which breathable fabrics are preferred (percent). */
export const HUMID_AT = 70;
/** Temperature at or above which light fabrics are preferred (degrees Celsius). */
export const HOT_AT = 32;
/** Temperature below which warm layers are preferred (degrees Celsius). */
export const COLD_BELOW = 18;
/** A piece worn this many days ago or fewer counts as recently worn. */
export const RECENT_DAYS = 4;

/** Why the engine liked or disliked something; later turned into words in the member's tone. */
export type NoteCode =
  | 'rain_dark_bottom'
  | 'rain_quick_dry'
  | 'rain_footwear'
  | 'humid_breathable'
  | 'hot_light'
  | 'cold_warm'
  | 'fresh_unworn'
  | 'fresh_rested'
  | 'recent_repeat'
  | 'ac_layer'
  | 'cold_layer'
  | 'harmony_monochrome'
  | 'harmony_complementary'
  | 'harmony_earth_tone'
  | 'harmony_neutral_anchor'
  | 'harmony_analogous'
  | 'harmony_clash'
  | 'style_anchor'
  | 'wish_match';

/** The kind of colour relationship a look shows. */
export type HarmonyKind =
  | 'monochrome'
  | 'complementary'
  | 'earth_tone'
  | 'neutral_anchor'
  | 'analogous'
  | 'clash'
  | 'single';

/** Why a removable layer was suggested. */
export type LayerReason = 'ac' | 'cold' | 'chosen';

/** A finished look. */
export interface Outfit {
  /** Stable id made from its pieces. */
  id: string;
  /** The pieces to wear, in dressing order (top or one-piece first, footwear last). */
  items: Garment[];
  /** An optional extra layer to carry. */
  layer: { garment: Garment; reason: LayerReason } | null;
  /** Total score; higher is better. Only meaningful for comparing looks from one call. */
  score: number;
  /** The colour relationship of the look. */
  harmony: HarmonyKind;
  /** Reasons behind the look, without duplicates. */
  notes: NoteCode[];
}

/**
 * What the member asked for in words ("office look", "something blue", "I want to wear a kurta").
 *
 * @remarks Produced by the Hinglish parser. Every field is optional and only nudges the
 * ranking: occasion tags on a piece +1.2, colour family +1.0, category +2.0. `weather` makes
 * the engine dress for that condition whatever the sky says (see {@link applyWishToConditions}).
 */
export interface Wish {
  /** Occasion id, such as `office` or `wedding`. */
  occasion?: string;
  /** Colour family. */
  color?: ColorFamily;
  /** Garment category. */
  category?: GarmentCategory;
  /** Weather to dress for regardless of the forecast. */
  weather?: 'rain' | 'humid' | 'hot' | 'cold';
}

/** What the engine needs. */
export interface StylistInput {
  /** The whole closet. */
  garments: readonly Garment[];
  /** Latest wear date (`YYYY-MM-DD`) for each garment id; absent means never worn. */
  lastWorn: ReadonlyMap<string, string>;
  /** Weather to dress for, or `null` for no weather adjustments. */
  conditions: Conditions | null;
  /** Today's date in Mumbai, `YYYY-MM-DD`. */
  today: string;
  /** Changes the gentle daily nudge so different days favour different looks. Defaults to `today`. */
  seed?: string;
  /** What the member asked for in words, if anything. */
  wish?: Wish;
}

/** Result of "Style This Piece". */
export interface PieceStyling {
  /** Up to three looks built around the chosen piece. */
  outfits: Outfit[];
  /** The chosen piece, or `null` when it is not in the closet. */
  anchor: Garment | null;
  /** True when the chosen piece is in the wash, so no look was built. */
  anchorInWash: boolean;
}

// ---------------------------------------------------------------------------
// Colour harmony
// ---------------------------------------------------------------------------

interface Tone {
  l: number;
  c: number;
  h: number;
}
const toOklch = converter('oklch');
const toneCache = new Map<string, Tone>();

/**
 * OKLCH of a colour, memoised.
 *
 * @param hex - Colour as `#rrggbb`.
 * @returns Lightness, chroma and hue in degrees; unparseable input is mid-grey.
 */
function toneOf(hex: string): Tone {
  const cached = toneCache.get(hex);
  if (cached) return cached;
  const color = toOklch(parse(hex));
  const tone: Tone = color ? { l: color.l, c: color.c, h: (((color.h ?? 0) % 360) + 360) % 360 } : { l: 0.6, c: 0, h: 0 };
  if (toneCache.size > 2000) toneCache.clear();
  toneCache.set(hex, tone);
  return tone;
}

const hueGap = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

/** Chroma under which a colour reads as a neutral (black, white, grey, cream). */
const NEUTRAL_CHROMA = 0.04;

/**
 * Scores how well a set of colours go together.
 *
 * @param hexes - The colours of the pieces, as `#rrggbb`.
 * @returns The relationship found and its score (roughly -1.2 to 1.6).
 * @remarks Colours are placed in OKLCH, where distances match what the eye sees.
 * Chroma under 0.04 is a neutral. In order:
 * - all neutral: tonal `monochrome` (1.2);
 * - one colour with neutrals: `neutral_anchor` (1.3), the safest look there is;
 * - hues within 25 degrees: `monochrome` (1.4, plus 0.2 for a visible lightness step);
 * - all earthy (hue 30 to 110, chroma under 0.14): `earth_tone` (1.2);
 * - two hue groups about opposite (150 to 180 degrees apart): `complementary` (1.0,
 *   or 0.5 when both are loud, chroma over 0.16);
 * - hues within 60 degrees: `analogous` (0.7);
 * - anything else: `clash` (-1.2, softened to -0.5 when a neutral calms it).
 * A neutral in a multi-colour look adds 0.3. A single piece scores 0.
 */
export function scoreHarmony(hexes: readonly string[]): { kind: HarmonyKind; score: number } {
  if (hexes.length < 2) return { kind: 'single', score: 0 };
  const tones = hexes.map(toneOf);
  const neutrals = tones.filter((t) => t.c < NEUTRAL_CHROMA);
  const chromatic = tones.filter((t) => t.c >= NEUTRAL_CHROMA);
  const calm = neutrals.length > 0 ? 0.3 : 0;

  if (chromatic.length === 0) return { kind: 'monochrome', score: 1.2 };
  if (chromatic.length === 1) return { kind: 'neutral_anchor', score: 1.3 };

  let spread = 0;
  let opposite = false;
  for (let i = 0; i < chromatic.length; i++) {
    for (let j = i + 1; j < chromatic.length; j++) {
      const gap = hueGap(chromatic[i]!.h, chromatic[j]!.h);
      spread = Math.max(spread, gap);
      if (gap >= 150) opposite = true;
    }
  }

  if (spread <= 25) {
    const ls = chromatic.map((t) => t.l);
    const step = Math.max(...ls) - Math.min(...ls) >= 0.15 ? 0.2 : 0;
    return { kind: 'monochrome', score: 1.4 + step + calm };
  }
  if (chromatic.every((t) => t.h >= 30 && t.h <= 110 && t.c < 0.14)) return { kind: 'earth_tone', score: 1.2 + calm };
  if (opposite) {
    const anchorHue = chromatic[0]!.h;
    const twoGroups = chromatic.every((t) => hueGap(t.h, anchorHue) <= 40 || hueGap(t.h, anchorHue) >= 140);
    if (twoGroups) {
      const loud = chromatic.filter((t) => t.c > 0.16).length >= 2;
      return { kind: 'complementary', score: (loud ? 0.5 : 1.0) + calm };
    }
  }
  if (spread <= 60) return { kind: 'analogous', score: 0.7 + calm };
  return { kind: 'clash', score: neutrals.length > 0 ? -0.5 : -1.2 };
}

// ---------------------------------------------------------------------------
// Garment scoring: freshness and weather
// ---------------------------------------------------------------------------

/**
 * Whole days between two calendar dates.
 *
 * @param from - Earlier date, `YYYY-MM-DD`.
 * @param to - Later date, `YYYY-MM-DD`.
 * @returns Days from `from` to `to`, never negative; `null` when either is malformed.
 * @remarks Computed in UTC so daylight-saving changes in the phone's zone cannot shift a day.
 */
export function daysBetween(from: string, to: string): number | null {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

/**
 * Freshness adjustment for a piece.
 *
 * @param days - Days since it was last worn, or `null` if it never was.
 * @returns A score change and the reason.
 * @remarks Never worn: +1.0, the strongest nudge, so new pieces get their moment. Worn
 * within the last 4 days (0 to 4): minus 0.7 for each day short of 5, so wearing it today
 * costs 3.5 and 4 days ago costs 0.7. From day 5 it regains up to +0.6 by day 30.
 */
export function freshnessAdjustment(days: number | null): { score: number; note: NoteCode | null } {
  if (days === null) return { score: 1.0, note: 'fresh_unworn' };
  if (days <= RECENT_DAYS) return { score: -(RECENT_DAYS + 1 - days) * 0.7, note: 'recent_repeat' };
  return { score: (Math.min(days, 30) / 30) * 0.6, note: days >= 14 ? 'fresh_rested' : null };
}

/** Weather used when the member asks for a condition but the real weather is unknown. */
const MILD: Conditions = { tempC: 28, humidity: 60, rainChance: 10 };

/**
 * Applies a weather wish to the real conditions.
 *
 * @param conditions - The real conditions, or `null` when unknown.
 * @param wish - What the member asked for.
 * @returns Conditions at least as extreme as the wish: rain raises the chance of rain to
 * 70%, humid raises humidity to 80%, hot raises the temperature to 34 degrees, cold lowers
 * it to 14. With no wish the conditions are returned unchanged.
 */
export function applyWishToConditions(conditions: Conditions | null, wish: Wish | undefined): Conditions | null {
  if (!wish?.weather) return conditions;
  const base = conditions ?? MILD;
  switch (wish.weather) {
    case 'rain':
      return { ...base, rainChance: Math.max(base.rainChance, 70) };
    case 'humid':
      return { ...base, humidity: Math.max(base.humidity, 80) };
    case 'hot':
      return { ...base, tempC: Math.max(base.tempC, 34) };
    case 'cold':
      return { ...base, tempC: Math.min(base.tempC, 14) };
  }
}

/**
 * How much a piece matches what the member asked for.
 *
 * @param garment - The piece.
 * @param wish - What was asked.
 * @returns A score change: category +2.0, occasion tag +1.2, colour family +1.0.
 */
export function wishBonus(garment: Garment, wish: Wish | undefined): number {
  if (!wish) return 0;
  let bonus = 0;
  if (wish.category && garment.category === wish.category) bonus += 2.0;
  if (wish.occasion && garment.occasion_tags.includes(wish.occasion)) bonus += 1.2;
  if (wish.color && groupOf(garment.category) !== 'footwear' && colorFamilyOf(garment.dominant_hex) === wish.color) bonus += 1.0;
  return bonus;
}

/**
 * Lightness contrast between a look's main pieces.
 *
 * @param items - The look's pieces.
 * @returns `high` when the lightest and darkest main pieces differ by 0.35 OKLCH lightness or
 * more, `soft` under 0.12, otherwise `balanced`; `none` when there are fewer than two main pieces.
 * @remarks Footwear, blouses and dupattas are ignored so the reading describes the main outfit.
 */
export function lightnessContrast(items: readonly Garment[]): 'high' | 'balanced' | 'soft' | 'none' {
  const main = items.filter((g) => groupOf(g.category) !== 'footwear' && g.category !== 'blouse' && g.category !== 'dupatta');
  if (main.length < 2) return 'none';
  const ls = main.map((g) => toneOf(g.dominant_hex).l);
  const spread = Math.max(...ls) - Math.min(...ls);
  return spread >= 0.35 ? 'high' : spread < 0.12 ? 'soft' : 'balanced';
}

const BOTTOMS: readonly GarmentCategory[] = ['palazzo', 'jeans', 'chinos', 'trousers'];
const TOPS: readonly GarmentCategory[] = ['kurta', 'kurti', 'shirt', 't_shirt'];
const ONE_PIECES: readonly GarmentCategory[] = ['dress', 'co_ord_set', 'saree', 'lehenga'];
const FLOOR_LENGTH: readonly GarmentCategory[] = ['lehenga', 'saree', 'palazzo'];
const SUEDE_RISK: readonly GarmentCategory[] = ['loafers', 'juttis'];

/**
 * Weather fit of one piece.
 *
 * @param garment - The piece.
 * @param conditions - Weather to dress for, or `null` for none.
 * @returns A score change and the reasons.
 * @remarks
 * MONSOON GUARD (rain chance above 40%):
 * - white bottoms -2.5 and floor-length pieces (lehenga, saree, palazzo) -1.5, since both
 *   get soaked and stained;
 * - loafers and juttis -2.0, the closest the closet has to suede (it records no shoe material);
 * - dark bottoms (OKLCH lightness under 0.45) +1.2, synthetic (quick-dry) +0.8, sandals +0.8;
 * - denim -0.6 and wool -1.5, which stay wet.
 * HUMIDITY (70% or more): cotton and linen +1.0, silk -0.2, synthetic -1.0, denim -0.7,
 * wool -2.0, light weight +0.4 and heavy -0.8. Footwear is not affected.
 * HEAT (32 degrees or more): light weight +0.4, heavy -1.0, wool -1.5; sandals and
 * kolhapuris +0.3. COLD (under 18 degrees): wool +1.0, heavy +0.5, light -0.5.
 */
export function weatherAdjustment(garment: Garment, conditions: Conditions | null): { score: number; notes: NoteCode[] } {
  if (!conditions) return { score: 0, notes: [] };
  const { rainChance, humidity, tempC } = conditions;
  const monsoon = rainChance > MONSOON_RAIN_ABOVE;
  const humid = humidity >= HUMID_AT;
  const hot = tempC >= HOT_AT;
  const cold = tempC < COLD_BELOW;
  const { category, fabric, fabric_weight: weight } = garment;
  const isBottom = BOTTOMS.includes(category);
  const isFootwear = groupOf(category) === 'footwear';
  const notes: NoteCode[] = [];
  let score = 0;

  if (monsoon) {
    if (isBottom && colorFamilyOf(garment.dominant_hex) === 'white') score -= 2.5;
    if (FLOOR_LENGTH.includes(category)) score -= 1.5;
    if (SUEDE_RISK.includes(category)) score -= 2.0;
    if (isBottom && toneOf(garment.dominant_hex).l < 0.45) {
      score += 1.2;
      notes.push('rain_dark_bottom');
    }
    if (!isFootwear && fabric === 'synthetic') {
      score += 0.8;
      notes.push('rain_quick_dry');
    }
    if (category === 'sandals') {
      score += 0.8;
      notes.push('rain_footwear');
    }
    if (fabric === 'denim') score -= 0.6;
    if (fabric === 'wool') score -= 1.5;
  }

  if (!isFootwear) {
    if (humid) {
      if (fabric === 'cotton' || fabric === 'linen') {
        score += 1.0;
        notes.push('humid_breathable');
      } else if (fabric === 'silk') score -= 0.2;
      else if (fabric === 'synthetic') score -= 1.0;
      else if (fabric === 'denim') score -= 0.7;
      else if (fabric === 'wool') score -= 2.0;
      if (weight === 'light') score += 0.4;
      if (weight === 'heavy') score -= 0.8;
    }
    if (hot) {
      if (weight === 'light') {
        score += 0.4;
        notes.push('hot_light');
      }
      if (weight === 'heavy') score -= 1.0;
      if (fabric === 'wool') score -= 1.5;
    }
    if (cold) {
      if (fabric === 'wool') {
        score += 1.0;
        notes.push('cold_warm');
      }
      if (weight === 'heavy') score += 0.5;
      if (weight === 'light') score -= 0.5;
    }
  } else if (hot && (category === 'sandals' || category === 'kolhapuris')) {
    score += 0.3;
  }
  return { score, notes };
}

// ---------------------------------------------------------------------------
// Look assembly
// ---------------------------------------------------------------------------

interface Prepared {
  garment: Garment;
  base: number;
  notes: NoteCode[];
}

interface Candidate {
  main: Prepared[];
  footwear: Prepared | null;
  score: number;
  harmony: HarmonyKind;
}

const POOL = 8;
const FOOTWEAR_POOL = 6;
const ACCESSORY_POOL = 3;

/** Small deterministic hash of a string, 0 to 1. */
function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100_000) / 100_000;
}

/** A gentle, repeatable nudge in -0.35 to +0.35 for a set of pieces on a given seed. */
const jitter = (seed: string, ids: readonly string[]): number => (hash01(`${seed}|${ids.join(',')}`) - 0.5) * 0.7;

const best = (list: readonly Prepared[], count: number): Prepared[] => list.slice(0, count);

/**
 * How well a top and a bottom belong together.
 *
 * @param top - Top category.
 * @param bottom - Bottom category.
 * @returns 0 for a natural pair, -0.5 for a western shirt with palazzo (fusion, allowed but rarer).
 * @remarks Kurta and kurti with jeans, chinos or trousers is an everyday Indian staple and is not penalised.
 */
function pairFit(top: GarmentCategory, bottom: GarmentCategory): number {
  return (top === 'shirt' || top === 't_shirt') && bottom === 'palazzo' ? -0.5 : 0;
}

/**
 * How well footwear suits a look.
 *
 * @param footwear - Footwear category.
 * @param indian - Whether the look is Indian (contains an Indian-group piece).
 * @param formalIndian - Whether it is a saree or lehenga.
 * @returns A small score change.
 * @remarks Saree and lehenga want juttis, kolhapuris or sandals (sneakers and loafers -1.0).
 * Other Indian looks like those too (+0.3) but forgive sneakers and loafers (-0.2, -0.3).
 * Western looks like sneakers, loafers and sandals (+0.3) and mildly dislike juttis (-0.2).
 */
function footwearFit(footwear: GarmentCategory, indian: boolean, formalIndian: boolean): number {
  const ethnicShoe = footwear === 'juttis' || footwear === 'kolhapuris' || footwear === 'sandals';
  if (formalIndian) return ethnicShoe ? 0.3 : -1.0;
  if (indian) return ethnicShoe ? 0.3 : footwear === 'loafers' ? -0.3 : -0.2;
  return footwear === 'juttis' ? -0.2 : footwear === 'kolhapuris' ? 0 : 0.3;
}

/** Which categories may serve as a removable layer, and for which reason. */
const LAYER_CATEGORIES: readonly GarmentCategory[] = ['overshirt', 'jacket', 'dupatta'];

/**
 * Prepares the closet for scoring.
 *
 * @param input - Engine input.
 * @param anchorId - Piece whose freshness should be ignored (the member chose it), if any.
 * @returns Each wearable piece with its base score, sorted best first, grouped by role.
 */
function prepare(input: StylistInput, anchorId: string | null): Map<string, Prepared> {
  const prepared = new Map<string, Prepared>();
  const conditions = applyWishToConditions(input.conditions, input.wish);
  for (const garment of input.garments) {
    if (garment.in_wash) continue;
    const weather = weatherAdjustment(garment, conditions);
    let base = weather.score;
    const notes = [...weather.notes];
    const wished = wishBonus(garment, input.wish);
    if (wished > 0) {
      base += wished;
      notes.push('wish_match');
    }
    if (garment.id !== anchorId) {
      const last = input.lastWorn.get(garment.id);
      const days = last === undefined ? null : daysBetween(last, input.today);
      const fresh = freshnessAdjustment(last === undefined ? null : (days ?? null));
      base += fresh.score;
      if (fresh.note) notes.push(fresh.note);
    }
    prepared.set(garment.id, { garment, base, notes });
  }
  return prepared;
}

const byBase = (a: Prepared, b: Prepared): number => b.base - a.base || a.garment.id.localeCompare(b.garment.id);

/**
 * Builds every sensible candidate look.
 *
 * @param input - Engine input.
 * @param anchor - The piece the look must contain, or `null` for free styling.
 * @returns Scored candidates (unsorted).
 */
function buildCandidates(input: StylistInput, anchor: Garment | null): Candidate[] {
  const prepared = prepare(input, anchor?.id ?? null);
  const seed = input.seed ?? input.today;
  const pool = [...prepared.values()].sort(byBase);
  const inRole = (categories: readonly GarmentCategory[]): Prepared[] => pool.filter((p) => categories.includes(p.garment.category));
  const anchorCat = anchor?.category ?? null;
  const anchored = (categories: readonly GarmentCategory[]): boolean => anchorCat !== null && categories.includes(anchorCat);

  const only = (list: Prepared[], categories: readonly GarmentCategory[], count: number): Prepared[] =>
    anchored(categories) && anchor ? list.filter((p) => p.garment.id === anchor.id) : best(list, count);

  const tops = only(inRole(TOPS), TOPS, POOL);
  const bottoms = only(inRole(BOTTOMS), BOTTOMS, POOL);
  const ones = only(inRole(ONE_PIECES), ONE_PIECES, POOL);
  const blouseList = inRole(['blouse']);
  const blouses = anchorCat === 'blouse' && anchor ? blouseList.filter((p) => p.garment.id === anchor.id) : best(blouseList, ACCESSORY_POOL);
  const dupattaList = inRole(['dupatta']);
  const dupattas = anchorCat === 'dupatta' && anchor ? dupattaList.filter((p) => p.garment.id === anchor.id) : best(dupattaList, ACCESSORY_POOL);
  const footwearAll = pool.filter((p) => groupOf(p.garment.category) === 'footwear');
  const footwearPool = anchored(['sneakers', 'loafers', 'kolhapuris', 'juttis', 'sandals'])
    ? footwearAll.filter((p) => p.garment.id === anchor?.id)
    : best(footwearAll, FOOTWEAR_POOL);

  const allowSeparates = anchorCat !== 'blouse' && !anchored(ONE_PIECES);
  const allowOnePieces = anchorCat !== null ? !anchored(TOPS) && !anchored(BOTTOMS) : true;

  const candidates: Candidate[] = [];

  const finish = (main: Prepared[], extra: number, indian: boolean, formalIndian: boolean): void => {
    const accessory = (p: Prepared): boolean => p.garment.category === 'blouse' || p.garment.category === 'dupatta';
    const mainBase = main.reduce((sum, p) => sum + p.base * (accessory(p) ? 0.4 : 1), 0);
    const mainHexes = main.map((p) => p.garment.dominant_hex);
    let pick: Candidate | null = null;
    const choices: (Prepared | null)[] = footwearPool.length > 0 ? footwearPool : [null];
    for (const shoe of choices) {
      const colours = shoe ? [...mainHexes, shoe.garment.dominant_hex] : mainHexes;
      const harmony = scoreHarmony(colours);
      const shoeScore = shoe ? shoe.base * 0.6 + footwearFit(shoe.garment.category, indian, formalIndian) : 0;
      const ids = [...main.map((p) => p.garment.id), ...(shoe ? [shoe.garment.id] : [])];
      const score = mainBase + extra + shoeScore + harmony.score * 1.5 + jitter(seed, ids);
      if (!pick || score > pick.score) pick = { main, footwear: shoe, score, harmony: harmony.kind };
    }
    if (pick) candidates.push(pick);
  };

  if (allowSeparates) {
    for (const top of tops) {
      for (const bottom of bottoms) {
        const indian = groupOf(top.garment.category) === 'indian';
        finish([top, bottom], pairFit(top.garment.category, bottom.garment.category), indian, false);
      }
    }
  }

  if (allowOnePieces) {
    for (const one of ones) {
      const cat = one.garment.category;
      const needsBlouse = cat === 'saree' || cat === 'lehenga';
      if (anchorCat === 'blouse' && !needsBlouse) continue;
      const blouseOptions: (Prepared | null)[] = needsBlouse ? (blouses.length > 0 ? blouses : [null]) : [null];
      const dupattaOptions: (Prepared | null)[] = cat === 'lehenga' ? (dupattas.length > 0 ? [...dupattas, ...(anchorCat === 'dupatta' ? [] : [null])] : [null]) : [null];
      for (const blouse of blouseOptions) {
        for (const dupatta of dupattaOptions) {
          const main = [one, ...(blouse ? [blouse] : []), ...(dupatta ? [dupatta] : [])];
          const indian = groupOf(cat) === 'indian';
          finish(main, dupatta ? 0.2 : 0, indian, needsBlouse);
        }
      }
    }
  }
  return candidates;
}

/**
 * Picks a removable layer for a finished look.
 *
 * @param main - The look's pieces including footwear.
 * @param input - Engine input.
 * @param anchor - Chosen piece, if it is itself a layer.
 * @returns The layer and why, or `null` when none is needed or owned.
 * @remarks Below 18 degrees a jacket or overshirt is suggested ("cold"). In humid
 * (70% or more) or hot (32 degrees or more) weather the member is likely to step into a
 * cold air-conditioned office, so one overshirt (or a stole on Indian looks) is suggested
 * ("ac"). A layer whose colour would clash with the look is skipped. A layer the member
 * chose by "Style This Piece" is always used.
 */
function pickLayer(
  main: readonly Garment[],
  layerPool: readonly Prepared[],
  conditions: Conditions | null,
  anchor: Garment | null,
): { garment: Garment; reason: LayerReason } | null {
  const cold = conditions !== null && conditions.tempC < COLD_BELOW;
  const ac = conditions !== null && (conditions.humidity >= HUMID_AT || conditions.tempC >= HOT_AT);
  const reason: LayerReason = cold ? 'cold' : ac ? 'ac' : 'chosen';
  const inLook = new Set(main.map((g) => g.id));

  if (anchor && LAYER_CATEGORIES.includes(anchor.category) && !inLook.has(anchor.id)) return { garment: anchor, reason };
  if (!cold && !ac) return null;

  const indian = main.some((g) => groupOf(g.category) === 'indian' && g.category !== 'dupatta');
  const allowed: readonly GarmentCategory[] = cold ? ['jacket', 'overshirt'] : indian ? ['dupatta', 'overshirt'] : ['overshirt'];
  const hexes = main.map((g) => g.dominant_hex);
  let chosen: { garment: Garment; value: number } | null = null;
  for (const entry of layerPool) {
    const g = entry.garment;
    if (!allowed.includes(g.category) || inLook.has(g.id)) continue;
    const harmony = scoreHarmony([...hexes, g.dominant_hex]);
    if (harmony.kind === 'clash') continue;
    const value = entry.base + harmony.score;
    if (!chosen || value > chosen.value) chosen = { garment: g, value };
  }
  return chosen ? { garment: chosen.garment, reason } : null;
}

/**
 * Turns a candidate into an {@link Outfit} (without its layer, which is attached later).
 *
 * @param candidate - The candidate.
 * @param input - Engine input.
 * @param anchor - Chosen piece, if any.
 * @param layerOwned - Whether the closet holds any removable layer (a cold look without one is marked down).
 * @returns The outfit, ranked but not yet carrying a layer.
 */
function toOutfit(candidate: Candidate, input: StylistInput, anchor: Garment | null, layerOwned: boolean): Outfit {
  const parts = [...candidate.main, ...(candidate.footwear ? [candidate.footwear] : [])];
  const items = parts.map((p) => p.garment);
  const notes: NoteCode[] = [];
  const add = (code: NoteCode): void => {
    if (!notes.includes(code)) notes.push(code);
  };
  if (anchor) add('style_anchor');
  parts.forEach((p) => p.notes.forEach(add));
  if (candidate.harmony !== 'single') add(`harmony_${candidate.harmony}`);
  let score = candidate.score;
  const effective = applyWishToConditions(input.conditions, input.wish);
  if (effective && effective.tempC < COLD_BELOW && !layerOwned) score -= 0.5;
  return { id: items.map((g) => g.id).join('+'), items, layer: null, score, harmony: candidate.harmony, notes };
}

/**
 * Adds the removable layer to the looks that were kept.
 *
 * @param outfits - Chosen looks.
 * @param layerPool - Wearable layers (overshirt, jacket, dupatta), with base scores.
 * @param input - Engine input.
 * @param anchor - Chosen piece, if any.
 * @returns New outfits carrying their layer and its note. Done after ranking so the layer
 * search runs for a dozen looks, not for every candidate.
 */
function withLayers(outfits: readonly Outfit[], layerPool: readonly Prepared[], input: StylistInput, anchor: Garment | null): Outfit[] {
  return outfits.map((outfit) => {
    const layer = pickLayer(outfit.items, layerPool, applyWishToConditions(input.conditions, input.wish), anchor);
    if (!layer) return outfit;
    const notes = [...outfit.notes];
    const code: NoteCode | null = layer.reason === 'ac' ? 'ac_layer' : layer.reason === 'cold' ? 'cold_layer' : null;
    if (code && !notes.includes(code)) notes.push(code);
    return { ...outfit, layer, notes };
  });
}

const layersOf = (prepared: Map<string, Prepared>): Prepared[] =>
  [...prepared.values()].filter((p) => LAYER_CATEGORIES.includes(p.garment.category)).sort(byBase);

/**
 * Keeps the best looks while avoiding repeats of the same pieces.
 *
 * @param sorted - Outfits, best first.
 * @param limit - How many to return.
 * @param cap - How many times one (non-anchor) piece may appear across the returned looks.
 * @param anchorId - A piece exempt from the cap.
 * @returns Up to `limit` outfits. A first pass honours the cap; if the closet is too small to
 * fill the list that way, a second pass fills it with the best remaining distinct looks.
 */
function diversify(sorted: readonly Outfit[], limit: number, cap: number, anchorId: string | null): Outfit[] {
  const chosen: Outfit[] = [];
  const used = new Map<string, number>();
  const mainKey = (o: Outfit): string => o.items.filter((g) => groupOf(g.category) !== 'footwear').map((g) => g.id).join('+');
  const seen = new Set<string>();
  for (const outfit of sorted) {
    if (chosen.length >= limit) break;
    const key = mainKey(outfit);
    if (seen.has(key)) continue;
    const ids = outfit.items.filter((g) => groupOf(g.category) !== 'footwear' && g.id !== anchorId).map((g) => g.id);
    if (ids.some((id) => (used.get(id) ?? 0) >= cap)) continue;
    chosen.push(outfit);
    seen.add(key);
    ids.forEach((id) => used.set(id, (used.get(id) ?? 0) + 1));
  }
  for (const outfit of sorted) {
    if (chosen.length >= limit) break;
    const key = mainKey(outfit);
    if (seen.has(key)) continue;
    chosen.push(outfit);
    seen.add(key);
  }
  return chosen;
}

const byScore = (a: Outfit, b: Outfit): number => b.score - a.score || a.id.localeCompare(b.id);

/**
 * Ranks outfits for the day.
 *
 * @param input - Closet, wear history, weather and date.
 * @param limit - How many looks to return (default 12), best first.
 * @returns Distinct looks, no piece appearing in more than two of them where the closet allows.
 * Empty when the closet cannot make a complete look (for example, no bottoms and no one-pieces).
 * @remarks Pieces in the wash never appear. The same inputs always give the same result;
 * changing `seed` (or the date) reshuffles close calls.
 */
export function rankOutfits(input: StylistInput, limit = 12): Outfit[] {
  const prepared = prepare(input, null);
  const layers = layersOf(prepared);
  const outfits = buildCandidates(input, null).map((c) => toOutfit(c, input, null, layers.length > 0));
  return withLayers(diversify(outfits.sort(byScore), limit, 2, null), layers, input, null);
}

/**
 * "Style This Piece": the top three looks built around one chosen piece.
 *
 * @param input - Closet, wear history, weather and date.
 * @param anchorId - The garment to build around.
 * @returns Up to three looks that each contain it, with different partner pieces where the
 * closet allows, plus the anchor and whether it is in the wash.
 * @remarks The chosen piece's own freshness is ignored (the member asked for it). A piece in
 * the wash returns no looks. A top or bottom anchors a top + bottom look; a dress, co-ord set,
 * saree or lehenga anchors a one-piece look; a blouse anchors a saree or lehenga look; footwear
 * is built into the look; an overshirt, jacket or dupatta becomes the look's layer.
 */
export function styleThisPiece(input: StylistInput, anchorId: string): PieceStyling {
  const anchor = input.garments.find((g) => g.id === anchorId) ?? null;
  if (!anchor) return { outfits: [], anchor: null, anchorInWash: false };
  if (anchor.in_wash) return { outfits: [], anchor, anchorInWash: true };
  const prepared = prepare(input, anchor.id);
  const isLayerOnly = anchor.category === 'overshirt' || anchor.category === 'jacket';
  // A layer-only anchor styles the day's best looks and carries the anchor as the extra layer.
  const candidates = buildCandidates(input, isLayerOnly ? null : anchor);
  const layers = layersOf(prepared);
  const outfits = candidates.map((c) => toOutfit(c, input, anchor, layers.length > 0)).sort(byScore);
  return { outfits: withLayers(diversify(outfits, 3, 1, anchor.id), layers, input, anchor), anchor, anchorInWash: false };
}
