/**
 * Wear history: reading what was worn, logging "Wear This", and undoing it. Depends on the
 * Supabase client, paging helper and the database types.
 */
import type { Database } from '../types/database';
import type { SocialGroup } from '../types/taxonomy';
import type { Outcome } from './auth';
import { pageAll } from './paging';
import { supabase } from './supabase';
import type { Conditions } from './weather';

/** The wear-log columns the app reads. */
export interface WearRow {
  /** The garment worn. */
  garment_id: string;
  /** The day it was worn, `YYYY-MM-DD` (Mumbai). */
  worn_on: string;
  /** The outfit it was logged with, if that outfit still exists. */
  outfit_id: string | null;
  /** Who the look was worn with (Repeat Guard), if the member said. */
  social_group: SocialGroup | null;
}

type WearLogRow = Database['public']['Tables']['wear_logs']['Row'];
const FAILED = 'That did not go through. Please try again.';

/**
 * Latest wear date per garment.
 *
 * @param rows - Wear history.
 * @param before - When given, only wears strictly before this date count (`YYYY-MM-DD`).
 * @returns Map from garment id to its most recent qualifying wear date.
 * @remarks "Before today" lets the day's plan stay steady after a look is logged: logging
 * must not make the look just worn drop out of view.
 */
export function buildLastWorn(rows: readonly WearRow[], before?: string): Map<string, string> {
  const latest = new Map<string, string>();
  for (const row of rows) {
    if (before !== undefined && row.worn_on >= before) continue;
    const current = latest.get(row.garment_id);
    if (current === undefined || row.worn_on > current) latest.set(row.garment_id, row.worn_on);
  }
  return latest;
}

/**
 * Garments already worn on a given day.
 *
 * @param rows - Wear history.
 * @param day - The day, `YYYY-MM-DD`.
 * @returns Garment ids worn that day.
 */
export function wornOn(rows: readonly WearRow[], day: string): Set<string> {
  return new Set(rows.filter((row) => row.worn_on === day).map((row) => row.garment_id));
}

/**
 * Loads the member's whole wear history.
 *
 * @returns The rows, newest first, or `null` when they could not be loaded.
 */
export async function fetchWearRows(): Promise<WearRow[] | null> {
  if (!supabase) return null;
  const db = supabase;
  try {
    const rows = await pageAll<WearLogRow>((from, to) =>
      db.from('wear_logs').select('*').order('worn_on', { ascending: false }).order('id').range(from, to),
    );
    return rows.map((row) => ({ garment_id: row.garment_id, worn_on: row.worn_on, outfit_id: row.outfit_id, social_group: row.social_group }));
  } catch {
    return null;
  }
}

/**
 * Logs a look as worn today.
 *
 * @param userId - The member.
 * @param garmentIds - Every piece worn, in dressing order.
 * @param day - Today's Mumbai date.
 * @param conditions - The weather it was styled for, if known.
 * @param group - Who the look is worn with, if the member said.
 * @returns The new outfit's id and the wear rows, or a friendly message.
 * @remarks Three writes in order: the outfit (with its weather), its pieces, then one wear
 * row per piece. If a later step fails the outfit is deleted again (its pieces go with it),
 * so a failure never leaves a half-recorded day.
 */
export async function logWear(
  userId: string,
  garmentIds: readonly string[],
  day: string,
  conditions: Conditions | null,
  group: SocialGroup | null = null,
): Promise<Outcome<{ outfitId: string; rows: WearRow[] }>> {
  if (!supabase || garmentIds.length === 0) return { ok: false, message: FAILED };
  const weather = conditions ? { tempC: conditions.tempC, humidity: conditions.humidity, rainChance: conditions.rainChance } : null;
  const made = await supabase.from('outfits').insert({ user_id: userId, weather, is_saved: false }).select('id').single();
  if (made.error || !made.data) return { ok: false, message: FAILED };
  const outfitId = made.data.id;
  const abandon = async (): Promise<Outcome<never>> => {
    await supabase?.from('outfits').delete().eq('id', outfitId);
    return { ok: false, message: FAILED };
  };

  const items = await supabase
    .from('outfit_items')
    .insert(garmentIds.map((garment_id, position) => ({ outfit_id: outfitId, garment_id, user_id: userId, position })));
  if (items.error) return abandon();

  const rows: WearRow[] = garmentIds.map((garment_id) => ({ garment_id, worn_on: day, outfit_id: outfitId, social_group: group }));
  const worn = await supabase
    .from('wear_logs')
    .insert(garmentIds.map((garment_id) => ({ user_id: userId, garment_id, outfit_id: outfitId, worn_on: day, social_group: group })));
  if (worn.error) return abandon();
  return { ok: true, value: { outfitId, rows } };
}

/**
 * Takes back a logged look.
 *
 * @param outfitId - The outfit to undo.
 * @returns Success, or a friendly message.
 * @remarks Wear rows are deleted first, because deleting an outfit alone would keep them
 * (the database keeps wear history when an outfit is deleted).
 */
export async function undoWear(outfitId: string): Promise<Outcome> {
  if (!supabase) return { ok: false, message: FAILED };
  const worn = await supabase.from('wear_logs').delete().eq('outfit_id', outfitId);
  if (worn.error) return { ok: false, message: FAILED };
  const outfit = await supabase.from('outfits').delete().eq('id', outfitId);
  return outfit.error ? { ok: false, message: FAILED } : { ok: true, value: undefined };
}
