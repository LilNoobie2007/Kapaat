/**
 * Zero-API intent and slot parser for what a member types or says to the concierge, in
 * English, Devanagari Hindi or Romanized Hinglish ("aaj office ke liye kya pehnu?").
 * No dependencies beyond the colour-family and taxonomy types.
 *
 * HOW IT WORKS
 *  1. Text is normalised per word: Latin words lose accents and doubled letters
 *     ("baarish" and "barish" meet), Devanagari words lose nukta and zero-width marks and
 *     fold chandrabindu into anusvara.
 *  2. Words (and two- and three-word phrases such as "ke saath" or "laundry done") are looked
 *     up in a lexicon of concepts. Latin words that miss are matched fuzzily: one edit for
 *     words up to six letters, two edits beyond, nearest wins.
 *  3. Concepts become slots (occasion, colour, category, weather, trip city and length) and
 *     an intent (laundry, shuffle, wear, trip, style a piece, suggest a look).
 */
import type { ColorFamily } from './colorFamily';
import type { ToneId } from '../types/profile';
import type { GarmentCategory } from '../types/taxonomy';
import type { Wish } from './stylistEngine';

/** What the member wants to do. */
export type IntentKind = 'suggest' | 'style_piece' | 'shuffle' | 'wear' | 'laundry_done' | 'trip' | 'unknown';

/** The language the utterance looks like. */
export type Language = 'en' | 'hi' | 'hinglish';

/** A parsed utterance. */
export interface ParsedIntent {
  /** What the member wants. */
  kind: IntentKind;
  /** Preferences found, ready for the stylist engine. */
  wish: Wish;
  /** For `style_piece`: the piece described (category and/or colour). */
  piece: { category?: GarmentCategory; color?: ColorFamily };
  /** For `trip`: the city and number of days, when stated. */
  trip: { city?: string; customCity?: string; days?: number };
  /** Detected language. */
  language: Language;
  /** 0 to 1: how much of the utterance was understood. */
  confidence: number;
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

const DEVANAGARI = /[\u0900-\u097F]/;
const DEVANAGARI_DIGITS = '०१२३४५६७८९';

/**
 * Normalises one word for matching.
 *
 * @param word - A word as typed or heard.
 * @returns Latin: lower-case, accents removed, doubled letters collapsed. Devanagari: no
 * nukta, zero-width joiners or virama-free variants, chandrabindu folded into anusvara, and
 * Devanagari digits turned into ASCII digits.
 */
export function normalizeWord(word: string): string {
  const lowered = word.normalize('NFC').toLowerCase();
  if (DEVANAGARI.test(lowered)) {
    let out = '';
    for (const ch of lowered.normalize('NFD')) {
      if (ch === '\u093C' || ch === '\u200D' || ch === '\u200C') continue;
      if (ch === '\u0901') out += '\u0902';
      else {
        const digit = DEVANAGARI_DIGITS.indexOf(ch);
        out += digit >= 0 ? String(digit) : ch;
      }
    }
    return out.normalize('NFC');
  }
  return lowered
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/(.)\1+/g, '$1');
}

/**
 * Splits text into normalised words.
 *
 * @param text - The utterance.
 * @returns Words with punctuation removed; "t-shirt" and "t shirt" both become "tshirt".
 */
export function tokenize(text: string): string[] {
  const cleaned = text
    .replace(/\bt[\s-]+shirts?\b/gi, 'tshirt')
    .replace(/\bco[\s-]*ord(?:s|inate)?(?:\s+sets?)?\b/gi, 'coord')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ');
  return cleaned.split(/\s+/).filter(Boolean).map(normalizeWord);
}

/**
 * Edit distance between two words.
 *
 * @param a - First word.
 * @param b - Second word.
 * @returns The number of single-letter insertions, deletions or substitutions needed.
 */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length]!;
}

// ---------------------------------------------------------------------------
// Lexicon
// ---------------------------------------------------------------------------

/** Concept id to the words and phrases (Latin and Devanagari) that mean it. */
const LEXICON: Record<string, readonly string[]> = {
  // intents
  'i:shuffle': ['shuffle', 'another', 'next', 'different', 'change', 'something else', 'dusra', 'doosra', 'dusri', 'doosri', 'badlo', 'badal', 'naya', 'nayi', 'alag', 'kuch aur', 'aur dikhao', 'बदलो', 'बदलें', 'दूसरा', 'दूसरी', 'अगला', 'नया', 'कुछ और', 'अलग', 'और दिखाओ'],
  'i:wear': ['wearing this', 'wear this', 'i will wear this', 'ill wear this', 'pehen liya', 'pehan liya', 'pehna', 'worn', 'yeh pehnunga', 'yeh pehnungi', 'yahi pehnunga', 'yahi pehnungi', 'yehi pehnunga', 'yehi pehnungi', 'yeh pehno', 'यह पहन लिया', 'पहन लिया', 'यही पहनूँगी', 'यही पहनूंगा', 'यह पहनें', 'आज पहना'],
  'i:laundry': ['laundry done', 'laundry', 'washed', 'sab dhul gaya', 'dhul gaye', 'dhul gaya', 'dhulai ho gayi', 'dhulai', 'clean ho gaye', 'sab clean', 'धुल गए', 'धुल गया', 'सब धुल गया', 'धुलाई हो गई', 'धुलाई'],
  'i:trip': ['trip', 'travel', 'travelling', 'traveling', 'pack', 'packing', 'vacation', 'holiday', 'yatra', 'safar', 'jana', 'ja raha', 'ja rahi', 'jaa raha', 'jaa rahi', 'यात्रा', 'सफर', 'सफ़र', 'पैक', 'पैकिंग', 'जा रहा', 'जा रही', 'जाना', 'छुट्टी'],
  'i:with': ['with', 'ke saath', 'ke sath', 'saath', 'sath', 'around', 'के साथ', 'साथ'],
  'i:style': ['style', 'styling', 'match', 'matching', 'pair', 'स्टाइल', 'मैच'],
  'i:suggest': ['wear', 'outfit', 'look', 'dress up', 'suggest', 'kya pehnu', 'kya pehnun', 'kya pehnoon', 'pehnu', 'pehnun', 'pehnoon', 'pehno', 'pehenu', 'pehen', 'pahnu', 'pahno', 'pehenna', 'batao', 'bataiye', 'sujhao', 'dikhao', 'dikha', 'kya', 'पहनूँ', 'पहनूं', 'पहनो', 'पहनें', 'पहनना', 'लुक', 'आउटफिट', 'क्या', 'बताओ', 'बताइए', 'सुझाओ', 'दिखाओ'],
  // occasions
  'o:office': ['office', 'work', 'meeting', 'meetings', 'interview', 'daftar', 'ऑफिस', 'ऑफ़िस', 'दफ्तर', 'दफ़्तर', 'मीटिंग'],
  'o:college': ['college', 'class', 'classes', 'university', 'campus', 'कॉलेज', 'क्लास', 'कैंपस'],
  'o:festive': ['festive', 'festival', 'tyohar', 'tyauhar', 'diwali', 'eid', 'navratri', 'garba', 'dussehra', 'holi', 'raksha bandhan', 'pooja', 'puja', 'त्योहार', 'त्यौहार', 'दिवाली', 'ईद', 'नवरात्रि', 'गरबा', 'दशहरा', 'होली', 'पूजा'],
  'o:wedding': ['wedding', 'shaadi', 'shadi', 'sangeet', 'mehendi', 'mehndi', 'reception', 'baraat', 'shaadi mein', 'शादी', 'विवाह', 'संगीत', 'मेहंदी', 'रिसेप्शन', 'बारात'],
  'o:party': ['party', 'parti', 'club', 'birthday', 'celebration', 'पार्टी', 'क्लब', 'जन्मदिन'],
  'o:date': ['date', 'dinner', 'romantic', 'date night', 'डेट', 'डिनर'],
  'o:casual': ['casual', 'casuals', 'comfy', 'comfortable', 'chill', 'relaxed', 'aaram', 'aaramdayak', 'कैज़ुअल', 'कैजुअल', 'आरामदायक', 'आराम'],
  'o:home': ['home', 'ghar', 'ghar pe', 'घर'],
  'o:travel': ['journey', 'flight', 'airport', 'train', 'हवाई अड्डा'],
  // weather
  'w:rain': ['rain', 'raining', 'rainy', 'barish', 'baraish', 'barsaat', 'barsat', 'monsoon', 'baarish', 'बारिश', 'बरसात', 'मानसून'],
  'w:humid': ['humid', 'humidity', 'sticky', 'muggy', 'umas', 'ummas', 'chipchip', 'उमस', 'चिपचिप'],
  'w:hot': ['hot', 'heat', 'garmi', 'garmiyon', 'dhoop', 'sunny', 'गर्मी', 'धूप'],
  'w:cold': ['cold', 'chilly', 'winter', 'thand', 'thandi', 'sardi', 'ठंड', 'ठंडी', 'सर्दी'],
  // colours
  'c:black': ['black', 'kala', 'kali', 'काला', 'काली'],
  'c:white': ['white', 'safed', 'safaid', 'सफेद', 'सफ़ेद'],
  'c:grey': ['grey', 'gray', 'slate', 'dhusar', 'स्लेटी', 'धूसर'],
  'c:beige': ['beige', 'cream', 'nude', 'tan', 'khaki', 'बेज', 'क्रीम'],
  'c:brown': ['brown', 'bhura', 'bhoora', 'coffee', 'chocolate', 'भूरा', 'भूरी'],
  'c:red': ['red', 'lal', 'maroon', 'लाल', 'मैरून'],
  'c:pink': ['pink', 'gulabi', 'गुलाबी'],
  'c:orange': ['orange', 'narangi', 'kesari', 'saffron', 'नारंगी', 'केसरी'],
  'c:yellow': ['yellow', 'peela', 'pila', 'peeli', 'mustard', 'पीला', 'पीली'],
  'c:green': ['green', 'hara', 'hari', 'olive', 'mint', 'हरा', 'हरी'],
  'c:blue': ['blue', 'neela', 'nila', 'neeli', 'navy', 'denim blue', 'नीला', 'नीली'],
  'c:purple': ['purple', 'baingani', 'jamuni', 'lavender', 'violet', 'बैंगनी', 'जामुनी'],
  // categories
  'k:kurta': ['kurta', 'kurte', 'kurtas', 'कुर्ता', 'कुर्ते'],
  'k:kurti': ['kurti', 'kurtis', 'कुर्ती', 'कुर्तियाँ'],
  'k:palazzo': ['palazzo', 'palazzos', 'plazo', 'palazo', 'पलाज़ो', 'पलाजो'],
  'k:saree': ['saree', 'sari', 'sarees', 'साड़ी', 'साडी'],
  'k:blouse': ['blouse', 'blouses', 'ब्लाउज', 'ब्लाउज़'],
  'k:lehenga': ['lehenga', 'lehnga', 'lehengas', 'लहंगा', 'लहँगा'],
  'k:dupatta': ['dupatta', 'dupattas', 'stole', 'chunni', 'chunri', 'दुपट्टा', 'चुन्नी'],
  'k:co_ord_set': ['coord', 'co ord set', 'coordset', 'कोऑर्ड'],
  'k:overshirt': ['overshirt', 'shrug', 'ओवरशर्ट', 'श्रग'],
  'k:shirt': ['shirt', 'shirts', 'शर्ट'],
  'k:t_shirt': ['tshirt', 'tshirts', 'tee', 'टीशर्ट', 'टी शर्ट'],
  'k:jeans': ['jeans', 'jean', 'denim', 'जींस'],
  'k:chinos': ['chinos', 'chino', 'चिनोस'],
  'k:trousers': ['trouser', 'trousers', 'pant', 'pants', 'pent', 'patloon', 'पैंट', 'पतलून'],
  'k:dress': ['dress', 'frock', 'gown', 'ड्रेस', 'फ्रॉक'],
  'k:jacket': ['jacket', 'blazer', 'jackets', 'जैकेट', 'ब्लेज़र', 'ब्लेजर'],
  'k:sneakers': ['sneakers', 'sneaker', 'shoes', 'shoe', 'joote', 'jute', 'जूते', 'स्नीकर्स'],
  'k:loafers': ['loafers', 'loafer', 'लोफर्स'],
  'k:kolhapuris': ['kolhapuri', 'kolhapuris', 'कोल्हापुरी'],
  'k:juttis': ['jutti', 'juttis', 'mojari', 'mojaris', 'जूती', 'मोजड़ी'],
  'k:sandals': ['sandal', 'sandals', 'chappal', 'chappals', 'चप्पल', 'सैंडल'],
  // places
  'p:Jaipur': ['jaipur', 'जयपुर'],
  'p:Goa': ['goa', 'गोवा'],
  'p:Udaipur': ['udaipur', 'उदयपुर'],
  'p:Manali': ['manali', 'मनाली'],
  'p:Delhi': ['delhi', 'dilli', 'दिल्ली'],
  'p:Bengaluru': ['bengaluru', 'bangalore', 'banglore', 'bengalooru', 'बेंगलुरु', 'बेंगलूरु', 'बैंगलोर', 'बंगलौर'],
  // units
  'u:day': ['day', 'days', 'din', 'raat', 'raatein', 'night', 'nights', 'दिन', 'रात', 'रातें'],
  'u:week': ['week', 'weeks', 'hafta', 'hafte', 'सप्ताह', 'हफ्ता', 'हफ्ते'],
  'u:weekend': ['weekend', 'weekends', 'वीकेंड'],
};

/** Words that carry no meaning of their own and are ignored when measuring understanding. */
const FILLER = new Set(
  ['i', 'a', 'an', 'the', 'to', 'for', 'in', 'on', 'of', 'my', 'me', 'is', 'am', 'are', 'what', 'should', 'can', 'please', 'today', 'aaj', 'mujhe', 'mere', 'meri', 'mera', 'ke', 'ka', 'ki', 'liye', 'hai', 'hain', 'ho', 'se', 'mein', 'me', 'par', 'pe', 'aur', 'ek', 'koi', 'abhi', 'hoon', 'hu', 'ja', 'chahiye', 'chahta', 'chahti', 'want', 'need', 'something', 'some', 'do', 'it', 'ye', 'yeh', 'yahi', 'wala', 'wali', 'wale', 'आज', 'मुझे', 'मेरे', 'मेरी', 'मेरा', 'के', 'का', 'की', 'लिए', 'है', 'हैं', 'में', 'से', 'पर', 'एक', 'कोई', 'अभी', 'चाहिए', 'वाला', 'वाली', 'वाले', 'यह', 'ये'].map(normalizeWord),
);

/** Words that mark Romanized Hindi, used to tell Hinglish from English. */
const HINGLISH_MARKERS = new Set(
  ['aaj', 'kya', 'pehnu', 'pehno', 'pehnun', 'pehenu', 'mujhe', 'mere', 'ke', 'liye', 'hai', 'batao', 'dikhao', 'saath', 'baarish', 'barish', 'garmi', 'thand', 'shaadi', 'dusra', 'kuch', 'ghar', 'jana', 'chahiye', 'wala', 'wali', 'dhul', 'safed', 'kala', 'lal', 'neela', 'hara', 'peela'].map(normalizeWord),
);

const NUMBER_WORDS: Record<string, number> = {
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4, paanch: 5, panch: 5, five: 5,
  chhe: 6, chhah: 6, cheh: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9, das: 10, ten: 10,
  ग्यारह: 11, eleven: 11, बारह: 12, twelve: 12, तेरह: 13, thirteen: 13, चौदह: 14, fourteen: 14,
  एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
};

interface Index {
  exact: Map<string, string>;
  latin: Array<{ word: string; concept: string }>;
  longest: number;
}

function buildIndex(): Index {
  const exact = new Map<string, string>();
  const latin: Array<{ word: string; concept: string }> = [];
  let longest = 1;
  for (const [concept, variants] of Object.entries(LEXICON)) {
    for (const variant of variants) {
      const tokens = variant.split(/\s+/).map(normalizeWord);
      longest = Math.max(longest, tokens.length);
      const key = tokens.join(' ');
      if (!exact.has(key)) exact.set(key, concept);
      if (tokens.length === 1 && !DEVANAGARI.test(key) && key.length >= 4) latin.push({ word: key, concept });
    }
  }
  return { exact, latin, longest };
}
const INDEX = buildIndex();

/**
 * Finds the concept for a Latin word with a small spelling mistake.
 *
 * @param word - A normalised Latin word.
 * @returns The nearest concept within one edit (two for words of seven letters or more), or null.
 * @remarks Words shorter than four letters never match fuzzily, and a word that is itself a
 * filler word is left alone.
 */
function fuzzyConcept(word: string): string | null {
  if (word.length < 4 || DEVANAGARI.test(word) || FILLER.has(word) || /^\d+$/.test(word)) return null;
  const allowed = word.length >= 7 ? 2 : 1;
  let best: { distance: number; concept: string } | null = null;
  for (const entry of INDEX.latin) {
    if (Math.abs(entry.word.length - word.length) > allowed) continue;
    const distance = editDistance(word, entry.word);
    if (distance <= allowed && (!best || distance < best.distance)) best = { distance, concept: entry.concept };
  }
  return best?.concept ?? null;
}

interface Hit {
  concept: string;
  start: number;
  end: number;
}

/** Finds every concept in a token list, preferring longer phrases. */
function findConcepts(tokens: readonly string[]): Hit[] {
  const hits: Hit[] = [];
  let i = 0;
  while (i < tokens.length) {
    let matched = false;
    for (let n = Math.min(INDEX.longest, tokens.length - i); n >= 1; n--) {
      const concept = INDEX.exact.get(tokens.slice(i, i + n).join(' '));
      if (concept) {
        hits.push({ concept, start: i, end: i + n });
        i += n;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    const fuzzy = fuzzyConcept(tokens[i]!);
    if (fuzzy) hits.push({ concept: fuzzy, start: i, end: i + 1 });
    i++;
  }
  return hits;
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

const OCCASIONS = new Set(['office', 'college', 'festive', 'wedding', 'party', 'date', 'casual', 'home', 'travel']);
const NUMBERS = new Map(Object.entries(NUMBER_WORDS).map(([word, value]) => [normalizeWord(word), value] as const));
const WORD_NUMBER = (token: string): number | null => (/^\d+$/.test(token) ? Number(token) : (NUMBERS.get(token) ?? null));

/**
 * Parses one utterance.
 *
 * @param text - What the member typed or said.
 * @returns The intent, slots, language and confidence. Unrecognised text gives `unknown`
 * with an empty wish, never an error.
 * @remarks Priority when several intents fit: laundry, shuffle (only for short utterances),
 * wear, trip, style a piece ("kurta ke saath" or "style my blue shirt"), then suggest. An
 * utterance with only slots ("office", "blue") is a suggestion. Trip length understands
 * digits ("4 days", "४ दिन"), number words ("char din", "three nights"), "weekend" (2) and
 * "week" (7), capped at 14. An unknown place after "to", "for" or "in" becomes `customCity`.
 */
export function parseUtterance(text: string): ParsedIntent {
  const tokens = tokenize(text);
  const hits = findConcepts(tokens);
  const has = (prefix: string): string[] => hits.filter((h) => h.concept.startsWith(prefix)).map((h) => h.concept.slice(prefix.length));
  const intents = new Set(has('i:'));
  const wish: Wish = {};
  const occasion = has('o:').find((o) => OCCASIONS.has(o));
  if (occasion) wish.occasion = occasion;
  const color = has('c:')[0];
  if (color) wish.color = color as ColorFamily;
  const category = has('k:')[0];
  if (category) wish.category = category as GarmentCategory;
  const weather = has('w:')[0];
  if (weather) wish.weather = weather as NonNullable<Wish['weather']>;

  const piece: ParsedIntent['piece'] = {};
  if (wish.category) piece.category = wish.category;
  if (wish.color) piece.color = wish.color;

  const trip: ParsedIntent['trip'] = {};
  const place = has('p:')[0];
  if (place) trip.city = place;
  let days: number | null = null;
  tokens.forEach((token, index) => {
    const value = WORD_NUMBER(token);
    const next = hits.find((h) => h.start === index + 1);
    if (value !== null && value >= 1 && value <= 99 && next && (next.concept === 'u:day' || next.concept === 'u:week')) {
      days = next.concept === 'u:week' ? value * 7 : value;
    }
  });
  if (days === null && has('u:').includes('weekend')) days = 2;
  if (days === null && has('u:').includes('week')) days = 7;
  if (days !== null) trip.days = Math.min(14, Math.max(1, days));

  const tripIntent = intents.has('trip') || (trip.city !== undefined && (trip.days !== undefined || intents.has('suggest') === false) && days !== null);
  if (tripIntent && !trip.city) {
    const at = tokens.findIndex((t) => t === 'to' || t === 'for' || t === 'in');
    const candidate = at >= 0 ? tokens[at + 1] : undefined;
    if (candidate && candidate.length >= 3 && !FILLER.has(candidate) && !/^\d+$/.test(candidate) && !hits.some((h) => h.start === at + 1)) trip.customCity = candidate;
  }

  let kind: IntentKind = 'unknown';
  const meaningful = tokens.filter((t) => !FILLER.has(t));
  if (intents.has('laundry')) kind = 'laundry_done';
  else if (intents.has('shuffle') && meaningful.length <= 4) kind = 'shuffle';
  else if (intents.has('wear') && !wish.category && !wish.occasion) kind = 'wear';
  else if (tripIntent) kind = 'trip';
  else if ((intents.has('with') || intents.has('style')) && (piece.category || piece.color)) kind = 'style_piece';
  else if (intents.has('suggest') || occasion || color || category || weather) kind = 'suggest';

  const latinWords = tokens.filter((t) => !DEVANAGARI.test(t));
  const language: Language = tokens.some((t) => DEVANAGARI.test(t))
    ? latinWords.some((t) => /^[a-z]{3,}$/.test(t) && HINGLISH_MARKERS.has(t)) ? 'hinglish' : 'hi'
    : tokens.some((t) => HINGLISH_MARKERS.has(t)) ? 'hinglish' : 'en';

  const understood = new Set<number>();
  hits.forEach((h) => { for (let k = h.start; k < h.end; k++) understood.add(k); });
  tokens.forEach((t, k) => { if (FILLER.has(t) || WORD_NUMBER(t) !== null) understood.add(k); });
  const confidence = kind === 'unknown' ? 0 : tokens.length === 0 ? 0 : Math.round((understood.size / tokens.length) * 100) / 100;

  return { kind, wish, piece, trip, language, confidence };
}

// ---------------------------------------------------------------------------
// Quick chips
// ---------------------------------------------------------------------------

/** A tappable suggestion shown under the concierge input. */
export interface QuickChip {
  /** Stable id. */
  id: string;
  /** Label shown, in the member's tone. */
  label: string;
}

/**
 * Localised quick chips.
 *
 * @param tone - The member's tone.
 * @returns Five chips whose labels the parser itself understands, so tapping one behaves
 * exactly like typing it.
 */
export function quickChips(tone: ToneId): QuickChip[] {
  if (tone === 'mumbai_hinglish') {
    return [
      { id: 'office', label: 'Office ke liye kya pehnu' },
      { id: 'rain', label: 'Baarish wala look' },
      { id: 'date', label: 'Date night' },
      { id: 'festive', label: 'Festive look' },
      { id: 'another', label: 'Kuch aur dikhao' },
    ];
  }
  if (tone === 'clean_hindi') {
    return [
      { id: 'office', label: 'ऑफिस के लिए क्या पहनूँ' },
      { id: 'rain', label: 'बारिश वाला लुक' },
      { id: 'date', label: 'डेट नाइट' },
      { id: 'festive', label: 'त्योहार का लुक' },
      { id: 'another', label: 'कुछ और दिखाओ' },
    ];
  }
  return [
    { id: 'office', label: 'Office look' },
    { id: 'rain', label: 'Rainy day look' },
    { id: 'date', label: 'Date night' },
    { id: 'festive', label: 'Festive look' },
    { id: 'another', label: 'Show me another' },
  ];
}
