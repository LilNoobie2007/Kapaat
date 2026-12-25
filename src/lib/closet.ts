/**
 * Closet data operations: load, edit, launder and delete garments. Depends on the
 * Supabase client, the image cache, paging helper and garment types.
 */
import type { Garment, GarmentPatch } from '../types/garment';
import type { Outcome } from './auth';
import { forgetCachedImages } from './garmentStore';
import { pageAll } from './paging';
import { supabase } from './supabase';

const FAILED = 'That did not go through. Please try again.';

/**
 * Loads the member's whole closet, newest first.
 *
 * @returns Every garment, or `null` when the closet could not be loaded.
 * @remarks Row level security limits the query to the caller's own rows.
 */
export async function fetchGarments(): Promise<Garment[] | null> {
  if (!supabase) return null;
  const db = supabase;
  try {
    return await pageAll<Garment>((from, to) =>
      db.from('garments').select('*').order('created_at', { ascending: false }).order('id').range(from, to),
    );
  } catch {
    return null;
  }
}

/**
 * Saves edits to one garment.
 *
 * @param id - The garment's id.
 * @param patch - The fields to change.
 * @returns The updated row, or a friendly message.
 */
export async function updateGarment(id: string, patch: GarmentPatch): Promise<Outcome<Garment>> {
  if (!supabase) return { ok: false, message: FAILED };
  const { data, error } = await supabase.from('garments').update(patch).eq('id', id).select().single();
  return error || !data ? { ok: false, message: FAILED } : { ok: true, value: data };
}

/**
 * Moves several garments into or out of the laundry basket in one request.
 *
 * @param ids - The garments to change.
 * @param inWash - True to mark "In Wash", false to mark clean.
 * @returns Success, or a friendly message.
 */
export async function setWash(ids: readonly string[], inWash: boolean): Promise<Outcome> {
  if (!supabase) return { ok: false, message: FAILED };
  if (ids.length === 0) return { ok: true, value: undefined };
  const { error } = await supabase.from('garments').update({ in_wash: inWash }).in('id', [...ids]);
  return error ? { ok: false, message: FAILED } : { ok: true, value: undefined };
}

/**
 * Permanently deletes a garment everywhere it lives.
 *
 * @param garment - The garment to delete.
 * @returns Success, or a friendly message when the database delete failed.
 * @remarks Order matters. The database row goes first, since it is the source of truth
 * (its outfit links and wear history cascade). Storage files and the local image cache are
 * removed afterwards on a best-effort basis: a leftover file wastes a little quota but can
 * never show a broken closet entry.
 */
export async function deleteGarment(garment: Garment): Promise<Outcome> {
  if (!supabase) return { ok: false, message: FAILED };
  const { error } = await supabase.from('garments').delete().eq('id', garment.id);
  if (error) return { ok: false, message: FAILED };
  await supabase.storage.from('garments').remove([garment.cutout_path, garment.thumb_path]);
  await forgetCachedImages(garment);
  return { ok: true, value: undefined };
}
