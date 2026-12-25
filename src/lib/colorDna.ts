/**
 * Colour DNA: finds a garment's dominant and accent colours from its pixels.
 * Depends on `culori` for OKLab/OKLCH conversion and hex output. Pure maths, so it
 * runs identically in a Web Worker, on the main thread and in tests.
 */
import { converter, formatHex } from 'culori';

const toOklch = converter('oklch');

/**
 * One colour found in a garment.
 *
 * @remarks `l`, `c`, `h` are OKLCH lightness (0 to 1), chroma (about 0 to 0.4) and
 * hue in degrees; `h` is 0 for greys. The stylist engine reads these directly.
 */
export interface PaletteEntry {
  /** Colour as `#rrggbb`. */
  hex: string;
  /** Fraction of the garment's opaque pixels, 0 to 1. */
  share: number;
  /** OKLCH lightness. */
  l: number;
  /** OKLCH chroma. */
  c: number;
  /** OKLCH hue in degrees. */
  h: number;
}

/**
 * Result of {@link extractColorDna}.
 *
 * @remarks `accentHex` is null for single-colour garments, which is common and fine.
 */
export interface ColorDna {
  /** The colour covering most of the garment. */
  dominantHex: string;
  /** A distinct secondary colour (print, trim, embroidery) or null. */
  accentHex: string | null;
  /** Every surviving cluster, largest first. */
  palette: PaletteEntry[];
  /** How many pixels were actually clustered after sampling. */
  sampleCount: number;
}

/**
 * Tuning knobs for {@link extractColorDna}; every field is optional.
 *
 * @remarks Defaults were chosen for phone photos of single garments.
 */
export interface ColorDnaOptions {
  /** Starting number of clusters (default 4). */
  k?: number;
  /** Cap on clustered pixels; larger images are strided down (default 4000). */
  maxSamples?: number;
  /** Pixels with alpha below this are ignored as background (default 200). */
  alphaMin?: number;
  /** K-Means iterations (default 12). */
  iterations?: number;
  /** PRNG seed so results are repeatable (default 1). */
  seed?: number;
  /** Smallest pixel share an accent may have (default 0.04). */
  minAccentShare?: number;
  /** Smallest OKLab distance between accent and dominant (default 0.1). */
  minAccentDistance?: number;
}

/**
 * Converts an sRGB colour to OKLab.
 *
 * @param r - Red, 0 to 255.
 * @param g - Green, 0 to 255.
 * @param b - Blue, 0 to 255.
 * @returns `[L, a, b]` in OKLab.
 * @remarks Björn Ottosson's matrices. K-Means runs in this space because Euclidean
 * distance in OKLab tracks perceived colour difference, so "similar" shades of a
 * fabric cluster together. Hand-rolled (not culori) because it runs per pixel.
 */
export function srgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lin = (v: number): number => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lr = lin(r);
  const lg = lin(g);
  const lb = lin(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Small, fast, seedable PRNG so clustering is deterministic. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Squared distance between point `i` of `pts` and centre `c` of `centres`. */
function dist2(pts: Float64Array, i: number, centres: Float64Array, c: number): number {
  const dl = (pts[i * 3] ?? 0) - (centres[c * 3] ?? 0);
  const da = (pts[i * 3 + 1] ?? 0) - (centres[c * 3 + 1] ?? 0);
  const db = (pts[i * 3 + 2] ?? 0) - (centres[c * 3 + 2] ?? 0);
  return dl * dl + da * da + db * db;
}

/** Turns an OKLab centre into a palette entry via culori. */
function entryFor(l: number, a: number, b: number, share: number): PaletteEntry {
  const color = { mode: 'oklab' as const, l, a, b };
  const lch = toOklch(color);
  return {
    hex: formatHex(color) ?? '#000000',
    share,
    l: lch?.l ?? l,
    c: lch?.c ?? 0,
    h: lch?.h ?? 0,
  };
}

/**
 * Finds a garment's dominant and accent colours.
 *
 * @param rgba - Pixel data in RGBA order (a canvas `ImageData.data`).
 * @param options - Optional tuning, see {@link ColorDnaOptions}.
 * @returns The colour DNA, or `null` when no pixel is opaque enough to count.
 * @remarks Only pixels with alpha at or above `alphaMin` are used, so the removed
 * background never tints the result. Pixels are strided down to `maxSamples`, then
 * clustered with seeded k-means++ / Lloyd iterations in OKLab. Clusters closer than
 * 0.05 OKLab units are merged (shading on one fabric is not an accent). The accent
 * is the remaining cluster with the best `(chroma + 0.02) * sqrt(share)` score that
 * is at least `minAccentDistance` from the dominant colour.
 */
export function extractColorDna(
  rgba: ArrayLike<number>,
  options: ColorDnaOptions = {},
): ColorDna | null {
  const {
    k = 4,
    maxSamples = 4000,
    alphaMin = 200,
    iterations = 12,
    seed = 1,
    minAccentShare = 0.04,
    minAccentDistance = 0.1,
  } = options;

  // Count opaque pixels first so the stride can be chosen to land near maxSamples.
  const total = Math.floor(rgba.length / 4);
  let opaque = 0;
  for (let i = 0; i < total; i++) if ((rgba[i * 4 + 3] ?? 0) >= alphaMin) opaque++;
  if (opaque === 0) return null;

  const stride = Math.max(1, Math.floor(opaque / maxSamples));
  const pts = new Float64Array(Math.ceil(opaque / stride) * 3);
  let n = 0;
  let seen = 0;
  for (let i = 0; i < total; i++) {
    if ((rgba[i * 4 + 3] ?? 0) < alphaMin) continue;
    if (seen++ % stride !== 0) continue;
    const [l, a, b] = srgbToOklab(rgba[i * 4] ?? 0, rgba[i * 4 + 1] ?? 0, rgba[i * 4 + 2] ?? 0);
    pts[n * 3] = l;
    pts[n * 3 + 1] = a;
    pts[n * 3 + 2] = b;
    n++;
  }

  const rand = mulberry32(seed);
  const kk = Math.max(1, Math.min(k, n));
  const centres = new Float64Array(kk * 3);

  // k-means++ seeding: spread the starting centres out so small accents are found.
  const first = Math.floor(rand() * n);
  centres.set(pts.subarray(first * 3, first * 3 + 3), 0);
  for (let c = 1; c < kk; c++) {
    const weights = new Float64Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      for (let j = 0; j < c; j++) best = Math.min(best, dist2(pts, i, centres, j));
      weights[i] = best;
      sum += best;
    }
    let pick = n - 1;
    if (sum > 0) {
      let target = rand() * sum;
      for (let i = 0; i < n; i++) {
        target -= weights[i] ?? 0;
        if (target <= 0) {
          pick = i;
          break;
        }
      }
    }
    centres.set(pts.subarray(pick * 3, pick * 3 + 3), c * 3);
  }

  // Lloyd iterations.
  const counts = new Int32Array(kk);
  const sums = new Float64Array(kk * 3);
  for (let it = 0; it < iterations; it++) {
    counts.fill(0);
    sums.fill(0);
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < kk; c++) {
        const d = dist2(pts, i, centres, c);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      counts[best] = (counts[best] ?? 0) + 1;
      for (let x = 0; x < 3; x++) sums[best * 3 + x] = (sums[best * 3 + x] ?? 0) + (pts[i * 3 + x] ?? 0);
    }
    for (let c = 0; c < kk; c++) {
      const count = counts[c] ?? 0;
      // An empty cluster keeps its old centre; it is dropped after the loop.
      if (count > 0) for (let x = 0; x < 3; x++) centres[c * 3 + x] = (sums[c * 3 + x] ?? 0) / count;
    }
  }

  // Final assignment counts, then merge near-identical clusters (largest first).
  counts.fill(0);
  for (let i = 0; i < n; i++) {
    let best = 0;
    let bestD = Infinity;
    for (let c = 0; c < kk; c++) {
      const d = dist2(pts, i, centres, c);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    counts[best] = (counts[best] ?? 0) + 1;
  }
  const order = Array.from({ length: kk }, (_, c) => c)
    .filter((c) => (counts[c] ?? 0) > 0)
    .sort((x, y) => (counts[y] ?? 0) - (counts[x] ?? 0));

  const kept: { lab: [number, number, number]; count: number }[] = [];
  for (const c of order) {
    const lab: [number, number, number] = [centres[c * 3] ?? 0, centres[c * 3 + 1] ?? 0, centres[c * 3 + 2] ?? 0];
    const count = counts[c] ?? 0;
    const near = kept.find((k2) => Math.hypot(k2.lab[0] - lab[0], k2.lab[1] - lab[1], k2.lab[2] - lab[2]) < 0.05);
    if (near) {
      const t = near.count + count;
      near.lab = [
        (near.lab[0] * near.count + lab[0] * count) / t,
        (near.lab[1] * near.count + lab[1] * count) / t,
        (near.lab[2] * near.count + lab[2] * count) / t,
      ];
      near.count = t;
    } else {
      kept.push({ lab, count });
    }
  }
  kept.sort((x, y) => y.count - x.count);

  const palette = kept.map((c) => entryFor(c.lab[0], c.lab[1], c.lab[2], c.count / n));
  const main = kept[0];
  const mainEntry = palette[0];
  if (!main || !mainEntry) return null;

  let accentHex: string | null = null;
  let bestScore = 0;
  for (let i = 1; i < kept.length; i++) {
    const cand = kept[i];
    const entry = palette[i];
    if (!cand || !entry || entry.share < minAccentShare) continue;
    const distance = Math.hypot(cand.lab[0] - main.lab[0], cand.lab[1] - main.lab[1], cand.lab[2] - main.lab[2]);
    if (distance < minAccentDistance) continue;
    const score = (entry.c + 0.02) * Math.sqrt(entry.share);
    if (score > bestScore) {
      bestScore = score;
      accentHex = entry.hex;
    }
  }

  return { dominantHex: mainEntry.hex, accentHex, palette, sampleCount: n };
}
