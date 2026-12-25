/**
 * Unit tests for the zero-API Hinglish intent parser: English, Devanagari and Romanized
 * Hinglish, fuzzy spelling, slots, trips and the quick chips. Depends on Vitest.
 */
import { describe, expect, it } from 'vitest';
import type { ToneId } from '../types/profile';
import { editDistance, normalizeWord, parseUtterance, quickChips, tokenize } from './hinglishParser';

describe('normalisation', () => {
  it('collapses Romanized spelling variants', () => {
    expect(normalizeWord('Baarish')).toBe(normalizeWord('barish'));
    expect(normalizeWord('Laal')).toBe('lal');
    expect(normalizeWord('café')).toBe('cafe');
  });
  it('folds Devanagari variants and digits', () => {
    expect(normalizeWord('पहनूँ')).toBe(normalizeWord('पहनूं'));
    expect(normalizeWord('सफ़ेद')).toBe(normalizeWord('सफेद'));
    expect(normalizeWord('४')).toBe('4');
  });
  it('joins t-shirt and co-ord spellings', () => {
    expect(tokenize('my T-shirt and t shirt')).toEqual(['my', 'tshirt', 'and', 'tshirt']);
    expect(tokenize('Co-ord set')).toEqual([normalizeWord('coord')]);
  });
  it('measures edit distance', () => {
    expect(editDistance('kurta', 'kurte')).toBe(1);
    expect(editDistance('', 'abc')).toBe(3);
    expect(editDistance('same', 'same')).toBe(0);
  });
});

describe('suggest a look', () => {
  it('English: office look', () => {
    expect(parseUtterance('What should I wear to the office today?')).toMatchObject({ kind: 'suggest', wish: { occasion: 'office' }, language: 'en' });
  });
  it('Hinglish: aaj office ke liye kya pehnu', () => {
    const r = parseUtterance('aaj office ke liye kya pehnu?');
    expect(r).toMatchObject({ kind: 'suggest', wish: { occasion: 'office' }, language: 'hinglish' });
    expect(r.confidence).toBeGreaterThan(0.8);
  });
  it('Hindi: ऑफिस के लिए क्या पहनूँ', () => {
    expect(parseUtterance('ऑफिस के लिए क्या पहनूँ')).toMatchObject({ kind: 'suggest', wish: { occasion: 'office' }, language: 'hi' });
  });
  it('weather wishes in every script', () => {
    expect(parseUtterance('baarish ka scene hai, kya pehnu').wish.weather).toBe('rain');
    expect(parseUtterance('it is humid today').wish.weather).toBe('humid');
    expect(parseUtterance('आज बहुत उमस है').wish.weather).toBe('humid');
    expect(parseUtterance('बारिश वाला लुक').wish.weather).toBe('rain');
    expect(parseUtterance('garmi hai aaj').wish.weather).toBe('hot');
    expect(parseUtterance('bahut thand hai').wish.weather).toBe('cold');
  });
  it('finds colours and categories, with several slots at once', () => {
    expect(parseUtterance('blue kurta for a wedding').wish).toEqual({ color: 'blue', category: 'kurta', occasion: 'wedding' });
    expect(parseUtterance('shaadi ke liye lal saree').wish).toEqual({ occasion: 'wedding', color: 'red', category: 'saree' });
    expect(parseUtterance('सफेद शर्ट').wish).toEqual({ color: 'white', category: 'shirt' });
  });
  it('slots alone are a suggestion', () => {
    expect(parseUtterance('office').kind).toBe('suggest');
    expect(parseUtterance('festive').wish.occasion).toBe('festive');
    expect(parseUtterance('त्योहार').wish.occasion).toBe('festive');
    expect(parseUtterance('date night').wish.occasion).toBe('date');
  });
  it('tolerates spelling mistakes', () => {
    expect(parseUtterance('ofice look').wish.occasion).toBe('office');
    expect(parseUtterance('kurtaa').wish.category).toBe('kurta');
    expect(parseUtterance('blue jeens').wish).toEqual({ color: 'blue', category: 'jeans' });
    expect(parseUtterance('pehenu kya shadi mein').wish.occasion).toBe('wedding');
    expect(parseUtterance('festve party').wish.occasion).toBe('festive');
  });
  it('does not invent matches from short or unrelated words', () => {
    expect(parseUtterance('hello there').kind).toBe('unknown');
    expect(parseUtterance('').kind).toBe('unknown');
    expect(parseUtterance('   ').confidence).toBe(0);
    expect(parseUtterance('the cat sat').wish).toEqual({});
  });
});

describe('style a piece', () => {
  it('English', () => {
    expect(parseUtterance('style my blue shirt')).toMatchObject({ kind: 'style_piece', piece: { color: 'blue', category: 'shirt' } });
    expect(parseUtterance('what goes with my kurta')).toMatchObject({ kind: 'style_piece', piece: { category: 'kurta' } });
  });
  it('Hinglish', () => {
    expect(parseUtterance('mere kurta ke saath kya pehnu')).toMatchObject({ kind: 'style_piece', piece: { category: 'kurta' } });
    expect(parseUtterance('neela jeans ke sath')).toMatchObject({ kind: 'style_piece', piece: { category: 'jeans', color: 'blue' } });
  });
  it('Hindi', () => {
    expect(parseUtterance('इस कुर्ते के साथ क्या पहनूँ')).toMatchObject({ kind: 'style_piece', piece: { category: 'kurta' } });
  });
  it('a bare category is a suggestion, not a styling request', () => {
    expect(parseUtterance('I want to wear a kurta').kind).toBe('suggest');
  });
});

describe('commands', () => {
  it('shuffle', () => {
    for (const text of ['shuffle', 'show me another', 'dusra dikhao', 'kuch aur dikhao', 'कुछ और दिखाओ', 'अगला', 'something else']) {
      expect(parseUtterance(text).kind, text).toBe('shuffle');
    }
  });
  it('a long sentence containing "another" is not a shuffle', () => {
    expect(parseUtterance('another blue kurta for the office meeting tomorrow morning please').kind).not.toBe('shuffle');
  });
  it('wear this', () => {
    for (const text of ['wear this', "I'll wear this", 'yeh pehen liya', 'यह पहन लिया', 'yahi pehnungi']) {
      expect(parseUtterance(text).kind, text).toBe('wear');
    }
  });
  it('laundry done', () => {
    for (const text of ['laundry done', 'sab dhul gaya', 'dhulai ho gayi', 'सब धुल गया', 'all washed']) {
      expect(parseUtterance(text).kind, text).toBe('laundry_done');
    }
  });
});

describe('trips', () => {
  it('English: city and days', () => {
    expect(parseUtterance('pack for Goa for 4 days')).toMatchObject({ kind: 'trip', trip: { city: 'Goa', days: 4 } });
    expect(parseUtterance('trip to Jaipur, three nights')).toMatchObject({ kind: 'trip', trip: { city: 'Jaipur', days: 3 } });
  });
  it('Hinglish', () => {
    expect(parseUtterance('manali jaa rahi hoon char din ke liye')).toMatchObject({ kind: 'trip', trip: { city: 'Manali', days: 4 } });
    expect(parseUtterance('udaipur shaadi ke liye pack karna hai 5 din')).toMatchObject({ kind: 'trip', trip: { city: 'Udaipur', days: 5 } });
  });
  it('Hindi, with Devanagari digits and words', () => {
    expect(parseUtterance('४ दिन के लिए जयपुर की यात्रा')).toMatchObject({ kind: 'trip', trip: { city: 'Jaipur', days: 4 } });
    expect(parseUtterance('दिल्ली जा रहा हूँ तीन दिन')).toMatchObject({ kind: 'trip', trip: { city: 'Delhi', days: 3 } });
  });
  it('weekend and week, capped at 14 days', () => {
    expect(parseUtterance('weekend trip to Goa').trip.days).toBe(2);
    expect(parseUtterance('one week trip to Delhi').trip.days).toBe(7);
    expect(parseUtterance('trip to Delhi for 30 days').trip.days).toBe(14);
  });
  it('accepts spelling variants of a city, and unknown cities as custom', () => {
    expect(parseUtterance('trip to Bangalore for 2 days').trip.city).toBe('Bengaluru');
    expect(parseUtterance('trip to Jaipure 3 days').trip.city).toBe('Jaipur');
    expect(parseUtterance('trip to Pune for 3 days').trip).toMatchObject({ customCity: 'pune', days: 3 });
  });
});

describe('quick chips', () => {
  const tones: ToneId[] = ['editorial_en', 'mumbai_hinglish', 'clean_hindi'];
  it('offers five chips per tone', () => {
    tones.forEach((tone) => expect(quickChips(tone)).toHaveLength(5));
  });
  it('are understood by the parser exactly as intended, in every tone', () => {
    for (const tone of tones) {
      const parsed = Object.fromEntries(quickChips(tone).map((c) => [c.id, parseUtterance(c.label)]));
      expect(parsed.office!.wish.occasion, tone).toBe('office');
      expect(parsed.rain!.wish.weather, tone).toBe('rain');
      expect(parsed.date!.wish.occasion, tone).toBe('date');
      expect(parsed.festive!.wish.occasion, tone).toBe('festive');
      expect(parsed.another!.kind, tone).toBe('shuffle');
    }
  });
  it('are written in the right script', () => {
    expect(quickChips('clean_hindi').every((c) => /[\u0900-\u097F]/.test(c.label))).toBe(true);
    expect(quickChips('editorial_en').some((c) => /[\u0900-\u097F]/.test(c.label))).toBe(false);
  });
});
