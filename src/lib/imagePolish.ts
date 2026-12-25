/**
 * Pixel-level helpers for turning a raw cutout into a studio-quality garment image:
 * mask-to-alpha, auto-crop, micro-contrast lift and resize maths. No dependencies;
 * everything works on plain RGBA arrays so it is testable and worker-safe.
 */

/**
 * A rectangle in pixel coordinates.
 *
 * @remarks `left`/`top` are the first included pixel; size is in pixels.
 */
export interface Bounds {
  /** First included column. */
  left: number;
  /** First included row. */
  top: number;
  /** Width in pixels. */
  width: number;
  /** Height in pixels. */
  height: number;
}

/**
 * Writes a segmentation mask into an image's alpha channel.
 *
 * @param rgba - Pixel data to modify in place (RGBA order).
 * @param mask - One byte per pixel, 0 (background) to 255 (garment); `width * height` long.
 * @param low - Mask values at or below this become fully transparent (default 20).
 * @param high - Mask values at or above this become fully opaque (default 235).
 * @returns The same `rgba` array, for chaining.
 * @remarks The soft ramp between `low` and `high` removes the faint halo that raw
 * model output leaves around a garment while keeping edges naturally feathered.
 */
export function applyMaskAsAlpha(
  rgba: Uint8ClampedArray,
  mask: ArrayLike<number>,
  low = 20,
  high = 235,
): Uint8ClampedArray {
  const span = Math.max(1, high - low);
  const count = Math.min(Math.floor(rgba.length / 4), mask.length);
  for (let i = 0; i < count; i++) {
    const t = Math.min(1, Math.max(0, ((mask[i] ?? 0) - low) / span));
    rgba[i * 4 + 3] = Math.round(t * 255);
  }
  return rgba;
}

/**
 * Finds the tight rectangle around everything that is not transparent.
 *
 * @param rgba - Pixel data (RGBA order).
 * @param width - Image width in pixels.
 * @param height - Image height in pixels.
 * @param alphaMin - Alpha at or above this counts as garment (default 24, which
 * ignores stray faint specks).
 * @returns The bounds, or `null` when the image is fully transparent.
 */
export function findOpaqueBounds(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  alphaMin = 24,
): Bounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((rgba[(y * width + x) * 4 + 3] ?? 0) >= alphaMin) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/**
 * Adds breathing room around bounds, clamped to the image.
 *
 * @param bounds - The tight bounds.
 * @param imageWidth - Full image width.
 * @param imageHeight - Full image height.
 * @param fraction - Padding as a fraction of the longer side (default 0.04).
 * @returns Padded bounds, never outside the image.
 * @remarks At least 2 pixels are added so very small subjects still get a margin.
 */
export function padBounds(bounds: Bounds, imageWidth: number, imageHeight: number, fraction = 0.04): Bounds {
  const pad = Math.max(2, Math.round(Math.max(bounds.width, bounds.height) * fraction));
  const left = Math.max(0, bounds.left - pad);
  const top = Math.max(0, bounds.top - pad);
  const right = Math.min(imageWidth, bounds.left + bounds.width + pad);
  const bottom = Math.min(imageHeight, bounds.top + bounds.height + pad);
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * Copies a rectangle out of an image.
 *
 * @param rgba - Source pixels (RGBA order).
 * @param width - Source width.
 * @param bounds - Rectangle to copy; must lie inside the image.
 * @returns A new, tightly packed RGBA array of `bounds.width * bounds.height` pixels.
 */
export function cropRgba(rgba: ArrayLike<number>, width: number, bounds: Bounds): Uint8ClampedArray {
  const out = new Uint8ClampedArray(bounds.width * bounds.height * 4);
  for (let y = 0; y < bounds.height; y++) {
    for (let x = 0; x < bounds.width; x++) {
      const src = ((bounds.top + y) * width + bounds.left + x) * 4;
      const dst = (y * bounds.width + x) * 4;
      for (let c = 0; c < 4; c++) out[dst + c] = rgba[src + c] ?? 0;
    }
  }
  return out;
}

/**
 * Applies a gentle S-curve to the colour channels, in place.
 *
 * @param rgba - Pixel data to modify in place (RGBA order). Alpha is untouched.
 * @param amount - Blend between the original (0) and a full smoothstep curve (1).
 * The default 0.3 lifts mid-tone contrast by about 15%.
 * @returns The same `rgba` array, for chaining.
 * @remarks Black and white are fixed points, so the lift never clips highlights or
 * crushes shadows. Fully transparent pixels are skipped.
 */
export function liftMicroContrast(rgba: Uint8ClampedArray, amount = 0.3): Uint8ClampedArray {
  // Precomputed lookup: one smoothstep evaluation per possible byte value.
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    const x = v / 255;
    const curved = x * x * (3 - 2 * x);
    lut[v] = Math.round(255 * (x * (1 - amount) + curved * amount));
  }
  for (let i = 0; i < rgba.length; i += 4) {
    if ((rgba[i + 3] ?? 0) === 0) continue;
    rgba[i] = lut[rgba[i] ?? 0] ?? 0;
    rgba[i + 1] = lut[rgba[i + 1] ?? 0] ?? 0;
    rgba[i + 2] = lut[rgba[i + 2] ?? 0] ?? 0;
  }
  return rgba;
}

/**
 * Composites an image over a solid background, returning an opaque copy.
 *
 * @param rgba - Source pixels (RGBA order); not modified.
 * @param background - Background as `[r, g, b]`, 0 to 255 (default white).
 * @returns A new opaque RGBA array.
 * @remarks The garment tagger sees the piece on plain white so the removed background
 * and checkerboard-like transparency cannot confuse it.
 */
export function flattenOnto(
  rgba: ArrayLike<number>,
  background: readonly [number, number, number] = [255, 255, 255],
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    const a = (rgba[i + 3] ?? 0) / 255;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round((rgba[i + c] ?? 0) * a + background[c]! * (1 - a));
    out[i + 3] = 255;
  }
  return out;
}

/**
 * Scales dimensions down to fit within a longest-side limit, never up.
 *
 * @param width - Current width.
 * @param height - Current height.
 * @param maxDim - Maximum length of the longer side.
 * @returns New integer dimensions of at least 1 pixel, preserving aspect ratio.
 */
export function fitWithin(width: number, height: number, maxDim: number): { width: number; height: number } {
  const scale = Math.min(1, maxDim / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
