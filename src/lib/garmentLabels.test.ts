/**
 * Unit tests for tagger prompts and label ranking. Depends on Vitest and the label
 * and taxonomy modules.
 */
import { describe, expect, it } from 'vitest';
import { CATEGORY_PROMPTS, FABRIC_PROMPTS, rankLabels } from './garmentLabels';
import { CATEGORIES, FABRICS } from '../types/taxonomy';

describe('prompt tables', () => {
  it('cover every category and fabric with unique prompts', () => {
    for (const category of CATEGORIES) expect(typeof CATEGORY_PROMPTS[category.id]).toBe('string');
    for (const fabric of FABRICS) expect(typeof FABRIC_PROMPTS[fabric]).toBe('string');
    expect(new Set(Object.values(CATEGORY_PROMPTS)).size).toBe(CATEGORIES.length);
    expect(new Set(Object.values(FABRIC_PROMPTS)).size).toBe(FABRICS.length);
  });
});

describe('rankLabels', () => {
  it('maps prompts back to ids, sorts and limits', () => {
    const ranked = rankLabels(
      CATEGORY_PROMPTS,
      [
        { label: CATEGORY_PROMPTS.jeans, score: 0.1 },
        { label: CATEGORY_PROMPTS.kurta, score: 0.7 },
        { label: 'something unknown', score: 0.9 },
        { label: CATEGORY_PROMPTS.shirt, score: 0.2 },
      ],
      2,
    );
    expect(ranked).toEqual([
      { id: 'kurta', score: 0.7 },
      { id: 'shirt', score: 0.2 },
    ]);
  });
});
