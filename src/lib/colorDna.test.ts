/**
 * Unit tests for colour extraction. Depends on Vitest, culori and the colorDna module.
 */
import { describe, expect, it } from 'vitest';
import { extractColorDna, srgbToOklab } from './colorDna';

/** Builds an RGBA buffer from `[r, g, b, a, count]` runs. */
function pixels(...runs: Array<[number, number, number, number, number]>): Uint8ClampedArray {
  const total = runs.reduce((sum, run) => sum + run[4], 0);
  const out = new Uint8ClampedArray(total * 4);
  let at = 0;
  for (const [r, g, b, a, count] of runs) {
    for (let i = 0; i < count; i++, at += 4) out.set([r, g, b, a], at);
  }
  return out;
}

/** Largest per-channel difference between two `#rrggbb` strings. */
function hexDistance(a: string, b: string): number {
  const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [channels(a), channels(b)];
  return Math.max(...x.map((v, i) => Math.abs(v - (y[i] ?? 0))));
}

describe('srgbToOklab', () => {
  it('matches the reference values for red and white', () => {
    const [l, a, b] = srgbToOklab(255, 0, 0);
    expect(l).toBeCloseTo(0.627955, 4);
    expect(a).toBeCloseTo(0.224863, 4);
    expect(b).toBeCloseTo(0.125846, 4);
    const [wl, wa, wb] = srgbToOklab(255, 255, 255);
    expect(wl).toBeCloseTo(1, 4);
    expect(wa).toBeCloseTo(0, 3);
    expect(wb).toBeCloseTo(0, 3);
  });
});

describe('extractColorDna', () => {
  it('returns a single colour for a flat garment, with no accent', () => {
    const dna = extractColorDna(pixels([31, 58, 50, 255, 500]));
    expect(dna?.dominantHex).toBe('#1f3a32');
    expect(dna?.accentHex).toBeNull();
  });

  it('finds the main colour and a distinct accent', () => {
    const dna = extractColorDna(pixels([31, 42, 92, 255, 700], [184, 93, 59, 255, 300]));
    expect(hexDistance(dna?.dominantHex ?? '#000000', '#1f2a5c')).toBeLessThan(4);
    expect(hexDistance(dna?.accentHex ?? '#000000', '#b85d3b')).toBeLessThan(4);
  });

  it('does not treat shading on one fabric as an accent', () => {
    const dna = extractColorDna(pixels([200, 190, 170, 255, 500], [190, 180, 160, 255, 400], [180, 170, 150, 255, 300]));
    expect(dna?.accentHex).toBeNull();
  });

  it('ignores transparent background pixels entirely', () => {
    const dna = extractColorDna(pixels([0, 255, 0, 0, 5000], [184, 93, 59, 255, 100]));
    expect(dna?.dominantHex).toBe('#b85d3b');
    expect(dna?.accentHex).toBeNull();
    expect(dna?.sampleCount).toBe(100);
  });

  it('returns null when nothing is opaque', () => {
    expect(extractColorDna(pixels([10, 10, 10, 0, 50]))).toBeNull();
    expect(extractColorDna(new Uint8ClampedArray(0))).toBeNull();
  });

  it('is repeatable and shares sum to one', () => {
    const data = pixels([31, 42, 92, 255, 600], [184, 93, 59, 255, 250], [240, 235, 220, 255, 150]);
    const first = extractColorDna(data);
    expect(extractColorDna(data)).toEqual(first);
    const total = (first?.palette ?? []).reduce((sum, entry) => sum + entry.share, 0);
    expect(total).toBeCloseTo(1, 6);
  });

  it('samples large images without losing the main colour', () => {
    const dna = extractColorDna(pixels([31, 58, 50, 255, 90000], [166, 137, 75, 255, 10000]), { maxSamples: 2000 });
    expect(dna?.sampleCount).toBeLessThan(2100);
    expect(hexDistance(dna?.dominantHex ?? '#000000', '#1f3a32')).toBeLessThan(4);
    expect(hexDistance(dna?.accentHex ?? '#000000', '#a6894b')).toBeLessThan(4);
  });
});
