/**
 * The ONLY file that talks to `@huggingface/transformers`. It loads the background
 * removal and zero-shot tagging models and exposes small, typed, library-agnostic
 * interfaces. Keeping every library call here means a future API change has one
 * place to fix. Runs inside the ML Web Worker.
 */
import { AutoModel, AutoProcessor, RawImage, env, pipeline } from '@huggingface/transformers';
import { backendOrder, isLowMemoryDevice, modelOrder } from '../lib/devicePlan';
import type { StudioBackend, StudioModel } from './mlProtocol';

/**
 * Background-removal model, quantized (q8). Licence: BRIA RMBG-1.4 is free for
 * non-commercial use, which covers a private circle of friends and family.
 */
const RMBG_ID = 'briaai/RMBG-1.4';

/** Lighter, Apache-2.0 portrait matting model used on low-RAM phones and as fallback. */
const MODNET_ID = 'Xenova/modnet';

/**
 * Zero-shot tagger. TinyCLIP has no confirmed transformers.js ONNX build, so this is
 * the verified CLIP checkpoint (q8 files exist). Swap the id here to try a smaller
 * CLIP-family model; nothing else in the app depends on which one it is.
 */
const TAGGER_ID = 'Xenova/clip-vit-base-patch32';

/** Cutout engine: turns RGBA pixels into a same-sized mask. */
export interface Segmenter {
  /** Which model is running. */
  name: StudioModel;
  /** Which backend it runs on. */
  backend: StudioBackend;
  /**
   * Predicts a foreground mask.
   *
   * @param rgba - Image pixels (RGBA order).
   * @param width - Image width.
   * @param height - Image height.
   * @returns One byte per pixel, 0 (background) to 255 (garment).
   */
  run(rgba: Uint8ClampedArray, width: number, height: number): Promise<Uint8ClampedArray>;
}

/** Zero-shot classifier. */
export interface Tagger {
  /**
   * Scores candidate labels against an image.
   *
   * @param rgba - Opaque image pixels (RGBA order).
   * @param width - Image width.
   * @param height - Image height.
   * @param labels - Candidate label texts.
   * @returns A `{ label, score }` entry per label.
   */
  classify(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    labels: string[],
  ): Promise<Array<{ label: string; score: number }>>;
}

// Narrow structural views of the library objects we use, cast once at the boundary.
interface TensorLike {
  data: ArrayLike<number>;
  dims: readonly number[];
  to(dtype: string): TensorLike;
}
interface MaskImage {
  data: ArrayLike<number>;
  channels: number;
  resize(width: number, height: number): Promise<MaskImage>;
}
interface RawImageCtor {
  new (data: Uint8ClampedArray, width: number, height: number, channels: number): MaskImage;
}
interface Loader {
  from_pretrained(id: string, options: object): Promise<unknown>;
}
type SegModel = (inputs: { input: unknown }) => Promise<{ output: ArrayLike<TensorLike> }>;
type SegProcessor = (image: object) => Promise<{ pixel_values: unknown }>;
type Classifier = (image: object, labels: string[]) => Promise<unknown>;
type PipelineFactory = (task: string, id: string, options: object) => Promise<Classifier>;

const Raw = RawImage as unknown as RawImageCtor;

/** Applies one-time library settings. */
function configureEnvironment(): void {
  const settings = env as unknown as Record<string, unknown>;
  settings['allowLocalModels'] = false;
  settings['useBrowserCache'] = true;
  // v4 can cache the ONNX WASM binary too, which keeps the studio working offline.
  settings['useWasmCache'] = true;
}

/** True when the browser exposes a usable WebGPU adapter inside this worker. */
async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<object | null> } }).gpu;
  if (!gpu) return false;
  try {
    return (await gpu.requestAdapter()) !== null;
  } catch {
    return false;
  }
}

/**
 * Builds one segmenter for a given model and backend.
 *
 * @param name - Which model to load.
 * @param backend - Which compute backend to request.
 * @returns A ready segmenter (not yet smoke-tested).
 * @remarks RMBG-1.4 is given its preprocessing config explicitly (1024x1024, mean 0.5,
 * std 1) so it works whether or not the repo ships a processor config.
 */
async function buildSegmenter(name: StudioModel, backend: StudioBackend): Promise<Segmenter> {
  const id = name === 'rmbg' ? RMBG_ID : MODNET_ID;
  const modelOptions =
    name === 'rmbg'
      ? { config: { model_type: 'custom' }, device: backend, dtype: 'q8' }
      : { device: backend, dtype: 'q8' };
  const processorOptions =
    name === 'rmbg'
      ? {
          config: {
            do_normalize: true,
            do_pad: false,
            do_rescale: true,
            do_resize: true,
            image_mean: [0.5, 0.5, 0.5],
            feature_extractor_type: 'ImageFeatureExtractor',
            image_std: [1, 1, 1],
            resample: 2,
            rescale_factor: 0.00392156862745098,
            size: { width: 1024, height: 1024 },
          },
        }
      : {};

  const model = (await (AutoModel as unknown as Loader).from_pretrained(id, modelOptions)) as SegModel;
  const processor = (await (AutoProcessor as unknown as Loader).from_pretrained(id, processorOptions)) as SegProcessor;

  return {
    name,
    backend,
    async run(rgba, width, height) {
      const image = new Raw(rgba, width, height, 4);
      const { pixel_values } = await processor(image);
      const { output } = await model({ input: pixel_values });
      const first = output[0];
      if (!first) throw new Error('KAPAAT_NO_MODEL');
      // Clamp quantized float output to [0, 1] before converting to bytes:
      // `.to('uint8')` wraps values >1.0 to 0 (pinholes) and <0.0 to 255 (halo dust).
      const cpu = first.to('float32');
      const maskH = cpu.dims[cpu.dims.length - 2] ?? height;
      const maskW = cpu.dims[cpu.dims.length - 1] ?? width;
      const clamped = new Uint8ClampedArray(maskW * maskH);
      for (let i = 0; i < clamped.length; i++) {
        const value = cpu.data[i] ?? 0;
        clamped[i] = Math.round(Math.min(1, Math.max(0, value)) * 255);
      }
      const mask = await new Raw(clamped, maskW, maskH, 1).resize(width, height);
      // The mask should be single-channel; if not, take the first channel of each pixel.
      const out = new Uint8ClampedArray(width * height);
      for (let i = 0; i < out.length; i++) out[i] = mask.data[i * mask.channels] ?? 0;
      return out;
    },
  };
}

/**
 * Loads the best working segmenter for this phone.
 *
 * @returns A segmenter that has already completed one real inference.
 * @throws Error `KAPAAT_NO_MODEL` when no model/backend combination works.
 * @remarks Tries models in {@link modelOrder} (MODNet first on low-RAM phones) and, for
 * each, backends in {@link backendOrder} (WebGPU, then WASM). A tiny smoke inference
 * after loading surfaces WebGPU operator failures early, so a broken GPU path falls
 * back to the CPU path before the member ever uploads a photograph.
 */
export async function loadSegmenter(): Promise<Segmenter> {
  configureEnvironment();
  const low = isLowMemoryDevice({
    deviceMemory: (navigator as unknown as { deviceMemory?: number }).deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency,
  });
  const backends = backendOrder(await hasWebGpu());
  for (const name of modelOrder(low)) {
    for (const backend of backends) {
      try {
        const segmenter = await buildSegmenter(name, backend);
        await segmenter.run(new Uint8ClampedArray(64 * 64 * 4).fill(128), 64, 64);
        return segmenter;
      } catch {
        // Try the next backend, then the next model.
      }
    }
  }
  throw new Error('KAPAAT_NO_MODEL');
}

/**
 * Loads the zero-shot garment tagger.
 *
 * @returns A tagger.
 * @throws Error when the model cannot load; callers treat this as "no suggestions".
 * @remarks Always runs on WASM: the CLIP model is small enough that the CPU path is fast,
 * and it keeps the GPU free for the cutout model.
 */
export async function loadTagger(): Promise<Tagger> {
  configureEnvironment();
  const classifier = await (pipeline as unknown as PipelineFactory)('zero-shot-image-classification', TAGGER_ID, {
    device: 'wasm',
    dtype: 'q8',
  });
  return {
    async classify(rgba, width, height, labels) {
      const raw = await classifier(new Raw(rgba, width, height, 4), labels);
      // A single image returns a flat list; be tolerant of a nested one.
      const list = Array.isArray(raw) && Array.isArray(raw[0]) ? (raw[0] as unknown[]) : (raw as unknown[]);
      return list.map((entry) => {
        const { label, score } = entry as { label: string; score: number };
        return { label, score };
      });
    },
  };
}