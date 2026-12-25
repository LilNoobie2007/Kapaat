/**
 * WebP encoding for the ML worker: native `OffscreenCanvas` encoding where the browser
 * supports it, with a WASM encoder fallback for Safari (which cannot encode WebP from
 * a canvas). Depends on `@jsquash/webp`, loaded on demand.
 */

/** Remembers whether native WebP encoding works, after the first attempt. */
let nativeWorks: boolean | undefined;

/**
 * Encodes a canvas as WebP.
 *
 * @param canvas - The canvas to encode (alpha is preserved).
 * @param quality - Quality from 0 to 1.
 * @returns A blob whose type is `image/webp`.
 * @remarks Browsers that cannot encode WebP silently return PNG, so the blob type is
 * checked rather than trusted. The first failure switches permanently to the WASM
 * encoder, which is lazy-loaded so Chrome users never download it.
 */
export async function encodeWebp(canvas: OffscreenCanvas, quality: number): Promise<Blob> {
  if (nativeWorks !== false) {
    try {
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
      if (blob.type === 'image/webp') {
        nativeWorks = true;
        return blob;
      }
    } catch {
      // Fall through to the WASM encoder.
    }
    nativeWorks = false;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('KAPAAT_DECODE');
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { default: encode } = await import('@jsquash/webp/encode');
  const bytes = await encode(image, { quality: Math.round(quality * 100) });
  return new Blob([bytes], { type: 'image/webp' });
}
