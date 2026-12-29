/**
 * Interactive cross-tab guided tour overlay. Highlights real UI sections with a
 * brass spotlight ring as the shell navigates between tabs and Closet modes.
 */
import { useEffect, useState } from 'react';
import { tourLabels, type TourStep } from '../lib/tourSteps';
import type { ToneId } from '../types/profile';

const TOUR_DONE_KEY = 'kapaat.tour.done.v1';

/** Lifecycle mode of the guided tour. */
export type TourMode = 'idle' | 'invite' | 'active';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Checks whether the member has already completed or skipped the first-run tour.
 *
 * @returns True if the tour prompt should not auto-open again.
 */
export function hasCompletedTour(): boolean {
  try {
    return window.localStorage.getItem(TOUR_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Marks the first-run guided tour as seen on this device.
 */
export function markTourCompleted(): void {
  try {
    window.localStorage.setItem(TOUR_DONE_KEY, '1');
  } catch {
    // Ignore private browsing storage errors.
  }
}

/**
 * Guided walkthrough overlay and first-run invitation card.
 *
 * @param props - Component props.
 * @param props.mode - Current tour mode (`idle`, `invite`, or `active`).
 * @param props.tone - Member's chosen language tone.
 * @param props.steps - Ordered list of tour steps.
 * @param props.stepIndex - Current zero-based step index.
 * @param props.onStart - Starts the interactive walkthrough from the invite prompt.
 * @param props.onSkip - Dismisses the tour or invite prompt.
 * @param props.onBack - Moves to the previous step.
 * @param props.onNext - Moves to the next step or finishes on the last step.
 * @returns The invite modal, live spotlight overlay, or `null` when idle.
 */
export function AtelierTour({
  mode,
  tone,
  steps,
  stepIndex,
  onStart,
  onSkip,
  onBack,
  onNext,
}: {
  mode: TourMode;
  tone: ToneId;
  steps: readonly TourStep[];
  stepIndex: number;
  onStart: () => void;
  onSkip: () => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const labels = tourLabels(tone);
  const step = steps[stepIndex];
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  useEffect(() => {
    if (mode !== 'active' || !step) {
      setRect(null);
      return;
    }

    let cancelled = false;
    const measure = (): void => {
      if (cancelled) return;
      const el = document.querySelector(step.selector);
      if (!el) {
        setRect(null);
        return;
      }
      const box = el.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) {
        setRect(null);
        return;
      }
      const pad = 8;
      setRect({
        top: Math.max(8, box.top - pad),
        left: Math.max(8, box.left - pad),
        width: Math.min(window.innerWidth - 16, box.width + pad * 2),
        height: Math.min(window.innerHeight - 16, box.height + pad * 2),
      });
    };

    const focusTimer = window.setTimeout(() => {
      const el = document.querySelector(step.selector);
      if (el && step.id !== 'dock') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      measure();
    }, 110);

    const settleTimer = window.setTimeout(measure, 420);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      cancelled = true;
      window.clearTimeout(focusTimer);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [mode, step]);

  if (mode === 'idle') return null;

  if (mode === 'invite') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-invite-title"
        className="fixed inset-0 z-50 grid place-items-center bg-ink/50 px-5"
      >
        <div className="w-full max-w-sm rounded-3xl border border-stone bg-card p-6 shadow-xl">
          <p className="text-[0.65rem] font-medium tracking-[0.2em] text-brass uppercase">
            {labels.inviteEyebrow}
          </p>
          <h2 id="tour-invite-title" className="mt-2 font-serif text-3xl font-medium">
            {labels.inviteTitle}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">{labels.inviteBody}</p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onStart}
              className="min-h-12 w-full rounded-full bg-ink text-sm font-medium tracking-wide text-canvas"
            >
              {labels.start}
            </button>
            <button
              type="button"
              onClick={onSkip}
              className="min-h-11 w-full rounded-full border border-stone bg-canvas text-sm text-muted"
            >
              {labels.skip}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!step) return null;

  const isLast = stepIndex >= steps.length - 1;
  const targetInLowerHalf = rect !== null && rect.top + rect.height / 2 > window.innerHeight * 0.55;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-step-title"
      className="fixed inset-0 z-50"
    >
      {/* Dimmed backdrop with live brass spotlight cutout */}
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-3xl border-2 border-brass transition-all duration-300 ease-out"
          style={{
            top: `${rect.top}px`,
            left: `${rect.left}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            boxShadow: '0 0 0 9999px rgba(28, 25, 23, 0.58)',
          }}
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-ink/55" />
      )}

      {/* Floating Quiet Luxury guide card */}
      <div
        className={`fixed inset-x-4 mx-auto max-w-md rounded-3xl border border-stone bg-card p-5 shadow-2xl transition-all duration-300 ${
          targetInLowerHalf
            ? 'top-[calc(env(safe-area-inset-top)+1rem)]'
            : 'bottom-[calc(env(safe-area-inset-bottom)+1.25rem)]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-[0.65rem] font-medium tracking-[0.2em] text-brass uppercase">
            {stepIndex + 1} of {steps.length}
          </p>
          <button
            type="button"
            onClick={onSkip}
            className="min-h-8 px-2 text-xs text-muted underline underline-offset-4"
          >
            {labels.skip}
          </button>
        </div>

        <h2 id="tour-step-title" className="mt-1.5 font-serif text-2xl font-medium">
          {step.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>

        <div className="mt-4 flex gap-1.5" aria-hidden="true">
          {steps.map((s, i) => (
            <span
              key={s.id}
              className={`h-1 flex-1 rounded-full ${i <= stepIndex ? 'bg-terracotta' : 'bg-stone'}`}
            />
          ))}
        </div>

        <div className="mt-5 flex items-center gap-2.5">
          {stepIndex > 0 && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-11 rounded-full border border-stone bg-canvas px-5 text-sm font-medium text-ink"
            >
              {labels.back}
            </button>
          )}
          <button
            type="button"
            onClick={onNext}
            className="min-h-11 flex-1 rounded-full bg-ink px-5 text-sm font-medium tracking-wide text-canvas"
          >
            {isLast ? labels.finish : labels.next}
          </button>
        </div>
      </div>
    </div>
  );
}