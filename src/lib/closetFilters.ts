/**
 * Pure filtering for the closet: group, laundry state, fabric weight and colour family.
 * Depends on the garment and taxonomy types and the colour-family module.
 */
import type { Garment } from '../types/garment';
import { groupOf, type CategoryGroup, type FabricWeight } from '../types/taxonomy';
import { colorFamilyOf, type ColorFamily } from './colorFamily';

/**
 * The closet's current filter selection.
 *
 * @remarks Every field is independent and filters combine with AND. `all` / `null`
 * mean "no restriction".
 */
export interface ClosetFilters {
  /** Indian, Western, Footwear, or everything. */
  group: 'all' | CategoryGroup;
  /** Only clean pieces, only pieces in the wash, or both. */
  wash: 'all' | 'clean' | 'in_wash';
  /** One fabric weight, or any. */
  weight: FabricWeight | null;
  /** One colour family, or any. */
  color: ColorFamily | null;
}

/** No restrictions. */
export const DEFAULT_FILTERS: ClosetFilters = { group: 'all', wash: 'all', weight: null, color: null };

/**
 * Whether any restriction is active.
 *
 * @param filters - Current selection.
 * @returns True when at least one filter narrows the list.
 */
export function isFiltering(filters: ClosetFilters): boolean {
  return filters.group !== 'all' || filters.wash !== 'all' || filters.weight !== null || filters.color !== null;
}

/**
 * Applies the filters.
 *
 * @param garments - The whole closet.
 * @param filters - Current selection.
 * @returns The matching garments, in their original order; the input is not modified.
 */
export function applyFilters(garments: readonly Garment[], filters: ClosetFilters): Garment[] {
  return garments.filter((garment) => {
    if (filters.group !== 'all' && groupOf(garment.category) !== filters.group) return false;
    if (filters.wash === 'clean' && garment.in_wash) return false;
    if (filters.wash === 'in_wash' && !garment.in_wash) return false;
    if (filters.weight && garment.fabric_weight !== filters.weight) return false;
    if (filters.color && colorFamilyOf(garment.dominant_hex) !== filters.color) return false;
    return true;
  });
}

/**
 * Colour families that actually occur in the closet.
 *
 * @param garments - The whole closet.
 * @returns Each present family with its count, most common first (ties by name), so the
 * filter shows only swatches that can match something.
 */
export function colorFamiliesPresent(garments: readonly Garment[]): { family: ColorFamily; count: number }[] {
  const counts = new Map<ColorFamily, number>();
  for (const garment of garments) {
    const family = colorFamilyOf(garment.dominant_hex);
    counts.set(family, (counts.get(family) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([family, count]) => ({ family, count }))
    .sort((a, b) => b.count - a.count || a.family.localeCompare(b.family));
}

/**
 * Number of pieces currently in the wash.
 *
 * @param garments - The whole closet.
 * @returns The count.
 */
export function washCount(garments: readonly Garment[]): number {
  return garments.filter((garment) => garment.in_wash).length;
}
