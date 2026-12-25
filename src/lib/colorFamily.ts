/**
 * Maps any colour to one of twelve everyday colour families for the closet filter.
 * Depends on `culori` for the OKLCH conversion; the thresholds are perceptual.
 */
import { converter, parse } from 'culori';

const toOklch = converter('oklch');

/** The twelve families offered as filter swatches. */
export const COLOR_FAMILIES = [
  'black',
  'white',
  'grey',
  'beige',
  'brown',
  'red',
  'pink',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
] as const;

/** One colour family. */
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

/** Display label of each family. */
export const FAMILY_LABELS: Record<ColorFamily, string> = {
  black: 'Black',
  white: 'White',
  grey: 'Grey',
  beige: 'Beige',
  brown: 'Brown',
  red: 'Red',
  pink: 'Pink',
  orange: 'Orange',
  yellow: 'Yellow',
  green: 'Green',
  blue: 'Blue',
  purple: 'Purple',
};

/** Representative swatch colour of each family, for the filter dots. */
export const FAMILY_SWATCH: Record<ColorFamily, string> = {
  black: '#1c1917',
  white: '#fdfbf7',
  grey: '#8a8a8a',
  beige: '#d9c8a9',
  brown: '#6b4a35',
  red: '#b3322a',
  pink: '#eab0bf',
  orange: '#d9772b',
  yellow: '#e3b93c',
  green: '#3c7a4a',
  blue: '#2f5d9f',
  purple: '#7a4fa3',
};

/**
 * Classifies a colour into a family.
 *
 * @param hex - Colour as `#rrggbb`.
 * @returns The family; unparseable input counts as `grey`.
 * @remarks Works in OKLCH (lightness `l`, chroma `c`, hue `h` in degrees):
 * - chroma below 0.03 is achromatic: black under 0.28 lightness, white over 0.93, else grey;
 * - low-chroma warm hues (35 to 105 degrees) are beige when light and brown when dark;
 * - dark orange-hues (35 to 65 degrees, lightness under 0.5) are brown, so rust reads brown;
 * - reds and pinks share hue 340 to 35 degrees, split at lightness 0.78 and at 12 degrees;
 * - the rest are hue bands: orange to 65, yellow to 105, green to 190, blue to 280,
 *   purple to 340. Olive therefore lands in green and teal in blue.
 */
export function colorFamilyOf(hex: string): ColorFamily {
  const color = toOklch(parse(hex));
  if (!color) return 'grey';
  const { l, c } = color;
  const h = (((color.h ?? 0) % 360) + 360) % 360;

  if (c < 0.03) {
    if (l < 0.28) return 'black';
    if (l > 0.93) return 'white';
    return 'grey';
  }
  if (h >= 35 && h < 105 && c < 0.1) return l >= 0.62 ? 'beige' : 'brown';
  if (h >= 35 && h < 65 && l < 0.5) return 'brown';
  if (h >= 340 || h < 12) return 'pink';
  if (h < 35) return l >= 0.78 ? 'pink' : 'red';
  if (h < 65) return 'orange';
  if (h < 105) return 'yellow';
  if (h < 190) return 'green';
  if (h < 280) return 'blue';
  return 'purple';
}
