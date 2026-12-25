/**
 * Words for the concierge bar, replies, share button and Dust-Off card in the three tones.
 * Pure strings; depends on the tone and intent types.
 */
import type { ToneId } from '../types/profile';
import type { IntentKind } from './hinglishParser';

type ByTone = Record<ToneId, string>;

/** Labels for the concierge's controls. */
export interface BarLabels {
  /** Placeholder in the text box. */
  placeholder: string;
  /** Accessible name of the send button. */
  send: string;
  /** Accessible name of the microphone button. */
  listen: string;
  /** Shown while the microphone is open. */
  listening: string;
  /** Clears the current request. */
  clearWish: string;
}

/**
 * Concierge bar labels.
 *
 * @param tone - The member's tone.
 * @returns The labels.
 */
export function barLabels(tone: ToneId): BarLabels {
  if (tone === 'mumbai_hinglish') return { placeholder: 'Bolo ya likho: office ke liye kya pehnu?', send: 'Bhejo', listen: 'Bol ke batao', listening: 'Sun rahi hoon…', clearWish: 'Hatao' };
  if (tone === 'clean_hindi') return { placeholder: 'बोलें या लिखें: ऑफिस के लिए क्या पहनूँ?', send: 'भेजें', listen: 'बोलकर बताएँ', listening: 'सुन रही हूँ…', clearWish: 'हटाएँ' };
  return { placeholder: 'Ask or say: an office look, something blue…', send: 'Send', listen: 'Speak', listening: 'Listening…', clearWish: 'Clear' };
}

/** What happened, for the reply line. */
export type ReplyKind = IntentKind | 'no_match' | 'none_to_wash' | 'washed' | 'no_piece' | 'worn_already';

const REPLIES: Record<ReplyKind, ByTone> = {
  suggest: { editorial_en: 'Here is a look for that.', mumbai_hinglish: 'Lo, iske liye yeh look.', clean_hindi: 'इसके लिए यह लुक देखें।' },
  style_piece: { editorial_en: 'Styled around that piece.', mumbai_hinglish: 'Us piece ke around styling.', clean_hindi: 'उसी कपड़े के साथ स्टाइल किया।' },
  shuffle: { editorial_en: 'Another look.', mumbai_hinglish: 'Ek aur look.', clean_hindi: 'एक और लुक।' },
  wear: { editorial_en: 'Logged for today.', mumbai_hinglish: 'Aaj ke liye likh diya.', clean_hindi: 'आज के लिए दर्ज कर लिया।' },
  worn_already: { editorial_en: 'That look is already logged today.', mumbai_hinglish: 'Yeh look aaj pehle se likha hai.', clean_hindi: 'यह लुक आज पहले से दर्ज है।' },
  laundry_done: { editorial_en: 'Everything in the wash is marked clean.', mumbai_hinglish: 'Wash ke sab kapde clean mark kar diye.', clean_hindi: 'धुलाई के सारे कपड़े साफ़ दर्ज कर दिए।' },
  washed: { editorial_en: 'Everything in the wash is marked clean.', mumbai_hinglish: 'Wash ke sab kapde clean mark kar diye.', clean_hindi: 'धुलाई के सारे कपड़े साफ़ दर्ज कर दिए।' },
  none_to_wash: { editorial_en: 'Nothing is waiting in the wash.', mumbai_hinglish: 'Wash mein kuch nahi hai.', clean_hindi: 'धुलाई में कुछ नहीं है।' },
  trip: { editorial_en: 'Opening your trips.', mumbai_hinglish: 'Trips khol rahi hoon.', clean_hindi: 'यात्राएँ खोल रही हूँ।' },
  no_piece: { editorial_en: 'I could not find that piece in your closet.', mumbai_hinglish: 'Woh piece closet mein nahi mila.', clean_hindi: 'वह कपड़ा आपकी अलमारी में नहीं मिला।' },
  no_match: { editorial_en: 'Nothing in your closet matches that exactly, so here is the closest.', mumbai_hinglish: 'Bilkul wahi nahi mila, yeh sabse kareeb hai.', clean_hindi: 'बिल्कुल वैसा नहीं मिला, यह सबसे क़रीब है।' },
  unknown: { editorial_en: 'I did not quite follow. Try “an office look” or “style my blue shirt”.', mumbai_hinglish: 'Samajh nahi aaya. “office look” ya “meri blue shirt style karo” try karo.', clean_hindi: 'समझ नहीं आया। “ऑफिस लुक” या “मेरी नीली शर्ट स्टाइल करो” आज़माएँ।' },
};

/**
 * One-line reply to a request.
 *
 * @param kind - What happened.
 * @param tone - The member's tone.
 * @returns A short sentence.
 */
export function replyFor(kind: ReplyKind, tone: ToneId): string {
  return REPLIES[kind][tone];
}

/** Labels for Share look and the Dust-Off card. */
export interface RetentionLabels {
  /** Share button. */
  share: string;
  /** While the poster is being drawn. */
  sharing: string;
  /** After a download. */
  saved: string;
  /** Poster headline. */
  posterTitle: string;
  /** Prompt above the group chips. */
  withWhom: string;
  /** Repeat Guard: wear anyway. */
  wearAnyway: string;
  /** Dust-Off: styles the piece. */
  styleIt: string;
  /** Dust-Off: not now. */
  notNow: string;
  /** Dust-Off heading. */
  dustHeading: string;
}

/**
 * Share and Dust-Off labels.
 *
 * @param tone - The member's tone.
 * @returns The labels.
 */
export function retentionLabels(tone: ToneId): RetentionLabels {
  if (tone === 'mumbai_hinglish')
    return { share: 'Look share karo', sharing: 'Poster ban raha hai…', saved: 'Poster save ho gaya', posterTitle: 'Aaj ka look', withWhom: 'Kiske saath?', wearAnyway: 'Phir bhi pehno', styleIt: 'Style karo', notNow: 'Abhi nahi', dustHeading: 'Bhoola hua favourite' };
  if (tone === 'clean_hindi')
    return { share: 'लुक साझा करें', sharing: 'पोस्टर बन रहा है…', saved: 'पोस्टर सहेज लिया', posterTitle: 'आज का लुक', withWhom: 'किसके साथ?', wearAnyway: 'फिर भी पहनें', styleIt: 'स्टाइल करें', notNow: 'अभी नहीं', dustHeading: 'भूला हुआ पसंदीदा' };
  return { share: 'Share look', sharing: 'Preparing your poster…', saved: 'Poster saved', posterTitle: "Today's edit", withWhom: 'Dressing for', wearAnyway: 'Wear anyway', styleIt: 'Style it', notNow: 'Not now', dustHeading: 'A forgotten favourite' };
}

/**
 * Sentence for a forgotten piece.
 *
 * @param tone - The member's tone.
 * @param piece - Display name of the piece.
 * @param days - Days idle.
 * @param neverWorn - True when it was never worn.
 * @returns The sentence.
 */
export function dustOffLine(tone: ToneId, piece: string, days: number, neverWorn: boolean): string {
  if (tone === 'mumbai_hinglish') return neverWorn ? `Aapka ${piece} ${days} din se bina pehne rakha hai. Aaj iska number?` : `Aapka ${piece} ${days} din se aaram kar raha hai. Aaj iska number?`;
  if (tone === 'clean_hindi') return neverWorn ? `आपका ${piece} ${days} दिन से बिना पहने रखा है। आज इसकी बारी?` : `आपका ${piece} ${days} दिन से आराम कर रहा है। आज इसकी बारी?`;
  return neverWorn ? `Your ${piece} has not had its first outing in ${days} days. Today, perhaps?` : `Your ${piece} has rested for ${days} days. Today, perhaps?`;
}
