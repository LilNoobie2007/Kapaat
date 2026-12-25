/**
 * Decides which cutout model and compute backend to try first on this phone.
 * Pure functions, no dependencies beyond protocol types, so the policy is testable.
 */
import type { StudioBackend, StudioModel } from '../workers/mlProtocol';

/**
 * Guesses whether the device is memory-constrained.
 *
 * @param info - `navigator.deviceMemory` (GB, Chromium only) and
 * `navigator.hardwareConcurrency`.
 * @returns True when the lighter model should be preferred.
 * @remarks Chromium reports `deviceMemory` rounded to a power of two, so 3 GB or less
 * is "low". Safari and Firefox do not report it, so core count (4 or fewer) stands
 * in as a proxy for older, smaller phones.
 */
export function isLowMemoryDevice(info: { deviceMemory?: number; hardwareConcurrency?: number }): boolean {
  if (info.deviceMemory !== undefined) return info.deviceMemory <= 3;
  return (info.hardwareConcurrency ?? 8) <= 4;
}

/**
 * Orders the cutout models by preference.
 *
 * @param lowMemory - Result of {@link isLowMemoryDevice}.
 * @returns RMBG-1.4 first on capable phones, MODNet first on low-RAM phones. The
 * other model is always kept as the fallback.
 */
export function modelOrder(lowMemory: boolean): StudioModel[] {
  return lowMemory ? ['modnet', 'rmbg'] : ['rmbg', 'modnet'];
}

/**
 * Orders compute backends by preference.
 *
 * @param hasWebGpu - Whether a WebGPU adapter was obtained.
 * @returns WebGPU first when available, always followed by the WASM CPU fallback.
 */
export function backendOrder(hasWebGpu: boolean): StudioBackend[] {
  return hasWebGpu ? ['webgpu', 'wasm'] : ['wasm'];
}
