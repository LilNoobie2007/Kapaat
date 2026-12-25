/**
 * Unit tests for closet filtering. Depends on Vitest and the filter module.
 */
import { describe, expect, it } from 'vitest';
import type { Garment } from '../types/garment';
import { DEFAULT_FILTERS, applyFilters, colorFamiliesPresent, isFiltering, washCount } from './closetFilters';

const make = (id: string, over: Partial<Garment>): Garment => ({
  id, user_id: 'u', category: 'kurta', fabric: 'cotton', fabric_weight: 'light', dominant_hex: '#1f2a5c', accent_hex: null,
  occasion_tags: [], purchase_price_inr: null, in_wash: false, cutout_path: 'u/c', thumb_path: 'u/t', created_at: '', updated_at: '', ...over,
});

const closet: Garment[] = [
  make('kurta-navy', {}),
  make('saree-red', { category: 'saree', dominant_hex: '#c0392b', fabric: 'silk', in_wash: true }),
  make('jeans', { category: 'jeans', fabric: 'denim', fabric_weight: 'heavy', dominant_hex: '#3a5f8a' }),
  make('shirt-white', { category: 'shirt', fabric_weight: 'light', dominant_hex: '#fafafa', in_wash: true }),
  make('jutti', { category: 'juttis', fabric: null, fabric_weight: null, dominant_hex: '#a6894b' }),
];
const ids = (list: Garment[]): string[] => list.map((g) => g.id);

describe('applyFilters', () => {
  it('returns everything with no filters, without changing the input', () => {
    expect(ids(applyFilters(closet, DEFAULT_FILTERS))).toHaveLength(5);
    expect(isFiltering(DEFAULT_FILTERS)).toBe(false);
  });

  it('filters by Indian, Western and Footwear', () => {
    expect(ids(applyFilters(closet, { ...DEFAULT_FILTERS, group: 'indian' }))).toEqual(['kurta-navy', 'saree-red']);
    expect(ids(applyFilters(closet, { ...DEFAULT_FILTERS, group: 'western' }))).toEqual(['jeans', 'shirt-white']);
    expect(ids(applyFilters(closet, { ...DEFAULT_FILTERS, group: 'footwear' }))).toEqual(['jutti']);
  });

  it('separates clean pieces from the wash', () => {
    expect(ids(applyFilters(closet, { ...DEFAULT_FILTERS, wash: 'in_wash' }))).toEqual(['saree-red', 'shirt-white']);
    expect(ids(applyFilters(closet, { ...DEFAULT_FILTERS, wash: 'clean' }))).toEqual(['kurta-navy', 'jeans', 'jutti']);
  });

  it('filters by fabric weight and colour family', () => {
    expect(ids(applyFilters(closet, { ...DEFAULT_FILTERS, weight: 'heavy' }))).toEqual(['jeans']);
    expect(ids(applyFilters(closet, { ...DEFAULT_FILTERS, color: 'blue' }))).toEqual(['kurta-navy', 'jeans']);
  });

  it('combines filters with AND', () => {
    const picked = applyFilters(closet, { group: 'western', wash: 'clean', weight: null, color: 'blue' });
    expect(ids(picked)).toEqual(['jeans']);
    expect(isFiltering({ group: 'western', wash: 'all', weight: null, color: null })).toBe(true);
  });
});

describe('closet summaries', () => {
  it('lists only colour families that occur, most common first', () => {
    const families = colorFamiliesPresent(closet);
    expect(families[0]).toEqual({ family: 'blue', count: 2 });
    expect(families.map((f) => f.family)).toEqual(['blue', 'beige', 'red', 'white']);
  });

  it('counts pieces in the wash', () => {
    expect(washCount(closet)).toBe(2);
  });
});
