/**
 * Unit tests for colour-family classification. Depends on Vitest and culori.
 */
import { describe, expect, it } from 'vitest';
import { COLOR_FAMILIES, FAMILY_SWATCH, colorFamilyOf, type ColorFamily } from './colorFamily';

const CASES: Array<[string, ColorFamily]> = [
  ['#1c1917', 'black'], ['#333333', 'grey'], ['#808080', 'grey'], ['#c4c4c4', 'grey'], ['#fafafa', 'white'], ['#f5f0e6', 'white'],
  ['#d9c8a9', 'beige'], ['#b08d57', 'beige'], ['#5a3d2b', 'brown'], ['#3b2418', 'brown'], ['#8b3a1e', 'brown'],
  ['#c0392b', 'red'], ['#6b1f2a', 'red'], ['#f4b6c2', 'pink'], ['#e0457b', 'pink'],
  ['#e67e22', 'orange'], ['#b85d3b', 'orange'], ['#f2c94c', 'yellow'], ['#c9a227', 'yellow'],
  ['#2e7d32', 'green'], ['#1f3a32', 'green'], ['#a8dcc4', 'green'], ['#6b6b2f', 'green'],
  ['#1f5fbf', 'blue'], ['#1f2a5c', 'blue'], ['#3a5f8a', 'blue'], ['#9cc8ee', 'blue'],
  ['#6a3d9a', 'purple'], ['#c9b8e8', 'purple'],
];

describe('colorFamilyOf', () => {
  for (const [hex, family] of CASES) {
    it(`${hex} is ${family}`, () => expect(colorFamilyOf(hex)).toBe(family));
  }

  it('treats unparseable input as grey', () => {
    expect(colorFamilyOf('not a colour')).toBe('grey');
  });

  it('puts each swatch colour back into its own family', () => {
    for (const family of COLOR_FAMILIES) expect(colorFamilyOf(FAMILY_SWATCH[family])).toBe(family);
  });
});
