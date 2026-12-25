/**
 * Unit tests for the three-tone stylist notes. Depends on Vitest and the copy module.
 */
import { describe, expect, it } from 'vitest';
import type { Garment } from '../types/garment';
import type { ToneId } from '../types/profile';
import type { NoteCode, Outfit } from './stylistEngine';
import { colourSentence, freshnessSentence, stylistNote, weatherSentence, type NoteContext } from './stylistCopy';

const TONES: ToneId[] = ['editorial_en', 'mumbai_hinglish', 'clean_hindi'];
const g = (id: string, category: Garment['category'], hex: string): Garment => ({
  id, user_id: 'u', category, fabric: 'cotton', fabric_weight: 'light', dominant_hex: hex, accent_hex: null, occasion_tags: [], purchase_price_inr: null,
  in_wash: false, cutout_path: 'c', thumb_path: 't', created_at: '', updated_at: '',
});
const outfit = (items: Garment[], harmony: Outfit['harmony'], notes: NoteCode[] = []): Outfit => ({ id: 'x', items, layer: null, score: 0, harmony, notes });
const ctx = (tone: ToneId, o: Outfit, idle: [string, number | null][] = []): NoteContext => ({ tone, outfit: o, idleDays: new Map(idle) });
const shirt = g('s', 'shirt', '#9cc8ee');
const chinos = g('c', 'chinos', '#1f2a5c');
const shoes = g('f', 'sneakers', '#fafafa');

describe('weatherSentence', () => {
  it('speaks to the weather reason, in each tone', () => {
    const o = outfit([shirt, chinos], 'monochrome', ['rain_dark_bottom']);
    expect(weatherSentence(ctx('editorial_en', o))).toContain('rain');
    expect(weatherSentence(ctx('mumbai_hinglish', o))).toContain('baarish');
    expect(weatherSentence(ctx('clean_hindi', o))).toMatch(/बारिश/);
  });
  it('is empty without a weather reason', () => {
    expect(weatherSentence(ctx('editorial_en', outfit([shirt], 'single')))).toBe('');
  });
  it('prefers rain over humidity', () => {
    expect(weatherSentence(ctx('editorial_en', outfit([shirt], 'single', ['humid_breathable', 'rain_dark_bottom'])))).toContain('rain');
  });
});

describe('colourSentence', () => {
  it('names the colours and the relationship', () => {
    const s = colourSentence(ctx('editorial_en', outfit([shirt, chinos, shoes], 'monochrome')));
    expect(s).toContain('Blue');
    expect(s).toContain('tonal');
  });
  it('adds the light-dark contrast remark when notable', () => {
    expect(colourSentence(ctx('editorial_en', outfit([g('a', 'shirt', '#fafafa'), g('b', 'trousers', '#1c1917')], 'neutral_anchor')))).toContain('light-against-dark');
    expect(colourSentence(ctx('editorial_en', outfit([g('a', 'shirt', '#9cc8ee'), g('b', 'trousers', '#d9c8a9')], 'analogous')))).toContain('soft contrast');
  });
  it('says nothing for a clash or a single piece', () => {
    expect(colourSentence(ctx('editorial_en', outfit([shirt, chinos], 'clash')))).toBe('');
    expect(colourSentence(ctx('editorial_en', outfit([shirt], 'single')))).toBe('');
  });
  it('uses native colour words', () => {
    expect(colourSentence(ctx('clean_hindi', outfit([shirt, chinos], 'monochrome')))).toContain('नीला');
    expect(colourSentence(ctx('mumbai_hinglish', outfit([shirt, g('x', 'trousers', '#c0392b')], 'complementary')))).toMatch(/neela aur lal/);
  });
  it('covers every relationship in every tone without leaking placeholders', () => {
    for (const kind of ['neutral_anchor', 'monochrome', 'earth_tone', 'complementary', 'analogous'] as const) {
      for (const tone of TONES) {
        const s = colourSentence(ctx(tone, outfit([shirt, chinos], kind)));
        expect(s, `${kind}/${tone}`).not.toBe('');
        expect(s).not.toMatch(/undefined|\$\{|\[object/);
      }
    }
  });
});

describe('freshnessSentence', () => {
  const o = outfit([shirt, chinos, shoes], 'monochrome');
  it('celebrates a piece never worn', () => {
    expect(freshnessSentence(ctx('editorial_en', o, [['s', 3]]))).toContain('first outing');
    expect(freshnessSentence(ctx('mumbai_hinglish', o, [['s', 3]]))).toContain('pehla outing');
  });
  it('notes a piece that has rested 21 days or more, naming the longest rest', () => {
    const s = freshnessSentence(ctx('editorial_en', o, [['s', 25], ['c', 40]]));
    expect(s).toContain('40 days');
    expect(s).toContain('Chinos');
    expect(freshnessSentence(ctx('clean_hindi', o, [['s', 25], ['c', 40]]))).toContain('40 दिन');
  });
  it('gently notes a piece worn in the last four days', () => {
    expect(freshnessSentence(ctx('editorial_en', o, [['s', 2], ['c', 10]]))).toContain('2 days ago');
    expect(freshnessSentence(ctx('editorial_en', o, [['s', 1], ['c', 10]]))).toContain('yesterday');
    expect(freshnessSentence(ctx('mumbai_hinglish', o, [['s', 3], ['c', 10]]))).toContain('3 din pehle');
  });
  it('says nothing when nothing stands out, and ignores footwear', () => {
    expect(freshnessSentence(ctx('editorial_en', o, [['s', 10], ['c', 12]]))).toBe('');
    expect(freshnessSentence(ctx('editorial_en', o, [['s', 10], ['c', 12], ['f', 60]]))).toBe('');
    expect(freshnessSentence(ctx('editorial_en', o, [['s', 10], ['c', 12], ['f', null]]))).toBe('');
  });
});

describe('stylistNote', () => {
  it('reads weather, colour and freshness together', () => {
    const o = outfit([shirt, chinos], 'monochrome', ['rain_dark_bottom']);
    const note = stylistNote(ctx('editorial_en', o, [['s', 30], ['c', 5]]));
    expect(note).toContain('rain');
    expect(note).toContain('tonal');
    expect(note).toContain('30 days');
    expect(note.split('. ').length).toBeGreaterThanOrEqual(3);
  });
  it('is empty when there is nothing true to say', () => {
    expect(stylistNote(ctx('editorial_en', outfit([chinos], 'single'), [['c', 10]]))).toBe('');
  });
  it('is Devanagari in Hindi', () => {
    expect(stylistNote(ctx('clean_hindi', outfit([shirt, chinos], 'monochrome', ['humid_breathable']), [['s', 30]]))).toMatch(/[\u0900-\u097F]/);
  });
});
