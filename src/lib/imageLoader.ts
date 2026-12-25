/**
 * Cache-first loading of garment images: IndexedDB first, Supabase Storage once, never
 * more than four downloads at a time. Depends on the image cache, paging limiter and the
 * Supabase client.
 */
import { getOrFetch } from './imageCache';
import { createLimiter } from './paging';
import { supabase } from './supabase';

const limit = createLimiter(4);
const inFlight = new Map<string, Promise<Blob | null>>();

/**
 * Loads one garment image.
 *
 * @param path - The Storage object path (also the cache key).
 * @returns The WebP blob, or `null` when it is neither cached nor downloadable.
 * @remarks Concurrent requests for the same path share one download. After the first
 * successful download an image never touches the network again on this device, which is
 * what keeps Supabase egress near zero.
 */
export function loadGarmentImage(path: string): Promise<Blob | null> {
  const existing = inFlight.get(path);
  if (existing) return existing;
  const request = getOrFetch(path, () =>
    limit(async () => {
      if (!supabase) return null;
      const { data, error } = await supabase.storage.from('garments').download(path);
      return error ? null : data;
    }),
  ).finally(() => inFlight.delete(path));
  inFlight.set(path, request);
  return request;
}
