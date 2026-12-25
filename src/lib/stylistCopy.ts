/**
 * Contextual stylist notes in three tones (Editorial English, Mumbai Hinglish, Clean Hindi).
 * A note reads three things about a look: the weather it suits, how its colours sit
 * together (harmony and light-dark contrast), and how long its pieces have rested.
 * Depends on the engine's outfit and note types, the colour-family helper and the taxonomy.
 */
import type { ToneId } from '../types/profile';
import { categoryLabel, groupOf } from '../types/taxonomy';
import { colorFamilyOf, FAMILY_LABELS } from './colorFamily';
import { lightnessContrast, type NoteCode, type Outfit } from './stylistEngine';

/** Everything a note is written from. */
export interface NoteContext {
  /** The member's tone. */
  tone: ToneId;
  /** The look. */
  outfit: Outfit;
  /** Days since each garment was last worn (by id); missing or `null` means never worn. */
  idleDays: ReadonlyMap<string, number | null>;
}

/** Days idle at or beyond which a piece counts as "rested a while". */
export const RESTED_DAYS = 21;

type ByTone = Record<ToneId, string>;

const WEATHER: Partial<Record<NoteCode, ByTone>> = {
  rain_dark_bottom: {
    editorial_en: 'Dark bottoms and quick-drying pieces keep you ready for the rain.',
    mumbai_hinglish: 'Dark bottom aur jaldi sookhne wale kapde, baarish ke liye ekdum ready.',
    clean_hindi: 'गहरे रंग का निचला वस्त्र और जल्दी सूखने वाले कपड़े बारिश के लिए तैयार रखते हैं।',
  },
  rain_quick_dry: {
    editorial_en: 'Quick-drying fabric means a sudden shower is no trouble.',
    mumbai_hinglish: 'Jaldi sookhne wala kapda hai, achanak baarish bhi chalegi.',
    clean_hindi: 'जल्दी सूखने वाला कपड़ा है, अचानक बारिश भी चलेगी।',
  },
  humid_breathable: {
    editorial_en: 'Breathable fabric keeps you cool in this humidity.',
    mumbai_hinglish: 'Hawadaar kapda hai, is humidity mein thanda rakhega.',
    clean_hindi: 'हवादार कपड़ा इस उमस में आपको ठंडक देगा।',
  },
  hot_light: {
    editorial_en: 'Light fabric keeps the heat at bay.',
    mumbai_hinglish: 'Halka kapda hai, garmi mein aaram rahega.',
    clean_hindi: 'हल्का कपड़ा गर्मी में आराम देगा।',
  },
  cold_warm: {
    editorial_en: 'Warm fabric takes the chill off.',
    mumbai_hinglish: 'Garam kapda hai, thand nahi lagegi.',
    clean_hindi: 'गर्म कपड़ा ठंड से बचाएगा।',
  },
};
const WEATHER_ORDER: readonly NoteCode[] = ['rain_dark_bottom', 'rain_quick_dry', 'humid_breathable', 'hot_light', 'cold_warm'];

/** Joins colour names for a tone: "Blue and White", "नीला और सफ़ेद". */
function joinColours(tone: ToneId, names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  const and = tone === 'clean_hindi' ? 'और' : tone === 'mumbai_hinglish' ? 'aur' : 'and';
  return `${names[0]} ${and} ${names[1]}`;
}

const HINDI_COLOURS: Record<string, string> = {
  Black: 'काला', White: 'सफ़ेद', Grey: 'स्लेटी', Beige: 'बेज', Brown: 'भूरा', Red: 'लाल', Pink: 'गुलाबी',
  Orange: 'नारंगी', Yellow: 'पीला', Green: 'हरा', Blue: 'नीला', Purple: 'बैंगनी',
};
const HINGLISH_COLOURS: Record<string, string> = {
  Black: 'kala', White: 'safed', Grey: 'grey', Beige: 'beige', Brown: 'bhura', Red: 'lal', Pink: 'gulabi',
  Orange: 'narangi', Yellow: 'peela', Green: 'hara', Blue: 'neela', Purple: 'baingani',
};

const COLOUR: Partial<Record<Outfit['harmony'], (c: string) => ByTone>> = {
  neutral_anchor: (c) => ({
    editorial_en: `${c} sit together easily, with a neutral holding the look steady.`,
    mumbai_hinglish: `${c} saath mein aaram se jachte hain, neutral rang look ko sambhaal leta hai.`,
    clean_hindi: `${c} साथ में सहज लगते हैं, सौम्य रंग पूरे लुक को संतुलित रखता है।`,
  }),
  monochrome: (c) => ({
    editorial_en: `${c} stay in one tonal family, which always reads polished.`,
    mumbai_hinglish: `${c} ek hi rang-parivaar mein hain, hamesha sharp dikhta hai.`,
    clean_hindi: `${c} एक ही रंग-परिवार में हैं, यह हमेशा निखरा हुआ दिखता है।`,
  }),
  earth_tone: (c) => ({
    editorial_en: `${c} are earth tones, warm and grounded together.`,
    mumbai_hinglish: `${c} earthy rang hain, saath mein garam aur sukoon bhare lagte hain.`,
    clean_hindi: `${c} मिट्टी के रंग हैं, साथ में गर्माहट और ठहराव देते हैं।`,
  }),
  complementary: (c) => ({
    editorial_en: `${c} sit opposite each other on the colour wheel, so each makes the other brighter.`,
    mumbai_hinglish: `${c} colour wheel par ek-doosre ke saamne hain, isliye dono ek-doosre ko nikhaarte hain.`,
    clean_hindi: `${c} रंग-चक्र पर आमने-सामने हैं, इसलिए दोनों एक-दूसरे को निखारते हैं।`,
  }),
  analogous: (c) => ({
    editorial_en: `${c} are close neighbours on the colour wheel, a gentle blend.`,
    mumbai_hinglish: `${c} colour wheel par paas-paas hain, halka sa mel.`,
    clean_hindi: `${c} रंग-चक्र पर पास-पास हैं, एक कोमल मेल।`,
  }),
};

const CONTRAST: Record<'high' | 'soft', ByTone> = {
  high: {
    editorial_en: 'The light-against-dark contrast keeps it crisp.',
    mumbai_hinglish: 'Halke aur gehre rang ka contrast ise crisp rakhta hai.',
    clean_hindi: 'हल्के और गहरे रंग का अंतर इसे निखारता है।',
  },
  soft: {
    editorial_en: 'The soft contrast keeps it quiet and easy.',
    mumbai_hinglish: 'Naram contrast ise shaant aur easy rakhta hai.',
    clean_hindi: 'कोमल अंतर इसे शांत और सहज रखता है।',
  },
};

/**
 * Describes a number of days ago.
 *
 * @param tone - The tone.
 * @param days - Whole days ago (0 is today).
 * @returns For example "yesterday", "3 days ago", "kal", "3 din pehle", "3 दिन पहले".
 */
function ago(tone: ToneId, days: number): string {
  if (tone === 'mumbai_hinglish') return days === 0 ? 'aaj hi' : days === 1 ? 'kal' : `${days} din pehle`;
  if (tone === 'clean_hindi') return days === 0 ? 'आज ही' : days === 1 ? 'कल' : `${days} दिन पहले`;
  return days === 0 ? 'earlier today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

/**
 * The weather sentence for a look.
 *
 * @param ctx - Note context.
 * @returns A sentence about the weather the look suits, or an empty string if it has no weather reason.
 */
export function weatherSentence(ctx: NoteContext): string {
  const code = WEATHER_ORDER.find((c) => ctx.outfit.notes.includes(c));
  return code ? (WEATHER[code]?.[ctx.tone] ?? '') : '';
}

/**
 * The colour sentence for a look.
 *
 * @param ctx - Note context.
 * @returns A sentence about how the main colours sit together, plus a contrast remark when
 * the light-dark contrast is notable; empty for a single piece or a clash (a note never
 * advertises a weakness).
 */
export function colourSentence(ctx: NoteContext): string {
  const build = COLOUR[ctx.outfit.harmony];
  if (!build) return '';
  const main = ctx.outfit.items.filter((g) => groupOf(g.category) !== 'footwear');
  const families = [...new Set(main.map((g) => FAMILY_LABELS[colorFamilyOf(g.dominant_hex)]))].slice(0, 2);
  const names = families.map((f) => (ctx.tone === 'clean_hindi' ? (HINDI_COLOURS[f] ?? f) : ctx.tone === 'mumbai_hinglish' ? (HINGLISH_COLOURS[f] ?? f.toLowerCase()) : f));
  const colours = names.length === 1 ? (ctx.tone === 'editorial_en' ? `${names[0]} tones` : names[0]!) : joinColours(ctx.tone, names);
  const base = build(colours)[ctx.tone];
  const contrast = lightnessContrast(ctx.outfit.items);
  const extra = contrast === 'high' || contrast === 'soft' ? ` ${CONTRAST[contrast][ctx.tone]}` : '';
  return `${base}${extra}`;
}

/**
 * The freshness sentence for a look.
 *
 * @param ctx - Note context.
 * @returns A sentence about the most notable piece: one never worn (its debut), else one
 * rested {@link RESTED_DAYS} days or more, else one worn in the last 4 days (a gentle note
 * that this pairing gives it a new face). Empty when nothing stands out.
 */
export function freshnessSentence(ctx: NoteContext): string {
  const items = ctx.outfit.items.filter((g) => groupOf(g.category) !== 'footwear');
  const idle = (id: string): number | null => ctx.idleDays.get(id) ?? null;
  const never = items.find((g) => idle(g.id) === null);
  const name = (g: (typeof items)[number]): string => categoryLabel(g.category);
  if (never) {
    return {
      editorial_en: `The ${name(never)} has not been worn yet, so today is its first outing.`,
      mumbai_hinglish: `${name(never)} abhi tak pehna nahi gaya, aaj iska pehla outing hai.`,
      clean_hindi: `${name(never)} अभी तक नहीं पहना गया, आज इसकी पहली बारी है।`,
    }[ctx.tone];
  }
  const rested = items
    .map((g) => ({ g, days: idle(g.id) ?? 0 }))
    .filter((x) => x.days >= RESTED_DAYS)
    .sort((a, b) => b.days - a.days)[0];
  if (rested) {
    return {
      editorial_en: `The ${name(rested.g)} has rested for ${rested.days} days and is ready for another turn.`,
      mumbai_hinglish: `${name(rested.g)} ${rested.days} din se aaram kar raha hai, aaj uski baari.`,
      clean_hindi: `${name(rested.g)} को ${rested.days} दिन से किसी ने नहीं छुआ, आज इसकी बारी है।`,
    }[ctx.tone];
  }
  const recent = items
    .map((g) => ({ g, days: idle(g.id) ?? 99 }))
    .filter((x) => x.days <= 4)
    .sort((a, b) => a.days - b.days)[0];
  if (recent) {
    const when = ago(ctx.tone, recent.days);
    return {
      editorial_en: `You wore the ${name(recent.g)} ${when}; this pairing gives it a fresh face.`,
      mumbai_hinglish: `${name(recent.g)} ${when} pehna tha, is jodi se naya feel aayega.`,
      clean_hindi: `${name(recent.g)} ${when} पहना था, इस जोड़ी से यह नया लगेगा।`,
    }[ctx.tone];
  }
  return '';
}

/**
 * A short stylist note for a look.
 *
 * @param ctx - Note context.
 * @returns Up to three sentences in the member's tone: weather, colour, freshness (each only
 * when there is something true to say). Empty when there is nothing to say.
 */
export function stylistNote(ctx: NoteContext): string {
  return [weatherSentence(ctx), colourSentence(ctx), freshnessSentence(ctx)].filter(Boolean).join(' ');
}
