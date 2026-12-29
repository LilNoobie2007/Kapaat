/**
 * Web Worker that turns a garment photograph into a studio cutout: decode, background
 * removal, mask cleanup, auto-crop, micro-contrast, colour DNA, zero-shot tags and dual
 * WebP encode. All heavy vision work happens here, off the main thread. Depends on the
 * adapter, encoder, pure image/colour modules and the message protocol.
 */
import { extractColorDna } from '../lib/colorDna';
import { CATEGORY_PROMPTS, FABRIC_PROMPTS, rankLabels } from '../lib/garmentLabels';
import {
  applyMaskAsAlpha,
  cleanMask,
  cropRgba,
  findOpaqueBounds,
  fitWithin,
  flattenOnto,
  liftMicroContrast,
  padBounds,
} from '../lib/imagePolish';
import { CUTOUT_BUDGET, THUMB_BUDGET, encodeWithinBudget } from '../lib/webpBudget';
import { encodeWebp } from './webpEncoder';
import type { StudioEvent, StudioRequest, StudioResult, StudioStage } from './mlProtocol';
import { loadSegmenter, loadTagger, type Segmenter, type Tagger } from './transformersAdapter';

/** Longest side photographs are shrunk to before the models see them. */
const MAX_INPUT_DIM = 1600;
/** Longest side of the flattened image given to the tagger. */
const TAG_DIM = 448;

const scope = self as unknown as {
  postMessage(message: StudioEvent): void;
  onmessage: ((event: MessageEvent<StudioRequest>) => void) | null;
};
const post = (message: StudioEvent): void => scope.postMessage(message);

let segmenterPromise: Promise<Segmenter> | null = null;
let taggerPromise: Promise<Tagger | null> | null = null;

/** Loads (once) the cutout model; a failure is not cached, so the next photo retries. */
function getSegmenter(): Promise<Segmenter> {
  segmenterPromise ??= loadSegmenter().catch((error: unknown) => {
    segmenterPromise = null;
    throw error;
  });
  return segmenterPromise;
}

/** Loads (once) the tagger; failure resolves to null so tagging is simply skipped. */
function getTagger(): Promise<Tagger | null> {
  taggerPromise ??= loadTagger().catch(() => null);
  return taggerPromise;
}

/** Copies RGBA data into an `ImageData` (the copy keeps TypeScript's buffer typing exact). */
function toImageData(rgba: ArrayLike<number>, width: number, height: number): ImageData {
  const copy = new Uint8ClampedArray(rgba.length);
  copy.set(rgba);
  return new ImageData(copy, width, height);
}

/** Paints RGBA pixels onto a fresh canvas. */
function rgbaToCanvas(rgba: ArrayLike<number>, width: number, height: number): OffscreenCanvas {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('KAPAAT_DECODE');
  ctx.putImageData(toImageData(rgba, width, height), 0, 0);
  return canvas;
}

/** Returns the canvas scaled so its longest side is at most `maxDim` (never enlarged). */
function scaledCanvas(source: OffscreenCanvas, maxDim: number): OffscreenCanvas {
  const size = fitWithin(source.width, source.height, maxDim);
  if (size.width === source.width && size.height === source.height) return source;
  const out = new OffscreenCanvas(size.width, size.height);
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('KAPAAT_DECODE');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, size.width, size.height);
  return out;
}

/** Decodes a photograph (honouring EXIF rotation) into RGBA at a model-friendly size. */
async function decode(file: Blob): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('KAPAAT_DECODE');
  }
  const size = fitWithin(bitmap.width, bitmap.height, MAX_INPUT_DIM);
  const canvas = new OffscreenCanvas(size.width, size.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('KAPAAT_DECODE');
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return { rgba: ctx.getImageData(0, 0, size.width, size.height).data, width: size.width, height: size.height };
}

/** Runs the whole pipeline for one photograph. */
async function processPhoto(id: string, file: Blob): Promise<StudioResult> {
  const stage = (value: StudioStage): void => post({ type: 'stage', id, stage: value });

  stage('decoding');
  const photo = await decode(file);

  stage('cutting');
  const segmenter = await getSegmenter();
  const mask = cleanMask(
    await segmenter.run(photo.rgba, photo.width, photo.height),
    photo.width,
    photo.height,
  );
  applyMaskAsAlpha(photo.rgba, mask);

  stage('polishing');
  const tight = findOpaqueBounds(photo.rgba, photo.width, photo.height);
  if (!tight) throw new Error('KAPAAT_NO_GARMENT');
  const bounds = padBounds(tight, photo.width, photo.height);
  const cropped = cropRgba(photo.rgba, photo.width, bounds);
  // Colour is measured before the contrast lift so it reflects the real fabric.
  const dna = extractColorDna(cropped);
  if (!dna) throw new Error('KAPAAT_NO_GARMENT');
  liftMicroContrast(cropped);
  const cutoutCanvas = rgbaToCanvas(cropped, bounds.width, bounds.height);

  stage('tagging');
  let categories: StudioResult['categories'] = [];
  let fabrics: StudioResult['fabrics'] = [];
  const tagger = await getTagger();
  if (tagger) {
    try {
      // The tagger sees the piece on plain white at a small size.
      const flat = scaledCanvas(cutoutCanvas, TAG_DIM);
      const flatCtx = flat.getContext('2d', { willReadFrequently: true });
      if (flatCtx) {
        const pixels = flatCtx.getImageData(0, 0, flat.width, flat.height).data;
        const opaque = flattenOnto(pixels);
        const [cat, fab] = await Promise.all([
          tagger.classify(opaque, flat.width, flat.height, Object.values(CATEGORY_PROMPTS)),
          tagger.classify(opaque, flat.width, flat.height, Object.values(FABRIC_PROMPTS)),
        ]);
        categories = rankLabels(CATEGORY_PROMPTS, cat, 5);
        fabrics = rankLabels(FABRIC_PROMPTS, fab, 3);
      }
    } catch {
      // Tagging is a convenience; the member can still choose by hand.
    }
  }

  stage('encoding');
  const longest = Math.max(cutoutCanvas.width, cutoutCanvas.height);
  const cutout = await encodeWithinBudget(
    (quality, maxDim) => encodeWebp(scaledCanvas(cutoutCanvas, maxDim), quality),
    { ...CUTOUT_BUDGET, startDim: Math.min(CUTOUT_BUDGET.startDim, longest) },
  );
  const thumb = await encodeWithinBudget(
    (quality, maxDim) => encodeWebp(scaledCanvas(cutoutCanvas, maxDim), quality),
    { ...THUMB_BUDGET, startDim: Math.min(THUMB_BUDGET.startDim, longest) },
  );

  const outSize = fitWithin(cutoutCanvas.width, cutoutCanvas.height, cutout.maxDim);
  return {
    cutout: cutout.blob,
    thumb: thumb.blob,
    width: outSize.width,
    height: outSize.height,
    dominantHex: dna.dominantHex,
    accentHex: dna.accentHex,
    palette: dna.palette,
    categories,
    fabrics,
    taggerAvailable: tagger !== null,
  };
}

// Requests are handled strictly one after another: a phone should never hold two
// 1024-pixel model passes in memory at once.
let queue: Promise<void> = Promise.resolve();

scope.onmessage = (event) => {
  const request = event.data;
  queue = queue.then(async () => {
    if (request.type === 'warm') {
      try {
        const segmenter = await getSegmenter();
        post({ type: 'ready', backend: segmenter.backend, model: segmenter.name });
        void getTagger(); // Quietly start the tagger download in the background.
      } catch (error) {
        post({ type: 'warm-failed', message: error instanceof Error ? error.message : 'KAPAAT_NO_MODEL' });
      }
      return;
    }
    try {
      const result = await processPhoto(request.id, request.file);
      post({ type: 'result', id: request.id, result });
    } catch (error) {
      post({ type: 'error', id: request.id, message: error instanceof Error ? error.message : 'unknown' });
    }
  });
};