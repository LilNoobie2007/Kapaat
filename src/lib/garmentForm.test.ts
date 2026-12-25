/**
 * Unit tests for the detail sheet's form logic and the taxonomy helpers it relies on.
 * Depends on Vitest and the form and taxonomy modules.
 */
import { describe, expect, it } from 'vitest';
import type { Garment } from '../types/garment';
import { categoryLabel, groupOf, suggestedWeight } from '../types/taxonomy';
import {
  MAX_TAGS,
  addCustomTag,
  buildPatch,
  draftFrom,
  formatRupees,
  normalizeTag,
  parsePrice,
  toggleTag,
} from './garmentForm';

const garment: Garment = {
  id: 'g1', user_id: 'u', category: 'kurta', fabric: 'cotton', fabric_weight: 'light', dominant_hex: '#1f2a5c', accent_hex: null,
  occasion_tags: ['office', 'casual'], purchase_price_inr: 1499, in_wash: false, cutout_path: 'u/c', thumb_path: 'u/t', created_at: '', updated_at: '',
};

describe('tags', () => {
  it('normalises typed tags, keeping Devanagari', () => {
    expect(normalizeTag('  Family   Function! ')).toBe('family function');
    expect(normalizeTag('शादी')).toBe('शादी');
    expect(normalizeTag('!!!')).toBe('');
    expect(normalizeTag('x'.repeat(40))).toHaveLength(20);
  });

  it('toggles tags and respects the limit', () => {
    expect(toggleTag(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleTag(['a', 'b'], 'a')).toEqual(['b']);
    const full = Array.from({ length: MAX_TAGS }, (_, i) => `t${i}`);
    expect(toggleTag(full, 'extra')).toEqual(full);
  });

  it('adds custom tags once, cleaned', () => {
    expect(addCustomTag(['office'], ' Sangeet ')).toEqual(['office', 'sangeet']);
    expect(addCustomTag(['office'], 'OFFICE')).toEqual(['office']);
    expect(addCustomTag(['office'], '  ')).toEqual(['office']);
  });
});

describe('price', () => {
  it('reads rupee amounts', () => {
    expect(parsePrice('')).toEqual({ ok: true, value: null });
    expect(parsePrice('1,499')).toEqual({ ok: true, value: 1499 });
    expect(parsePrice('₹ 1499.5')).toEqual({ ok: true, value: 1499.5 });
    expect(parsePrice('Rs. 250')).toEqual({ ok: true, value: 250 });
  });

  it('rejects nonsense, negatives and amounts too large for the database', () => {
    for (const bad of ['abc', '-5', '12.345', '1e5', '100000000']) expect(parsePrice(bad)).toEqual({ ok: false });
  });

  it('formats with Indian grouping', () => {
    expect(formatRupees(1499)).toMatch(/1,499/);
    expect(formatRupees(1250000)).toMatch(/12,50,000/);
    expect(formatRupees(null)).toBe('');
  });
});

describe('buildPatch', () => {
  it('is empty when nothing changed, even if tags were reordered', () => {
    const draft = { ...draftFrom(garment), occasion_tags: ['casual', 'office'] };
    expect(buildPatch(garment, draft)).toEqual({ ok: true, patch: {} });
  });

  it('contains only what changed', () => {
    const draft = { ...draftFrom(garment), category: 'kurti' as const, fabric: null, price: '999', occasion_tags: ['festive'] };
    expect(buildPatch(garment, draft)).toEqual({
      ok: true,
      patch: { category: 'kurti', fabric: null, purchase_price_inr: 999, occasion_tags: ['festive'] },
    });
  });

  it('clears the price when the field is emptied and rejects a bad one', () => {
    expect(buildPatch(garment, { ...draftFrom(garment), price: '' })).toEqual({ ok: true, patch: { purchase_price_inr: null } });
    const bad = buildPatch(garment, { ...draftFrom(garment), price: 'lots' });
    expect(bad.ok).toBe(false);
  });
});

describe('taxonomy helpers', () => {
  it('labels and groups categories', () => {
    expect(categoryLabel('dupatta')).toBe('Dupatta / Stole');
    expect(groupOf('kolhapuris')).toBe('footwear');
    expect(groupOf('jeans')).toBe('western');
    expect(groupOf('saree')).toBe('indian');
  });

  it('suggests a weight from the fabric', () => {
    expect(suggestedWeight('linen')).toBe('light');
    expect(suggestedWeight('denim')).toBe('heavy');
    expect(suggestedWeight('synthetic')).toBe('medium');
    expect(suggestedWeight(null)).toBeNull();
  });
});
