/**
 * Closet analytics: the Color DNA swatch wheel and the ₹ cost-per-wear leaderboard.
 * Pure; depends on the garment type, colour families and wear rows.
 */
import type { Garment } from '../types/garment';
import { colorFamilyOf, type ColorFamily } from './colorFamily';
import type { WearRow } from './wearLog';

/** One slice of the colour wheel. */
export interface WheelSegment {
  /** The colour family. */
  family: ColorFamily;
  /** Pieces in the family. */
  count: number;
  /** Share of the closet, 0 to 1. */
  share: number;
  /** Start angle in degrees, clockwise from twelve o'clock. */
  start: number;
  /** End angle in degrees. */
  end: number;
}

/**
 * Builds the colour wheel.
 *
 * @param garments - The closet (pieces in the wash count too).
 * @returns One segment per colour family present, largest first (ties by family name),
 * covering exactly 360 degrees. Empty for an empty closet.
 */
export function colorWheel(garments: readonly Garment[]): WheelSegment[] {
  const counts = new Map<ColorFamily, number>();
  for (const garment of garments) {
    const family = colorFamilyOf(garment.dominant_hex);
    counts.set(family, (counts.get(family) ?? 0) + 1);
  }
  const total = garments.length;
  const ordered = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  let angle = 0;
  return ordered.map(([family, count], index) => {
    const share = count / total;
    const start = angle;
    angle = index === ordered.length - 1 ? 360 : angle + share * 360;
    return { family, count, share, start, end: angle };
  });
}

/**
 * SVG path of a donut slice.
 *
 * @param cx - Centre x.
 * @param cy - Centre y.
 * @param outer - Outer radius.
 * @param inner - Inner radius.
 * @param start - Start angle in degrees, clockwise from twelve o'clock.
 * @param end - End angle in degrees.
 * @returns A closed path. A slice covering the whole circle is drawn as two half-turns,
 * because a single arc from a point to itself draws nothing.
 */
export function arcPath(cx: number, cy: number, outer: number, inner: number, start: number, end: number): string {
  const point = (r: number, deg: number): string => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(cx + r * Math.cos(rad)).toFixed(2)} ${(cy + r * Math.sin(rad)).toFixed(2)}`;
  };
  if (end - start >= 359.999) {
    const mid = start + 180;
    return `M ${point(outer, start)} A ${outer} ${outer} 0 1 1 ${point(outer, mid)} A ${outer} ${outer} 0 1 1 ${point(outer, start)} Z M ${point(inner, start)} A ${inner} ${inner} 0 1 0 ${point(inner, mid)} A ${inner} ${inner} 0 1 0 ${point(inner, start)} Z`;
  }
  const large = end - start > 180 ? 1 : 0;
  return `M ${point(outer, start)} A ${outer} ${outer} 0 ${large} 1 ${point(outer, end)} L ${point(inner, end)} A ${inner} ${inner} 0 ${large} 0 ${point(inner, start)} Z`;
}

/** One line of the cost-per-wear leaderboard. */
export interface CpwEntry {
  /** The piece. */
  garment: Garment;
  /** Purchase price in rupees. */
  price: number;
  /** Distinct days it has been worn. */
  wears: number;
  /** Rupees per wear (price divided by wears; the full price when never worn). */
  cpw: number;
}

/**
 * Counts distinct days each garment was worn.
 *
 * @param rows - The wear history.
 * @returns Garment id to number of distinct days worn (duplicates on one day count once).
 */
export function wearCounts(rows: readonly WearRow[]): Map<string, number> {
  const days = new Map<string, Set<string>>();
  for (const row of rows) days.set(row.garment_id, (days.get(row.garment_id) ?? new Set<string>()).add(row.worn_on));
  return new Map([...days].map(([id, set]) => [id, set.size]));
}

/**
 * Builds the cost-per-wear leaderboard.
 *
 * @param garments - The closet.
 * @param counts - Wear counts from {@link wearCounts}.
 * @returns `ranked`: priced pieces that have been worn, lowest rupees-per-wear first (the
 * best value), ties by more wears. `waiting`: priced pieces never worn, dearest first, so the
 * member sees what most needs an outing. Pieces with no price are left out.
 */
export function costPerWear(garments: readonly Garment[], counts: ReadonlyMap<string, number>): { ranked: CpwEntry[]; waiting: CpwEntry[] } {
  const ranked: CpwEntry[] = [];
  const waiting: CpwEntry[] = [];
  for (const garment of garments) {
    const price = garment.purchase_price_inr;
    if (price === null || price <= 0) continue;
    const wears = counts.get(garment.id) ?? 0;
    if (wears === 0) waiting.push({ garment, price, wears, cpw: price });
    else ranked.push({ garment, price, wears, cpw: Math.round((price / wears) * 100) / 100 });
  }
  ranked.sort((a, b) => a.cpw - b.cpw || b.wears - a.wears || a.garment.id.localeCompare(b.garment.id));
  waiting.sort((a, b) => b.price - a.price || a.garment.id.localeCompare(b.garment.id));
  return { ranked, waiting };
}
