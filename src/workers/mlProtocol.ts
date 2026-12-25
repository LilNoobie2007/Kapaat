/**
 * Message contract between the main thread and the ML Web Worker. Type-only module:
 * depends on the taxonomy, colour and label types and emits no runtime code.
 */
import type { PaletteEntry } from '../lib/colorDna';
import type { Ranked } from '../lib/garmentLabels';
import type { Fabric, GarmentCategory } from '../types/taxonomy';

/** Compute backend the segmentation model ended up on. */
export type StudioBackend = 'webgpu' | 'wasm';

/** Which cutout model is running; `modnet` is the lighter fallback. */
export type StudioModel = 'rmbg' | 'modnet';

/** Progress steps of one photograph, in order. */
export type StudioStage = 'decoding' | 'cutting' | 'polishing' | 'tagging' | 'encoding';

/**
 * Everything the worker learned about one photograph.
 *
 * @remarks Blobs are structured-cloned across the thread boundary, so no copy of the
 * pixels stays on the main thread. `taggerAvailable` is false when the zero-shot
 * model could not load; the member then picks the category by hand.
 */
export interface StudioResult {
  /** Transparent, cropped, polished WebP (about 80 KB). */
  cutout: Blob;
  /** Small WebP for the closet grid (about 15 KB). */
  thumb: Blob;
  /** Cutout width in pixels. */
  width: number;
  /** Cutout height in pixels. */
  height: number;
  /** Dominant colour, `#rrggbb`. */
  dominantHex: string;
  /** Accent colour or null. */
  accentHex: string | null;
  /** All clusters found. */
  palette: PaletteEntry[];
  /** Best category guesses, strongest first. */
  categories: Ranked<GarmentCategory>[];
  /** Best fabric guesses, strongest first. */
  fabrics: Ranked<Fabric>[];
  /** Whether the zero-shot tagger ran. */
  taggerAvailable: boolean;
}

/** Messages the main thread sends to the worker. */
export type StudioRequest =
  | { type: 'warm' }
  | { type: 'process'; id: string; file: Blob };

/** Messages the worker sends back. */
export type StudioEvent =
  | { type: 'ready'; backend: StudioBackend; model: StudioModel }
  | { type: 'warm-failed'; message: string }
  | { type: 'stage'; id: string; stage: StudioStage }
  | { type: 'result'; id: string; result: StudioResult }
  | { type: 'error'; id: string; message: string };
