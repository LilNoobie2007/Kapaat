/**
 * Unit tests for mask application, auto-crop and contrast maths. Depends on Vitest
 * and the imagePolish module.
 */
import { describe, expect, it } from 'vitest';
import {
  applyMaskAsAlpha,
  cropRgba,
  findOpaqueBounds,
  fitWithin,
  flattenOnto,
  liftMicroContrast,
  padBounds,
} from './imagePolish';

/** Makes a w*h transparent image with an opaque rectangle painted in. */
function withRect(w: number, h: number, rect: { x: number; y: number; w: number; h: number }): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) data.set([200, 100, 50, 255], (y * w + x) * 4);
  }
  return data;
}

describe('applyMaskAsAlpha', () => {
  it('maps mask values to alpha with a soft ramp', () => {
    const rgba = new Uint8ClampedArray(4 * 4).fill(100);
    applyMaskAsAlpha(rgba, [0, 20, 128, 255]);
    expect([rgba[3], rgba[7], rgba[11], rgba[15]]).toEqual([0, 0, 128, 255]);
  });
});

describe('auto-crop', () => {
  it('finds the tight bounds of the garment', () => {
    const data = withRect(20, 10, { x: 5, y: 2, w: 8, h: 4 });
    expect(findOpaqueBounds(data, 20, 10)).toEqual({ left: 5, top: 2, width: 8, height: 4 });
  });

  it('returns null for an empty image and ignores faint specks', () => {
    expect(findOpaqueBounds(new Uint8ClampedArray(20 * 4), 5, 4)).toBeNull();
    const speck = new Uint8ClampedArray(5 * 4 * 4);
    speck[3] = 10;
    expect(findOpaqueBounds(speck, 5, 4)).toBeNull();
  });

  it('pads proportionally and never leaves the image', () => {
    const padded = padBounds({ left: 40, top: 40, width: 100, height: 50 }, 200, 200, 0.04);
    expect(padded).toEqual({ left: 36, top: 36, width: 108, height: 58 });
    expect(padBounds({ left: 0, top: 0, width: 200, height: 200 }, 200, 200)).toEqual({ left: 0, top: 0, width: 200, height: 200 });
    expect(padBounds({ left: 5, top: 5, width: 2, height: 2 }, 100, 100).left).toBe(3);
  });

  it('crops exactly the requested pixels', () => {
    const data = withRect(20, 10, { x: 5, y: 2, w: 8, h: 4 });
    const crop = cropRgba(data, 20, { left: 5, top: 2, width: 8, height: 4 });
    expect(crop.length).toBe(8 * 4 * 4);
    expect(Array.from(crop.subarray(0, 4))).toEqual([200, 100, 50, 255]);
    expect(findOpaqueBounds(crop, 8, 4)).toEqual({ left: 0, top: 0, width: 8, height: 4 });
  });
});

describe('liftMicroContrast', () => {
  it('keeps black, white and mid-grey fixed and spreads the tones between', () => {
    const rgba = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 128, 128, 128, 255, 64, 64, 64, 255, 192, 192, 192, 255]);
    liftMicroContrast(rgba);
    expect(rgba[0]).toBe(0);
    expect(rgba[4]).toBe(255);
    expect(Math.abs((rgba[8] ?? 0) - 128)).toBeLessThanOrEqual(1);
    expect(rgba[12]).toBeLessThan(64);
    expect(rgba[16]).toBeGreaterThan(192);
  });

  it('leaves alpha and transparent pixels alone, and amount 0 is identity', () => {
    const rgba = new Uint8ClampedArray([64, 64, 64, 77, 64, 64, 64, 0]);
    liftMicroContrast(rgba);
    expect(rgba[3]).toBe(77);
    expect(rgba[4]).toBe(64);
    const same = new Uint8ClampedArray([64, 90, 200, 255]);
    liftMicroContrast(same, 0);
    expect(Array.from(same)).toEqual([64, 90, 200, 255]);
  });
});

describe('flattenOnto and fitWithin', () => {
  it('composites over white and goes opaque', () => {
    const flat = flattenOnto(new Uint8ClampedArray([0, 0, 0, 0, 100, 50, 0, 255, 0, 0, 0, 128]));
    expect(Array.from(flat.subarray(0, 4))).toEqual([255, 255, 255, 255]);
    expect(Array.from(flat.subarray(4, 8))).toEqual([100, 50, 0, 255]);
    expect(flat[8]).toBeCloseTo(127, 0);
  });

  it('only ever scales down', () => {
    expect(fitWithin(3000, 1500, 1500)).toEqual({ width: 1500, height: 750 });
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1, 5000, 100)).toEqual({ width: 1, height: 100 });
  });
});
