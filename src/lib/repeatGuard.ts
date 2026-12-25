/**
 * Repeat Guard: warns before a look is worn again with the same social group.
 * Pure; depends on the wear-log row type, garment type and taxonomy.
 */
import type { Garment } from '../types/garment';
import { groupOf, type SocialGroup } from '../types/taxonomy';
import { daysBetween } from './stylistEngine';
import type { WearRow } from './wearLog';

/** The social groups offered, with display labels in English. */
export const SOCIAL_GROUPS: ReadonlyArray<{ id: SocialGroup; label: string }> = [
  { id: 'college_gang', label: 'College Gang' },
  { id: 'office', label: 'Office' },
  { id: 'family', label: 'Family' },
  { id: 'date', label: 'Date' },
];

/** How far back a full repeat is worth warning about, in days. */
export const OUTFIT_HORIZON_DAYS = 90;
/** How far back a repeated lead piece is worth a gentle note, in days. */
export const PIECE_HORIZON_DAYS = 14;

/** A warning about repeating something with the same group. */
export interface RepeatWarning {
  /** `same_outfit`: every main piece was worn together before. `same_piece`: the lead piece was worn recently. */
  level: 'same_outfit' | 'same_piece';
  /** How many days ago it happened. */
  daysAgo: number;
  /** For `same_piece`: the garment that repeats. */
  garmentId?: string;
}

/**
 * Checks a look against what the member wore with the same group.
 *
 * @param rows - The wear history.
 * @param items - The look's pieces in dressing order.
 * @param group - Who the member will be with, or `null` for nobody in particular.
 * @param today - Today's Mumbai date, `YYYY-MM-DD`.
 * @returns A warning, or `null` when it is safe (or no group is chosen).
 * @remarks Only the main pieces count (footwear is ignored, since shoes repeat naturally).
 * Wear rows are grouped into past looks by outfit id, or by day when a row has no outfit.
 * - `same_outfit`: every main piece of this look was worn together with this group in the
 *   last 90 days; the most recent such day is reported.
 * - `same_piece`: otherwise, the look's lead piece was worn with this group in the last 14 days.
 * Rows from today are ignored: they are the member's current choice, not a repeat.
 */
export function repeatGuard(
  rows: readonly WearRow[],
  items: readonly Garment[],
  group: SocialGroup | null,
  today: string,
): RepeatWarning | null {
  if (!group) return null;
  const main = items.filter((g) => groupOf(g.category) !== 'footwear');
  const lead = main[0];
  if (!lead) return null;

  const looks = new Map<string, { day: string; ids: Set<string> }>();
  for (const row of rows) {
    if (row.social_group !== group || row.worn_on >= today) continue;
    const key = `${row.worn_on}|${row.outfit_id ?? 'solo'}`;
    const look = looks.get(key) ?? { day: row.worn_on, ids: new Set<string>() };
    look.ids.add(row.garment_id);
    looks.set(key, look);
  }

  let outfit: RepeatWarning | null = null;
  let piece: RepeatWarning | null = null;
  for (const look of looks.values()) {
    const ago = daysBetween(look.day, today);
    if (ago === null) continue;
    if (ago <= OUTFIT_HORIZON_DAYS && main.every((g) => look.ids.has(g.id)) && (!outfit || ago < outfit.daysAgo)) {
      outfit = { level: 'same_outfit', daysAgo: ago };
    }
    if (ago <= PIECE_HORIZON_DAYS && look.ids.has(lead.id) && (!piece || ago < piece.daysAgo)) {
      piece = { level: 'same_piece', daysAgo: ago, garmentId: lead.id };
    }
  }
  return outfit ?? piece;
}

/**
 * Wording for a warning.
 *
 * @param warning - The warning.
 * @param groupLabel - The group's display name.
 * @param tone - The member's tone.
 * @param pieceName - Display name of the repeating piece, for `same_piece`.
 * @returns One kind sentence that invites a shuffle rather than scolding.
 */
export function repeatMessage(
  warning: RepeatWarning,
  groupLabel: string,
  tone: 'editorial_en' | 'mumbai_hinglish' | 'clean_hindi',
  pieceName: string,
): string {
  const when =
    tone === 'mumbai_hinglish'
      ? warning.daysAgo === 1 ? 'kal' : `${warning.daysAgo} din pehle`
      : tone === 'clean_hindi'
        ? warning.daysAgo === 1 ? 'कल' : `${warning.daysAgo} दिन पहले`
        : warning.daysAgo === 1 ? 'yesterday' : `${warning.daysAgo} days ago`;
  if (warning.level === 'same_outfit') {
    return tone === 'mumbai_hinglish'
      ? `Yeh poora look aapne ${when} ${groupLabel} ke saath pehna tha. Shuffle karke kuch naya try karein?`
      : tone === 'clean_hindi'
        ? `यह पूरा लुक आपने ${when} ${groupLabel} के साथ पहना था। बदलकर कुछ नया आज़माएँ?`
        : `You wore this exact look with ${groupLabel} ${when}. Shuffle for something new?`;
  }
  return tone === 'mumbai_hinglish'
    ? `${pieceName} aapne ${when} ${groupLabel} ke saath pehna tha. Shuffle karein?`
    : tone === 'clean_hindi'
      ? `${pieceName} आपने ${when} ${groupLabel} के साथ पहना था। बदलें?`
      : `You wore the ${pieceName} with ${groupLabel} ${when}. Shuffle for a fresh pairing?`;
}
