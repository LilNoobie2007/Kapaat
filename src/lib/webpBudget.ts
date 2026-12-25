/**
 * Finds the best WebP quality and size that fits a byte budget, so every upload stays
 * well inside the Supabase free tier. Pure logic: the actual encoder is injected.
 * No dependencies.
 */

/**
 * A byte budget for one encoded image.
 *
 * @remarks `maxBytes` is the target; the database bucket enforces a separate 300 KB
 * ceiling.
 */
export interface WebpBudget {
  /** Largest acceptable file size in bytes. */
  maxBytes: number;
  /** Longest side to start from, in pixels. */
  startDim: number;
  /** Smallest longest side to try before giving up, in pixels. */
  minDim: number;
}

/**
 * Cutout budget: about 80 KB, comfortably under the 100 KB hard cap.
 *
 * @remarks Alpha-channel WebP is larger than opaque WebP, hence the generous
 * starting dimension that the search shrinks as needed.
 */
export const CUTOUT_BUDGET: WebpBudget = { maxBytes: 80_000, startDim: 1280, minDim: 480 };

/** Thumbnail budget: about 15 KB for the closet grid. */
export const THUMB_BUDGET: WebpBudget = { maxBytes: 15_000, startDim: 320, minDim: 96 };

/**
 * Encoder callback supplied by the caller.
 *
 * @remarks Receives a quality from 0 to 1 and a longest-side limit in pixels (the
 * encoder must only ever scale down), and resolves to the encoded blob.
 */
export type EncodeAt = (quality: number, maxDim: number) => Promise<Blob>;

/** Encoded image together with the settings that produced it. */
export interface EncodedImage {
  /** The WebP file. */
  blob: Blob;
  /** Quality used, 0 to 1. */
  quality: number;
  /** Longest-side limit used, in pixels. */
  maxDim: number;
}

const MAX_QUALITY = 0.92;
const MIN_QUALITY = 0.3;

/**
 * Finds the highest-quality encoding that fits the budget.
 *
 * @param encodeAt - Encoder callback, see {@link EncodeAt}.
 * @param budget - The byte budget, see {@link WebpBudget}.
 * @returns The best fitting image.
 * @throws Error when even the lowest quality at the smallest size is over budget.
 * @remarks At each size the search tries the top quality first (done if it fits), then
 * the bottom quality (if that still does not fit, shrink by 15% and retry), then
 * bisects quality six times. Size is roughly monotonic in quality, which is all this
 * needs. Sizes are shrunk before quality is crushed below 0.3 to avoid blocky fabric.
 */
export async function encodeWithinBudget(encodeAt: EncodeAt, budget: WebpBudget): Promise<EncodedImage> {
  for (let dim = budget.startDim; ; dim = Math.floor(dim * 0.85)) {
    const size = Math.max(dim, budget.minDim);

    const top = await encodeAt(MAX_QUALITY, size);
    if (top.size <= budget.maxBytes) return { blob: top, quality: MAX_QUALITY, maxDim: size };

    const bottom = await encodeAt(MIN_QUALITY, size);
    if (bottom.size <= budget.maxBytes) {
      let best: EncodedImage = { blob: bottom, quality: MIN_QUALITY, maxDim: size };
      let lo = MIN_QUALITY;
      let hi = MAX_QUALITY;
      for (let step = 0; step < 6; step++) {
        const mid = (lo + hi) / 2;
        const blob = await encodeAt(mid, size);
        if (blob.size <= budget.maxBytes) {
          best = { blob, quality: mid, maxDim: size };
          lo = mid;
        } else {
          hi = mid;
        }
      }
      return best;
    }

    if (size <= budget.minDim) throw new Error('KAPAAT_OVER_BUDGET');
  }
}
