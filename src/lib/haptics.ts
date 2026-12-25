/**
 * Tiny haptic tap for shuffle and piece-lock actions. No dependencies.
 */

/**
 * Gives a short vibration where the browser supports it.
 *
 * @param milliseconds - Length of the tap (default 10, barely there).
 * @remarks `navigator.vibrate` does not exist on iOS Safari and can throw when the page
 * has not been interacted with, so every call is guarded and failure is silent.
 */
export function haptic(milliseconds = 10): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(milliseconds);
  } catch {
    /* A missing buzz is never worth an error. */
  }
}
