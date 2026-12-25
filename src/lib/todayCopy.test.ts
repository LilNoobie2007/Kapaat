/**
 * Unit tests for the concierge wording. Depends on Vitest and the copy module.
 */
import { describe, expect, it } from 'vitest';
import type { ToneId } from '../types/profile';
import type { Outfit } from './stylistEngine';
import { callName, conciergeLabels, greeting, layerLine, reasonChips, weatherHeadline } from './todayCopy';

const TONES: ToneId[] = ['editorial_en', 'mumbai_hinglish', 'clean_hindi'];
const outfit = (notes: Outfit['notes']): Outfit => ({ id: 'x', items: [], layer: null, score: 0, harmony: 'single', notes });

describe('callName', () => {
  it('prefers the nickname, then the first name', () => {
    expect(callName('Ash', 'Asha Mehta')).toBe('Ash');
    expect(callName(null, 'Asha Mehta')).toBe('Asha');
    expect(callName('  ', 'Asha Mehta')).toBe('Asha');
    expect(callName(null, null)).toBe('');
  });
});

describe('greeting', () => {
  it('follows Mumbai\'s time of day in every tone', () => {
    expect(greeting('editorial_en', 'Asha', 8)).toBe('Good morning, Asha');
    expect(greeting('editorial_en', 'Asha', 14)).toBe('Good afternoon, Asha');
    expect(greeting('editorial_en', 'Asha', 20)).toBe('Good evening, Asha');
    expect(greeting('editorial_en', 'Asha', 2)).toBe('Good evening, Asha');
    expect(greeting('mumbai_hinglish', 'Asha', 8)).toContain('Asha');
    expect(greeting('clean_hindi', 'Asha', 8)).toBe('सुप्रभात, Asha');
  });
  it('reads well without a name', () => {
    expect(greeting('editorial_en', '', 8)).toBe('Good morning');
    TONES.forEach((tone) => expect(greeting(tone, '', 9)).not.toMatch(/,\s*$|undefined/));
  });
});

describe('weatherHeadline', () => {
  it('uses the brand-contract Hinglish line for a humid, rainy day', () => {
    expect(weatherHeadline('mumbai_hinglish', 'Asha', { tempC: 29, humidity: 85, rainChance: 70 })).toContain('Arey Asha, aaj humidity high hai aur baarish ka scene hai');
  });
  it('has a sentence for every situation in every tone, with the name', () => {
    const days = [
      { tempC: 29, humidity: 85, rainChance: 70 }, { tempC: 25, humidity: 40, rainChance: 70 }, { tempC: 27, humidity: 80, rainChance: 10 },
      { tempC: 35, humidity: 40, rainChance: 0 }, { tempC: 10, humidity: 40, rainChance: 0 }, { tempC: 25, humidity: 40, rainChance: 0 },
    ];
    for (const tone of TONES) {
      const lines = days.map((d) => weatherHeadline(tone, 'Asha', d));
      expect(new Set(lines).size).toBe(6);
      lines.forEach((l) => expect(l).toContain('Asha'));
    }
    expect(weatherHeadline('clean_hindi', 'Asha', days[0]!)).toMatch(/[\u0900-\u097F]/);
  });
  it('says nothing when the weather is unknown', () => expect(weatherHeadline('editorial_en', 'Asha', null)).toBe(''));
});

describe('reasonChips', () => {
  it('shows at most three labelled reasons, most telling first, never a weakness', () => {
    const chips = reasonChips('editorial_en', outfit(['recent_repeat', 'harmony_clash', 'fresh_unworn', 'rain_dark_bottom', 'harmony_neutral_anchor', 'humid_breathable']));
    expect(chips).toEqual(['Dark for the rain', 'Breathable', 'Neutral anchor']);
    expect(reasonChips('editorial_en', outfit(['recent_repeat', 'harmony_clash', 'ac_layer']))).toEqual([]);
  });
  it('translates every chip', () => {
    const all = outfit(['style_anchor', 'fresh_unworn', 'harmony_monochrome']);
    expect(reasonChips('clean_hindi', all, 5).every((c) => /[\u0900-\u097F]/.test(c))).toBe(true);
    expect(reasonChips('mumbai_hinglish', all, 5)).toHaveLength(3);
  });
});

describe('layerLine and labels', () => {
  it('names the layer and why', () => {
    expect(layerLine('editorial_en', { category: 'overshirt', reason: 'ac' })).toBe('Carry the Overshirt for the AC');
    expect(layerLine('mumbai_hinglish', { category: 'dupatta', reason: 'ac' })).toContain('Dupatta / Stole');
    expect(layerLine('editorial_en', { category: 'jacket', reason: 'cold' })).toContain('Jacket');
  });
  it('labels buttons in each tone', () => {
    expect(conciergeLabels('editorial_en').wear).toBe('Wear this');
    expect(conciergeLabels('mumbai_hinglish').worn).toBe('Aaj pehna');
    expect(conciergeLabels('clean_hindi').shuffle).toBe('बदलें');
  });
});
