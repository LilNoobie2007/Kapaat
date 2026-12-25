/**
 * Garment taxonomy shared by the database types, the closet and the stylist.
 * No runtime dependencies. Must stay in step with the CHECK constraints in
 * supabase/migrations/001_init.sql (a unit test enforces this).
 */

/**
 * Every supported garment category, Indian and Western, with its display label and
 * the closet filter group it belongs to.
 *
 * @remarks `dupatta` covers dupattas and stoles. `co_ord_set` is grouped as Western.
 */
export const CATEGORIES = [
  { id: 'kurta', label: 'Kurta', group: 'indian' },
  { id: 'kurti', label: 'Kurti', group: 'indian' },
  { id: 'palazzo', label: 'Palazzo', group: 'indian' },
  { id: 'saree', label: 'Saree', group: 'indian' },
  { id: 'blouse', label: 'Blouse', group: 'indian' },
  { id: 'lehenga', label: 'Lehenga', group: 'indian' },
  { id: 'dupatta', label: 'Dupatta / Stole', group: 'indian' },
  { id: 'co_ord_set', label: 'Co-ord Set', group: 'western' },
  { id: 'overshirt', label: 'Overshirt', group: 'western' },
  { id: 'shirt', label: 'Shirt', group: 'western' },
  { id: 't_shirt', label: 'T-Shirt', group: 'western' },
  { id: 'jeans', label: 'Jeans', group: 'western' },
  { id: 'chinos', label: 'Chinos', group: 'western' },
  { id: 'trousers', label: 'Trousers', group: 'western' },
  { id: 'dress', label: 'Dress', group: 'western' },
  { id: 'jacket', label: 'Jacket', group: 'western' },
  { id: 'sneakers', label: 'Sneakers', group: 'footwear' },
  { id: 'loafers', label: 'Loafers', group: 'footwear' },
  { id: 'kolhapuris', label: 'Kolhapuris', group: 'footwear' },
  { id: 'juttis', label: 'Juttis', group: 'footwear' },
  { id: 'sandals', label: 'Sandals', group: 'footwear' },
] as const;

/**
 * Identifier of a garment category.
 *
 * @remarks Derived from {@link CATEGORIES} so the list and the type cannot drift.
 */
export type GarmentCategory = (typeof CATEGORIES)[number]['id'];

/**
 * Supported fabrics.
 *
 * @remarks Cotton, linen and rayon-like blends are the breathable picks the
 * Humidity + AC Layering rule favours (Milestone 5).
 */
export const FABRICS = ['cotton', 'linen', 'silk', 'denim', 'synthetic', 'wool'] as const;

/** One of the supported fabrics. */
export type Fabric = (typeof FABRICS)[number];

/** Fabric weights, lightest first, as offered by the closet filter and detail sheet. */
export const FABRIC_WEIGHTS = ['light', 'medium', 'heavy'] as const;

/** Coarse fabric weight used by the closet filter. */
export type FabricWeight = (typeof FABRIC_WEIGHTS)[number];

/** Closet filter group of a category: Indian, Western or Footwear. */
export type CategoryGroup = (typeof CATEGORIES)[number]['group'];

/** Display label for each fabric. */
export const FABRIC_LABELS: Record<Fabric, string> = {
  cotton: 'Cotton',
  linen: 'Linen',
  silk: 'Silk',
  denim: 'Denim',
  synthetic: 'Synthetic',
  wool: 'Wool',
};

/** Display label for each fabric weight. */
export const WEIGHT_LABELS: Record<FabricWeight, string> = { light: 'Light', medium: 'Medium', heavy: 'Heavy' };

/** Display label for each closet group. */
export const GROUP_LABELS: Record<CategoryGroup, string> = { indian: 'Indian', western: 'Western', footwear: 'Footwear' };

/**
 * Display label of a category.
 *
 * @param id - Category id.
 * @returns The human label, for example "Dupatta / Stole".
 */
export function categoryLabel(id: GarmentCategory): string {
  return CATEGORIES.find((category) => category.id === id)?.label ?? id;
}

/**
 * Closet filter group of a category.
 *
 * @param id - Category id.
 * @returns `indian`, `western` or `footwear`.
 */
export function groupOf(id: GarmentCategory): CategoryGroup {
  return CATEGORIES.find((category) => category.id === id)?.group ?? 'western';
}

/**
 * Typical weight for a fabric, used as the starting value when a piece is added.
 *
 * @param fabric - The fabric, or null when unknown.
 * @returns A weight, or null when the fabric is unknown.
 * @remarks Cotton, linen and silk are usually light; synthetics medium; denim and wool
 * heavy. It is only a default: the detail sheet lets the member correct it.
 */
export function suggestedWeight(fabric: Fabric | null): FabricWeight | null {
  switch (fabric) {
    case 'cotton':
    case 'linen':
    case 'silk':
      return 'light';
    case 'synthetic':
      return 'medium';
    case 'denim':
    case 'wool':
      return 'heavy';
    case null:
      return null;
  }
}

/** Social group a look was worn with, powering Repeat Guard (Milestone 6). */
export type SocialGroup = 'college_gang' | 'office' | 'family' | 'date';
