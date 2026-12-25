/**
 * Garment row type shared by the store, the closet and the stylist.
 * Depends on the database types.
 */
import type { Database } from './database';

/**
 * One row of `public.garments`.
 *
 * @remarks `cutout_path` and `thumb_path` are Storage object paths inside the
 * owner's own folder; the same strings key the local IndexedDB image cache.
 */
export type Garment = Database['public']['Tables']['garments']['Row'];

/**
 * The columns a member may change on an existing garment.
 *
 * @remarks Photographs and colour DNA are fixed once a piece is added; everything here
 * is editable from the closet's detail sheet.
 */
export type GarmentPatch = Partial<
  Pick<Garment, 'category' | 'fabric' | 'fabric_weight' | 'occasion_tags' | 'purchase_price_inr' | 'in_wash'>
>;
