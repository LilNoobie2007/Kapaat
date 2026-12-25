/**
 * Unit tests for flat-lay layout maths, poster content and trip persistence helpers. Depends on Vitest.
 */
import { describe, expect, it } from 'vitest';
import type { Garment } from '../types/garment';
import { dateStamp, fitContain, flatLayLayout, posterContent, WATERMARK_TEXT, type Rect } from './flatLayExporter';
import { readChecklist, readPlan, rehydrate, storePlan, toJson, tripFromRow } from './trips';
import type { Capsule } from './tripCapsule';

const AREA: Rect = { x: 84, y: 270, w: 912, h: 740 };
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w - 0.001 && b.x < a.x + a.w - 0.001 && a.y < b.y + b.h - 0.001 && b.y < a.y + a.h - 0.001;
const g = (id: string, hex: string, accent: string | null = null): Garment => ({
  id, user_id: 'u', category: 'shirt', fabric: 'cotton', fabric_weight: 'light', dominant_hex: hex, accent_hex: accent, occasion_tags: [], purchase_price_inr: null,
  in_wash: false, cutout_path: `c/${id}`, thumb_path: `t/${id}`, created_at: '', updated_at: '',
});

describe('flatLayLayout', () => {
  for (const n of [1, 2, 3, 4, 5]) {
    it(`gives ${n} cell(s) inside the area that never overlap`, () => {
      const cells = flatLayLayout(n, AREA);
      expect(cells).toHaveLength(n);
      cells.forEach((c) => {
        expect(c.x).toBeGreaterThanOrEqual(AREA.x - 0.001);
        expect(c.y).toBeGreaterThanOrEqual(AREA.y - 0.001);
        expect(c.x + c.w).toBeLessThanOrEqual(AREA.x + AREA.w + 0.001);
        expect(c.y + c.h).toBeLessThanOrEqual(AREA.y + AREA.h + 0.001);
      });
      cells.forEach((a, i) => cells.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
    });
  }
  it('clamps silly counts', () => {
    expect(flatLayLayout(0, AREA)).toHaveLength(1);
    expect(flatLayLayout(99, AREA)).toHaveLength(5);
  });
});

describe('fitContain', () => {
  it('centres and keeps the aspect ratio', () => {
    const cell: Rect = { x: 0, y: 0, w: 400, h: 400 };
    const fit = fitContain(200, 400, cell, 0);
    expect(fit.h).toBe(400);
    expect(fit.w).toBe(200);
    expect(fit.x).toBe(100);
    expect(fit.w / fit.h).toBeCloseTo(0.5);
  });
  it('respects padding and survives zero sizes', () => {
    const fit = fitContain(100, 100, { x: 0, y: 0, w: 200, h: 200 }, 20);
    expect(fit.w).toBe(160);
    expect(Number.isFinite(fitContain(0, 0, { x: 0, y: 0, w: 10, h: 10 }).w)).toBe(true);
  });
});

describe('poster content', () => {
  it('limits pieces to five and de-duplicates swatches', () => {
    const items = ['1', '2', '3', '4', '5', '6'].map((id) => g(id, '#AAAAAA', '#bbbbbb'));
    const { pieces, swatches } = posterContent(items);
    expect(pieces).toHaveLength(5);
    expect(swatches).toEqual(['#aaaaaa', '#bbbbbb']);
  });
  it('stamps the Mumbai date in capitals', () => {
    expect(dateStamp('2026-12-24')).toBe('THURSDAY, 24 DECEMBER 2026');
    expect(dateStamp('nonsense')).toBe('nonsense');
  });
  it('carries the exact watermark required by the brand', () => {
    expect(WATERMARK_TEXT).toBe('CURATED ON Kapaat · BY KEVIN MAKWANA');
  });
});

describe('saved trips', () => {
  const closet = [g('a', '#111111'), g('b', '#222222'), g('c', '#333333')];
  const capsule: Capsule = {
    pieces: closet,
    days: [{ date: '2026-08-01', outfit: { id: 'a+b', items: [closet[0]!, closet[1]!], layer: { garment: closet[2]!, reason: 'cold' }, score: 3, harmony: 'single', notes: [] } }],
    outfitsPossible: 4,
    repeats: false,
  };
  it('round-trips a plan through JSON', () => {
    const plan = readPlan(toJson(storePlan(capsule)))!;
    expect(plan.pieces).toEqual(['a', 'b', 'c']);
    const back = rehydrate(plan, closet);
    expect(back.days[0]!.outfit.items.map((i) => i.id)).toEqual(['a', 'b']);
    expect(back.days[0]!.outfit.layer?.garment.id).toBe('c');
    expect(back.outfitsPossible).toBe(4);
  });
  it('drops garments that were deleted since', () => {
    const back = rehydrate(storePlan(capsule), [closet[0]!, closet[2]!]);
    expect(back.pieces.map((p) => p.id)).toEqual(['a', 'c']);
    expect(back.days[0]!.outfit.items.map((i) => i.id)).toEqual(['a']);
    expect(rehydrate(storePlan(capsule), []).days).toEqual([]);
  });
  it('rejects malformed stored data without throwing', () => {
    expect(readPlan(null)).toBeNull();
    expect(readPlan({ days: 'x' })).toBeNull();
    expect(readChecklist('x')).toEqual([]);
    expect(readChecklist([{ id: 'e:id', label: 'ID', checked: true }, { nope: 1 }])).toEqual([{ id: 'e:id', label: 'ID', checked: true }]);
  });
  it('builds a trip from a row', () => {
    const trip = tripFromRow({
      id: 't', user_id: 'u', city: 'Jaipur', latitude: 26.9, longitude: 75.8, start_date: '2026-08-01', end_date: '2026-08-03',
      forecast: [{ date: '2026-08-01', minC: 20, estimated: false, conditions: { tempC: 30, humidity: 50, rainChance: 10 } }, { bad: true }],
      capsule: null, checklist: [], created_at: '',
    });
    expect(trip.place.name).toBe('Jaipur');
    expect(trip.days).toHaveLength(1);
    expect(trip.plan).toBeNull();
  });
});

describe('voice concierge helpers', () => {
  it('listens in Hindi only for Clean Hindi', async () => {
    const { recognitionLanguage, voiceErrorMessage } = await import('../hooks/useVoiceConcierge');
    expect(recognitionLanguage('clean_hindi')).toBe('hi-IN');
    expect(recognitionLanguage('mumbai_hinglish')).toBe('en-IN');
    expect(recognitionLanguage('editorial_en')).toBe('en-IN');
    expect(voiceErrorMessage('not-allowed', 'editorial_en')).toMatch(/microphone/i);
    expect(voiceErrorMessage('no-speech', 'clean_hindi')).toMatch(/[\u0900-\u097F]/);
    expect(voiceErrorMessage('x', 'mumbai_hinglish')).not.toMatch(/error|undefined/i);
  });
});
