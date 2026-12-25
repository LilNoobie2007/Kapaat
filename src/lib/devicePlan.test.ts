/**
 * Unit tests for device-capability policy and error wording. Depends on Vitest and
 * the devicePlan and studioErrors modules.
 */
import { describe, expect, it } from 'vitest';
import { backendOrder, isLowMemoryDevice, modelOrder } from './devicePlan';
import { friendlyStudioError } from './studioErrors';

describe('device plan', () => {
  it('treats 3 GB or less as low memory, using deviceMemory when present', () => {
    expect(isLowMemoryDevice({ deviceMemory: 2 })).toBe(true);
    expect(isLowMemoryDevice({ deviceMemory: 4, hardwareConcurrency: 2 })).toBe(false);
  });

  it('falls back to core count when memory is not reported', () => {
    expect(isLowMemoryDevice({ hardwareConcurrency: 4 })).toBe(true);
    expect(isLowMemoryDevice({ hardwareConcurrency: 6 })).toBe(false);
    expect(isLowMemoryDevice({})).toBe(false);
  });

  it('prefers MODNet on low-RAM phones and always keeps the other as fallback', () => {
    expect(modelOrder(true)).toEqual(['modnet', 'rmbg']);
    expect(modelOrder(false)).toEqual(['rmbg', 'modnet']);
  });

  it('tries WebGPU first and always ends with WASM', () => {
    expect(backendOrder(true)).toEqual(['webgpu', 'wasm']);
    expect(backendOrder(false)).toEqual(['wasm']);
  });
});

describe('friendlyStudioError', () => {
  it('never leaks internal codes', () => {
    for (const code of ['KAPAAT_NO_GARMENT', 'KAPAAT_DECODE', 'KAPAAT_OVER_BUDGET', 'KAPAAT_NO_MODEL', 'weird']) {
      expect(friendlyStudioError(code)).not.toMatch(/KAPAAT|model|memory/i);
    }
  });
});
