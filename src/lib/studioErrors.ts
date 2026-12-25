/**
 * Turns internal studio failures into calm, non-technical sentences.
 * No dependencies.
 */

/**
 * Friendly wording for a studio error.
 *
 * @param raw - The error message, usually one of the internal `KAPAAT_*` codes.
 * @returns Copy safe to show a non-technical member; never mentions models or memory.
 * @remarks Unknown errors fall back to a generic retry message.
 */
export function friendlyStudioError(raw: string): string {
  if (raw.includes('KAPAAT_NO_GARMENT')) {
    return 'We could not find the piece in that photograph. Try a plainer background with good light.';
  }
  if (raw.includes('KAPAAT_DECODE')) {
    return 'We could not open that photograph. A JPEG or PNG works best.';
  }
  if (raw.includes('KAPAAT_OVER_BUDGET')) {
    return 'That photograph is too detailed to store. Try a closer, simpler shot.';
  }
  if (raw.includes('KAPAAT_NO_MODEL')) {
    return 'Your studio is not ready yet. Please check your connection and try again.';
  }
  return 'Something did not go through. Please try that photograph again.';
}
