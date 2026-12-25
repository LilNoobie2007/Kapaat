/**
 * Pan-India Trip Capsule solver: picks the fewest pieces that still make a different,
 * weather-right outfit for every day, and builds the packing checklist.
 * Pure; depends on the stylist engine, weather types and garment types.
 *
 * HOW IT WORKS
 *  1. Every trip day gets weather (the forecast, or the last forecast day marked
 *     "estimated" when the trip reaches past it).
 *  2. The engine ranks looks per day; pieces that keep appearing are the capsule candidates.
 *  3. A capsule is grown greedily from the best look, always adding the piece that unlocks
 *     the most new distinct looks, until there are at least as many looks as days.
 *  4. Pieces that are not needed are pruned back out.
 *  5. Each day then gets the best look for its own weather that has not been used yet.
 */
import type { Garment } from '../types/garment';
import { groupOf } from '../types/taxonomy';
import type { ToneId } from '../types/profile';
import { rankOutfits, type Outfit } from './stylistEngine';
import type { Conditions, Forecast } from './weather';

/** Most days a trip may span. */
export const MAX_TRIP_DAYS = 14;

/** One day of the trip. */
export interface TripDay {
  /** Local date, `YYYY-MM-DD`. */
  date: string;
  /** Weather to dress for. */
  conditions: Conditions;
  /** Overnight low in degrees Celsius. */
  minC: number;
  /** True when the date is beyond the forecast and the last forecast day stands in. */
  estimated: boolean;
}

/** A solved capsule. */
export interface Capsule {
  /** The pieces to pack (looks' pieces plus layers), in category order. */
  pieces: Garment[];
  /** The look for each day. */
  days: Array<{ date: string; outfit: Outfit }>;
  /** How many different looks the packed pieces can make in total. */
  outfitsPossible: number;
  /** True when the closet was too small for a different look every day. */
  repeats: boolean;
}

/** One line of the packing checklist. */
export interface ChecklistItem {
  /** Stable id (`g:<garmentId>` for a piece, `e:<key>` for an essential). */
  id: string;
  /** Label to show. */
  label: string;
  /** Whether it is packed. */
  checked: boolean;
  /** The garment, for piece lines. */
  garmentId?: string;
}

const DAY_MS = 86_400_000;

/**
 * Dates from start to end inclusive.
 *
 * @param start - First day, `YYYY-MM-DD`.
 * @param end - Last day, `YYYY-MM-DD`.
 * @returns The dates, at most {@link MAX_TRIP_DAYS}; empty when either is malformed or end precedes start.
 */
export function dateRange(start: string, end: string): string[] {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return [];
  const out: string[] = [];
  for (let t = a; t <= b && out.length < MAX_TRIP_DAYS; t += DAY_MS) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/**
 * Weather for each trip day.
 *
 * @param forecast - The destination's forecast.
 * @param start - First trip day.
 * @param end - Last trip day.
 * @returns One entry per day. Days past the end of the forecast reuse the last forecast day
 * and are marked `estimated`; days before it reuse the first.
 */
export function buildTripDays(forecast: Forecast, start: string, end: string): TripDay[] {
  const first = forecast.days[0];
  const last = forecast.days.at(-1);
  if (!first || !last) return [];
  return dateRange(start, end).map((date) => {
    const exact = forecast.days.find((d) => d.date === date);
    const day = exact ?? (date > last.date ? last : first);
    return { date, minC: day.minC, estimated: !exact, conditions: { tempC: day.maxC, humidity: day.humidity, rainChance: day.rainChance } };
  });
}

const mainKey = (outfit: Outfit): string => outfit.items.filter((g) => groupOf(g.category) !== 'footwear').map((g) => g.id).join('+');

function averageConditions(days: readonly TripDay[]): Conditions {
  const n = Math.max(1, days.length);
  return {
    tempC: days.reduce((s, d) => s + d.conditions.tempC, 0) / n,
    humidity: days.reduce((s, d) => s + d.conditions.humidity, 0) / n,
    rainChance: Math.max(0, ...days.map((d) => d.conditions.rainChance)),
  };
}

/**
 * Solves the capsule.
 *
 * @param garments - The closet.
 * @param days - Trip days from {@link buildTripDays}.
 * @returns The capsule, or `null` when the closet cannot make even one look.
 * @remarks Pieces in the wash are left out (a trip can be days away, but the closet cannot
 * promise they will be clean). Wear history is ignored so the answer depends only on the
 * closet and the weather. For trips longer than the closet can vary, `repeats` is true and
 * the best looks are reused. Typical size: a 5-day trip from a rich closet packs around
 * 6 to 9 pieces.
 */
export function solveCapsule(garments: readonly Garment[], days: readonly TripDay[]): Capsule | null {
  const eligible = garments.filter((g) => !g.in_wash);
  const first = days[0];
  if (!first || eligible.length === 0) return null;
  const today = first.date;
  const empty = new Map<string, string>();
  const rank = (pool: readonly Garment[], conditions: Conditions, limit: number): Outfit[] =>
    rankOutfits({ garments: pool, lastWorn: empty, conditions, today, seed: 'trip' }, limit);
  const avg = averageConditions(days);
  const need = days.length;

  // Candidates: pieces that the engine likes on at least one day, most-liked first.
  const frequency = new Map<string, number>();
  for (const day of days) {
    for (const outfit of rank(eligible, day.conditions, 12)) {
      outfit.items.forEach((g) => frequency.set(g.id, (frequency.get(g.id) ?? 0) + 1));
      if (outfit.layer) frequency.set(outfit.layer.garment.id, (frequency.get(outfit.layer.garment.id) ?? 0) + 1);
    }
  }
  const byId = new Map(eligible.map((g) => [g.id, g]));
  const candidates = [...frequency.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 40).map(([id]) => byId.get(id)!);
  const seedLook = rank(candidates, avg, 1)[0];
  if (!seedLook) return null;

  const looksFrom = (pool: readonly Garment[]): number => new Set(rank(pool, avg, 60).map(mainKey)).size;
  let chosen: Garment[] = [...seedLook.items];
  const order: string[] = chosen.map((g) => g.id);
  while (looksFrom(chosen) < need) {
    let best: { piece: Garment; looks: number; freq: number } | null = null;
    for (const piece of candidates) {
      if (chosen.some((g) => g.id === piece.id)) continue;
      const looks = looksFrom([...chosen, piece]);
      const freq = frequency.get(piece.id) ?? 0;
      if (!best || looks > best.looks || (looks === best.looks && freq > best.freq)) best = { piece, looks, freq };
    }
    if (!best || best.looks <= looksFrom(chosen)) {
      // No single piece unlocks anything new (for example a lone top needs a bottom): add the most-liked remaining piece.
      const next = candidates.find((p) => !chosen.some((g) => g.id === p.id));
      if (!next) break;
      chosen = [...chosen, next];
      order.push(next.id);
    } else {
      chosen = [...chosen, best.piece];
      order.push(best.piece.id);
    }
  }
  // Prune whatever is not pulling its weight, latest additions first.
  const target = Math.min(need, looksFrom(chosen));
  for (const id of [...order].reverse()) {
    const smaller = chosen.filter((g) => g.id !== id);
    if (smaller.length > 0 && looksFrom(smaller) >= target && rank(smaller, avg, 1).length > 0) chosen = smaller;
  }

  // Layers unlock no new main looks, so pruning never keeps them: add the best one the weather calls for.
  const addLayer = (allowed: readonly string[]): void => {
    if (chosen.some((g) => allowed.includes(g.category))) return;
    const layer = eligible
      .filter((g) => allowed.includes(g.category))
      .sort((a, b) => (frequency.get(b.id) ?? 0) - (frequency.get(a.id) ?? 0) || a.id.localeCompare(b.id))[0];
    if (layer) chosen = [...chosen, layer];
  };
  if (days.some((d) => d.conditions.tempC < 18)) addLayer(['jacket', 'overshirt']);
  else if (days.some((d) => d.conditions.humidity >= 70 || d.conditions.tempC >= 32)) addLayer(['overshirt', 'dupatta']);

  // Give each day its best unused look.
  const used = new Set<string>();
  let repeats = false;
  const assigned: Array<{ date: string; outfit: Outfit }> = [];
  for (const day of days) {
    const ranked = rank(chosen, day.conditions, 60);
    const fresh = ranked.find((o) => !used.has(mainKey(o)));
    const pick = fresh ?? ranked[assigned.length % Math.max(1, ranked.length)];
    if (!pick) return null;
    if (!fresh) repeats = true;
    used.add(mainKey(pick));
    assigned.push({ date: day.date, outfit: pick });
  }

  const packed = new Map<string, Garment>();
  assigned.forEach(({ outfit }) => {
    outfit.items.forEach((g) => packed.set(g.id, g));
    if (outfit.layer) packed.set(outfit.layer.garment.id, outfit.layer.garment);
  });
  const pieces = [...packed.values()].sort((a, b) => a.category.localeCompare(b.category) || a.id.localeCompare(b.id));
  return { pieces, days: assigned, outfitsPossible: new Set(rank(pieces, avg, 60).map(mainKey)).size, repeats };
}

const ESSENTIALS: Record<string, Record<ToneId, string>> = {
  charger: { editorial_en: 'Phone charger and power bank', mumbai_hinglish: 'Phone charger aur power bank', clean_hindi: 'फ़ोन चार्जर और पावर बैंक' },
  id: { editorial_en: 'ID and tickets', mumbai_hinglish: 'ID aur tickets', clean_hindi: 'पहचान-पत्र और टिकट' },
  toiletries: { editorial_en: 'Toiletries', mumbai_hinglish: 'Toiletries', clean_hindi: 'प्रसाधन सामग्री' },
  umbrella: { editorial_en: 'Compact umbrella or rain cover', mumbai_hinglish: 'Chhota umbrella ya rain cover', clean_hindi: 'छोटा छाता या रेन कवर' },
  sun: { editorial_en: 'Sunscreen and sunglasses', mumbai_hinglish: 'Sunscreen aur sunglasses', clean_hindi: 'सनस्क्रीन और धूप का चश्मा' },
  warm: { editorial_en: 'Warm socks and a muffler', mumbai_hinglish: 'Garam moze aur muffler', clean_hindi: 'गर्म मोज़े और मफ़लर' },
};

/**
 * Builds the packing checklist.
 *
 * @param capsule - The solved capsule.
 * @param days - Trip days.
 * @param tone - Language for the essentials.
 * @param garmentLabel - Display name for a garment (its category label).
 * @returns Every capsule piece, then essentials: charger, ID and toiletries always; an
 * umbrella when rain exceeds 40% on any day; sunscreen when any high reaches 32 degrees;
 * warm socks when any night falls below 12 degrees. Nothing is ticked.
 */
export function packingChecklist(capsule: Capsule, days: readonly TripDay[], tone: ToneId, garmentLabel: (g: Garment) => string): ChecklistItem[] {
  const items: ChecklistItem[] = capsule.pieces.map((g) => ({ id: `g:${g.id}`, label: garmentLabel(g), checked: false, garmentId: g.id }));
  const add = (key: string): void => void items.push({ id: `e:${key}`, label: ESSENTIALS[key]![tone], checked: false });
  add('charger');
  add('id');
  add('toiletries');
  if (days.some((d) => d.conditions.rainChance > 40)) add('umbrella');
  if (days.some((d) => d.conditions.tempC >= 32)) add('sun');
  if (days.some((d) => d.minC < 12)) add('warm');
  return items;
}

/**
 * Keeps ticks when a checklist is rebuilt.
 *
 * @param fresh - Newly built checklist.
 * @param old - The previous checklist.
 * @returns The fresh list with `checked` carried over for ids that still exist.
 */
export function carryTicks(fresh: readonly ChecklistItem[], old: readonly ChecklistItem[]): ChecklistItem[] {
  const ticked = new Set(old.filter((i) => i.checked).map((i) => i.id));
  return fresh.map((item) => ({ ...item, checked: ticked.has(item.id) }));
}
