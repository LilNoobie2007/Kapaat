/**
 * Unit tests for the WebP byte-budget search using a fake encoder.
 * Depends on Vitest and the webpBudget module.
 */
import { describe, expect, it } from 'vitest';
import { CUTOUT_BUDGET, THUMB_BUDGET, encodeWithinBudget } from './webpBudget';

/** Fake encoder: size grows with quality and with area. */
const fake = (bytesPerPixelAtFullQuality: number) => async (quality: number, maxDim: number): Promise<Blob> =>
  new Blob([new Uint8Array(Math.round(maxDim * maxDim * quality * bytesPerPixelAtFullQuality))]);

describe('encodeWithinBudget', () => {
  it('keeps top quality when it already fits', async () => {
    const out = await encodeWithinBudget(fake(0.001), CUTOUT_BUDGET);
    expect(out.quality).toBe(0.92);
    expect(out.maxDim).toBe(1280);
  });

  it('lowers quality before size, landing just under budget', async () => {
    // At 1280px full quality would be ~104 KB, so quality alone can fix it.
    const out = await encodeWithinBudget(fake(0.07), CUTOUT_BUDGET);
    expect(out.maxDim).toBe(1280);
    expect(out.blob.size).toBeLessThanOrEqual(80_000);
    expect(out.blob.size).toBeGreaterThan(70_000);
    expect(out.quality).toBeLessThan(0.92);
  });

  it('shrinks the image when quality alone cannot fit', async () => {
    const out = await encodeWithinBudget(fake(0.5), CUTOUT_BUDGET);
    expect(out.maxDim).toBeLessThan(1280);
    expect(out.blob.size).toBeLessThanOrEqual(80_000);
  });

  it('meets the thumbnail budget', async () => {
    const out = await encodeWithinBudget(fake(0.4), THUMB_BUDGET);
    expect(out.blob.size).toBeLessThanOrEqual(15_000);
  });

  it('gives up with a clear error when nothing fits', async () => {
    let message = '';
    try {
      await encodeWithinBudget(fake(1000), THUMB_BUDGET);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toBe('KAPAAT_OVER_BUDGET');
  });
});
