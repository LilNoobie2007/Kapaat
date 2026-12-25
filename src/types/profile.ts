/**
 * Member profile and the three stylist tones offered in onboarding.
 * Depends on the database types.
 */
import type { Database } from './database';

/**
 * One row of `public.profiles`.
 *
 * @remarks Created by the sign-up trigger. Members may edit only `display_name`,
 * `nickname`, `tone` and `onboarded_at`; the database refuses anything else.
 */
export type Profile = Database['public']['Tables']['profiles']['Row'];

/** Identifier of a stylist language and tone. */
export type ToneId = Profile['tone'];

/**
 * The three selectable languages and tones, with a sample line for each.
 *
 * @remarks `sample` receives the member's nickname so the preview already sounds
 * like them. The Hinglish line mirrors the cadence required by the brand contract.
 */
export const TONES: ReadonlyArray<{
  id: ToneId;
  label: string;
  hint: string;
  sample: (name: string) => string;
}> = [
  {
    id: 'editorial_en',
    label: 'Editorial English',
    hint: 'A refined magazine stylist',
    sample: (name) => `${name}, humidity is high today, so linen and a quiet palette will serve you well.`,
  },
  {
    id: 'mumbai_hinglish',
    label: 'Mumbai Hinglish',
    hint: 'Warm, local, natural',
    sample: (name) => `Arey ${name}, aaj humidity high hai aur baarish ka scene hai, halka cotton pehno.`,
  },
  {
    id: 'clean_hindi',
    label: 'शुद्ध हिंदी',
    hint: 'Clean Hindi, in Devanagari',
    sample: (name) => `${name}, आज उमस ज़्यादा है, हल्का सूती कपड़ा चुनिए।`,
  },
];
