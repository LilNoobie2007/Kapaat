/**
 * Short wording for the Today concierge in the member's chosen tone: greeting, a one-line
 * read of the weather, reason chips, the layer suggestion and button labels. Depends on the
 * engine's note codes, the profile tone type, the weather conditions and the taxonomy.
 *
 * @remarks Milestone 6 adds richer multi-sentence stylist notes in `stylistCopy.ts`; this
 * module is deliberately small and covers what the Morning Concierge card needs.
 */
import type { ToneId } from '../types/profile';
import { categoryLabel } from '../types/taxonomy';
import type { LayerReason, NoteCode, Outfit } from './stylistEngine';
import { COLD_BELOW, HOT_AT, HUMID_AT, MONSOON_RAIN_ABOVE } from './stylistEngine';
import type { Conditions } from './weather';

/**
 * What to call the member.
 *
 * @param nickname - Their nickname, if set.
 * @param displayName - Their full name.
 * @returns The nickname, else the first word of the name, else an empty string.
 */
export function callName(nickname: string | null, displayName: string | null): string {
  const nick = nickname?.trim();
  if (nick) return nick;
  return displayName?.trim().split(/\s+/)[0] ?? '';
}

/**
 * The greeting line.
 *
 * @param tone - Chosen tone.
 * @param name - What to call the member.
 * @param hour - Mumbai hour, 0 to 23.
 * @returns For example "Good morning, Asha".
 */
export function greeting(tone: ToneId, name: string, hour: number): string {
  const part = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : 'evening';
  const n = name ? ` ${name}` : '';
  const comma = name ? `, ${name}` : '';
  if (tone === 'mumbai_hinglish') {
    if (part === 'morning') return `Good morning${n}, chalo ready ho jao`;
    if (part === 'afternoon') return `Hello${n}, aaj ka look ready hai`;
    return `Arey${n}, shaam ka plan?`;
  }
  if (tone === 'clean_hindi') {
    if (part === 'morning') return `सुप्रभात${comma}`;
    if (part === 'afternoon') return `नमस्ते${comma}`;
    return `शुभ संध्या${comma}`;
  }
  return part === 'morning' ? `Good morning${comma}` : part === 'afternoon' ? `Good afternoon${comma}` : `Good evening${comma}`;
}

/**
 * A one-line read of the weather.
 *
 * @param tone - Chosen tone.
 * @param name - What to call the member.
 * @param conditions - Today's conditions, or `null` when unknown.
 * @returns A sentence, or an empty string when the weather is unknown.
 * @remarks Picks the most notable situation in this order: rain with humidity, rain,
 * humidity, heat, cold, otherwise a pleasant day. Thresholds are the engine's own.
 */
export function weatherHeadline(tone: ToneId, name: string, conditions: Conditions | null): string {
  if (!conditions) return '';
  const rain = conditions.rainChance > MONSOON_RAIN_ABOVE;
  const humid = conditions.humidity >= HUMID_AT;
  const kind = rain && humid ? 'rain_humid' : rain ? 'rain' : humid ? 'humid' : conditions.tempC >= HOT_AT ? 'hot' : conditions.tempC < COLD_BELOW ? 'cold' : 'fine';
  const who = name ? `${name}, ` : '';
  const arey = name ? `Arey ${name}, ` : 'Arey, ';
  const copy: Record<ToneId, Record<typeof kind, string>> = {
    editorial_en: {
      rain_humid: `${who}it is humid and rain is likely, so today favours light, quick-drying pieces in dark colours.`,
      rain: `${who}rain is likely today, so keep to dark bottoms and shoes that can take a splash.`,
      humid: `${who}humidity is high today, so linen and cotton will serve you well.`,
      hot: `${who}it is a hot one today, so the lightest fabrics come first.`,
      cold: `${who}there is a chill today, so layer something warm.`,
      fine: `${who}the weather is kind today, so wear whatever you love.`,
    },
    mumbai_hinglish: {
      rain_humid: `${arey}aaj humidity high hai aur baarish ka scene hai, halka cotton aur dark colours pehno.`,
      rain: `${arey}aaj baarish ka scene hai, dark bottom aur aise shoes lo jo bheeg jaaye to chalega.`,
      humid: `${arey}aaj humidity high hai, halka cotton ya linen pehno.`,
      hot: `${arey}aaj garmi hai, sabse halke kapde pehle.`,
      cold: `${arey}aaj thandi hai, upar se ek layer le lo.`,
      fine: `${arey}aaj mausam mast hai, jo pasand ho woh pehno.`,
    },
    clean_hindi: {
      rain_humid: `${who}आज उमस है और बारिश के आसार हैं, इसलिए हल्के, जल्दी सूखने वाले गहरे रंग चुनिए।`,
      rain: `${who}आज बारिश के आसार हैं, इसलिए गहरे रंग का निचला वस्त्र और भीगने पर चल जाने वाले जूते चुनिए।`,
      humid: `${who}आज उमस ज़्यादा है, हल्का सूती या लिनन कपड़ा चुनिए।`,
      hot: `${who}आज गर्मी है, सबसे हल्के कपड़े पहले चुनिए।`,
      cold: `${who}आज ठंड है, ऊपर से एक गर्म परत लीजिए।`,
      fine: `${who}आज मौसम सुहावना है, जो पसंद हो वही पहनिए।`,
    },
  };
  return copy[tone][kind];
}

const CHIPS: Record<ToneId, Partial<Record<NoteCode, string>>> = {
  editorial_en: {
    style_anchor: 'Styled around your pick',
    wish_match: 'Just what you asked for',
    rain_dark_bottom: 'Dark for the rain',
    rain_quick_dry: 'Quick-drying',
    rain_footwear: 'Rain-ready shoes',
    humid_breathable: 'Breathable',
    hot_light: 'Light for the heat',
    cold_warm: 'Warm',
    harmony_neutral_anchor: 'Neutral anchor',
    harmony_monochrome: 'Tonal',
    harmony_earth_tone: 'Earth tones',
    harmony_complementary: 'Complementary colours',
    harmony_analogous: 'Neighbouring hues',
    fresh_unworn: 'Not worn yet',
    fresh_rested: 'Rested a while',
  },
  mumbai_hinglish: {
    style_anchor: 'Aapke pick ke saath',
    wish_match: 'Bilkul aapki pasand',
    rain_dark_bottom: 'Baarish ke liye dark',
    rain_quick_dry: 'Jaldi sookhne wala',
    rain_footwear: 'Baarish-ready shoes',
    humid_breathable: 'Hawadaar',
    hot_light: 'Garmi ke liye halka',
    cold_warm: 'Garam',
    harmony_neutral_anchor: 'Neutral ka sahara',
    harmony_monochrome: 'Ek hi rang ke shades',
    harmony_earth_tone: 'Earthy rang',
    harmony_complementary: 'Opposite rangon ki jodi',
    harmony_analogous: 'Paas-paas ke rang',
    fresh_unworn: 'Abhi tak pehna nahi',
    fresh_rested: 'Kaafi time se aaram',
  },
  clean_hindi: {
    style_anchor: 'आपकी पसंद के साथ',
    wish_match: 'ठीक आपकी माँग के अनुसार',
    rain_dark_bottom: 'बारिश के लिए गहरा रंग',
    rain_quick_dry: 'जल्दी सूखने वाला',
    rain_footwear: 'बारिश के अनुकूल जूते',
    humid_breathable: 'हवादार',
    hot_light: 'गर्मी के लिए हल्का',
    cold_warm: 'गर्म',
    harmony_neutral_anchor: 'सौम्य रंग का सहारा',
    harmony_monochrome: 'एक ही रंग की छटा',
    harmony_earth_tone: 'मिट्टी के रंग',
    harmony_complementary: 'विपरीत रंगों की जोड़ी',
    harmony_analogous: 'पास-पास के रंग',
    fresh_unworn: 'अभी तक नहीं पहना',
    fresh_rested: 'काफ़ी समय से आराम',
  },
};

/** Order in which reasons are shown, most telling first. */
const CHIP_ORDER: readonly NoteCode[] = [
  'style_anchor', 'wish_match', 'rain_dark_bottom', 'rain_quick_dry', 'rain_footwear', 'humid_breathable', 'hot_light', 'cold_warm',
  'harmony_neutral_anchor', 'harmony_monochrome', 'harmony_earth_tone', 'harmony_complementary', 'harmony_analogous',
  'fresh_unworn', 'fresh_rested',
];

/**
 * Short reason chips for a look.
 *
 * @param tone - Chosen tone.
 * @param outfit - The look.
 * @param limit - Most chips to return (default 3).
 * @returns Human labels, most telling first. Notes without a label (a clash, a recent
 * repeat, the layer notes) produce none: the card never advertises a weakness.
 */
export function reasonChips(tone: ToneId, outfit: Outfit, limit = 3): string[] {
  return CHIP_ORDER.filter((code) => outfit.notes.includes(code))
    .map((code) => CHIPS[tone][code])
    .filter((label): label is string => Boolean(label))
    .slice(0, limit);
}

/**
 * The layer suggestion line.
 *
 * @param tone - Chosen tone.
 * @param layer - The layer's garment category and reason.
 * @returns For example "Carry the Overshirt for the AC".
 */
export function layerLine(tone: ToneId, layer: { category: Parameters<typeof categoryLabel>[0]; reason: LayerReason }): string {
  const item = categoryLabel(layer.category);
  if (tone === 'mumbai_hinglish') {
    return layer.reason === 'ac' ? `AC ke liye ${item} saath rakhna` : layer.reason === 'cold' ? `Upar se ${item} daal lo` : `Saath mein ${item}`;
  }
  if (tone === 'clean_hindi') {
    return layer.reason === 'ac' ? `AC के लिए ${item} साथ रखिए` : layer.reason === 'cold' ? `ऊपर से ${item} डालिए` : `साथ में ${item}`;
  }
  return layer.reason === 'ac' ? `Carry the ${item} for the AC` : layer.reason === 'cold' ? `Layer the ${item} on top` : `Finish with the ${item}`;
}

/** Labels for the concierge buttons and states. */
export interface ConciergeLabels {
  /** Logs the look. */
  wear: string;
  /** Shows another look. */
  shuffle: string;
  /** Shown after the look is logged. */
  worn: string;
  /** Takes the log back. */
  undo: string;
  /** Leaves Style This Piece mode. */
  clear: string;
}

/**
 * Button labels in the member's tone.
 *
 * @param tone - Chosen tone.
 * @returns The labels.
 */
export function conciergeLabels(tone: ToneId): ConciergeLabels {
  if (tone === 'mumbai_hinglish') return { wear: 'Yeh pehno', shuffle: 'Shuffle', worn: 'Aaj pehna', undo: 'Undo', clear: 'Hatao' };
  if (tone === 'clean_hindi') return { wear: 'यह पहनें', shuffle: 'बदलें', worn: 'आज पहना', undo: 'वापस', clear: 'हटाएँ' };
  return { wear: 'Wear this', shuffle: 'Shuffle', worn: 'Worn today', undo: 'Undo', clear: 'Clear' };
}
