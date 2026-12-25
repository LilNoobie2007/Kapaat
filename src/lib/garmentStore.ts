/**
 * Saves a confirmed garment: uploads the cutout and thumbnail to Storage, inserts the
 * database row, and caches both images locally. Depends on the Supabase client, the
 * image cache and the garment types.
 */
import type { Garment } from '../types/garment';
import { suggestedWeight, type Fabric, type GarmentCategory } from '../types/taxonomy';
import type { Outcome } from './auth';
import { deleteBlob, putBlob } from './imageCache';
import { supabase } from './supabase';

/** The bucket's server-side ceiling per file (see the SQL migration). */
export const MAX_UPLOAD_BYTES = 300 * 1024;

/**
 * Builds the Storage paths for a garment.
 *
 * @param userId - Owner's id; the first folder must equal it or Storage refuses the write.
 * @param garmentId - The garment's id.
 * @returns Object paths for the cutout and thumbnail.
 */
export function storagePaths(userId: string, garmentId: string): { cutout: string; thumb: string } {
  return {
    cutout: `${userId}/cutouts/${garmentId}.webp`,
    thumb: `${userId}/thumbs/${garmentId}.webp`,
  };
}

/** Everything needed to save one garment. */
export interface SaveGarmentInput {
  /** Signed-in member's id. */
  userId: string;
  /** Cutout WebP from the studio. */
  cutout: Blob;
  /** Thumbnail WebP from the studio. */
  thumb: Blob;
  /** Confirmed category. */
  category: GarmentCategory;
  /** Confirmed fabric, or null when unsure. */
  fabric: Fabric | null;
  /** Confirmed main colour, `#rrggbb`. */
  dominantHex: string;
  /** Confirmed accent colour, or null. */
  accentHex: string | null;
}

const FAILED = 'We could not add that piece just now. Please try again.';

/**
 * Adds a garment to the member's closet.
 *
 * @param input - See {@link SaveGarmentInput}.
 * @returns The new row, or a friendly message.
 * @remarks Order matters: both images upload first, then the row is inserted. If the
 * insert fails, the uploaded files are removed so no orphan ever counts against the
 * free storage quota. The images are cached locally last and best-effort.
 */
export async function saveGarment(input: SaveGarmentInput): Promise<Outcome<Garment>> {
  if (!supabase) return { ok: false, message: FAILED };
  if (input.cutout.size > MAX_UPLOAD_BYTES || input.thumb.size > MAX_UPLOAD_BYTES) {
    return { ok: false, message: 'That image is too large to store. Please try another photograph.' };
  }

  const id = crypto.randomUUID();
  const paths = storagePaths(input.userId, id);
  const bucket = supabase.storage.from('garments');
  const options = { contentType: 'image/webp', upsert: false };

  const first = await bucket.upload(paths.cutout, input.cutout, options);
  if (first.error) return { ok: false, message: FAILED };
  const second = await bucket.upload(paths.thumb, input.thumb, options);
  if (second.error) {
    await bucket.remove([paths.cutout]);
    return { ok: false, message: FAILED };
  }

  const { data, error } = await supabase
    .from('garments')
    .insert({
      id,
      user_id: input.userId,
      category: input.category,
      fabric: input.fabric,
      // A sensible default so the closet's weight filter works from day one; editable later.
      fabric_weight: suggestedWeight(input.fabric),
      dominant_hex: input.dominantHex,
      accent_hex: input.accentHex,
      cutout_path: paths.cutout,
      thumb_path: paths.thumb,
    })
    .select()
    .single();
  if (error || !data) {
    await bucket.remove([paths.cutout, paths.thumb]);
    return { ok: false, message: FAILED };
  }

  await Promise.all([putBlob(paths.cutout, input.cutout), putBlob(paths.thumb, input.thumb)]);
  return { ok: true, value: data };
}

/**
 * Removes a garment's local image copies (the closet's delete flow in Milestone 4 uses
 * this together with the database and Storage cleanup).
 *
 * @param garment - The garment whose cached images should go.
 * @returns Resolves when both cache entries are gone.
 */
export async function forgetCachedImages(garment: Pick<Garment, 'cutout_path' | 'thumb_path'>): Promise<void> {
  await Promise.all([deleteBlob(garment.cutout_path), deleteBlob(garment.thumb_path)]);
}
