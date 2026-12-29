/**
 * Mobile touch gesture hooks for Android and iOS: horizontal tab swiping, card
 * swipe-to-shuffle, and swipe-down bottom-sheet dismissal. Guards against conflicts
 * with vertical scrolling and horizontally scrollable chip shelves.
 */
import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { haptic } from '../lib/haptics';
import { TABS, type TabId } from '../types/navigation';

/** Returns true when the touch started inside a control that owns its own swipe or input. */
function shouldIgnoreTabSwipe(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('[data-no-tab-swipe], dialog[open], input, textarea, select')) return true;
  let el: Element | null = target;
  while (el && el !== document.body) {
    if (el.scrollWidth > el.clientWidth + 4) {
      const overflowX = window.getComputedStyle(el).overflowX;
      if (overflowX === 'auto' || overflowX === 'scroll') return true;
    }
    el = el.parentElement;
  }
  return false;
}

/**
 * Enables left/right swiping between the five main tabs on touch devices.
 *
 * @param active - Current tab id.
 * @param disabled - Disables tab swiping (e.g. while the guided tour or gate is open).
 */
export function useTabSwipe(active: TabId, disabled: boolean): void {
  const start = useRef<{ x: number; y: number; time: number } | null>(null);

  useEffect(() => {
    if (disabled) return;

    const onStart = (event: globalThis.TouchEvent): void => {
      if (event.touches.length !== 1) return;
      if (shouldIgnoreTabSwipe(event.target)) {
        start.current = null;
        return;
      }
      const touch = event.touches[0];
      if (!touch) return;
      start.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    };

    const onEnd = (event: globalThis.TouchEvent): void => {
      const origin = start.current;
      start.current = null;
      if (!origin) return;
      const touch = event.changedTouches[0];
      if (!touch) return;

      const dx = touch.clientX - origin.x;
      const dy = touch.clientY - origin.y;
      const elapsed = Date.now() - origin.time;
      if (elapsed > 650 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;

      const index = TABS.findIndex((t) => t.id === active);
      if (index < 0) return;
      const nextIndex = dx < 0 ? index + 1 : index - 1;
      const next = TABS[nextIndex];
      if (!next) return;
      haptic(8);
      window.location.hash = `#${next.id}`;
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchend', onEnd);
    };
  }, [active, disabled]);
}

/** State and handlers for horizontal card drag/swipe (used on LookCard shuffle). */
export interface HorizontalSwipeApi {
  /** Live horizontal drag offset in pixels for visual feedback. */
  offsetX: number;
  /** Touch handlers to spread onto the swipeable element. */
  handlers: {
    onTouchStart: (event: TouchEvent) => void;
    onTouchMove: (event: TouchEvent) => void;
    onTouchEnd: (event: TouchEvent) => void;
    onTouchCancel: () => void;
  };
}

/**
 * Detects a horizontal swipe on a single card and triggers a callback with drag feedback.
 *
 * @param onSwipe - Callback fired when the user swipes left or right past threshold.
 * @param enabled - When false, touch events are ignored.
 * @returns Live `offsetX` and React touch handlers.
 */
export function useHorizontalSwipe(onSwipe: (() => void) | undefined, enabled: boolean): HorizontalSwipeApi {
  const [offsetX, setOffsetX] = useState(0);
  const origin = useRef<{ x: number; y: number } | null>(null);

  const reset = (): void => {
    origin.current = null;
    setOffsetX(0);
  };

  return {
    offsetX,
    handlers: {
      onTouchStart: (event) => {
        if (!enabled || !onSwipe || event.touches.length !== 1) return;
        const t = event.touches[0];
        if (t) origin.current = { x: t.clientX, y: t.clientY };
      },
      onTouchMove: (event) => {
        const start = origin.current;
        if (!start || !enabled) return;
        const t = event.touches[0];
        if (!t) return;
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        if (Math.abs(dy) > Math.abs(dx) * 1.2 && Math.abs(offsetX) < 8) {
          origin.current = null;
          setOffsetX(0);
          return;
        }
        setOffsetX(Math.max(-72, Math.min(72, dx * 0.55)));
      },
      onTouchEnd: (event) => {
        const start = origin.current;
        const t = event.changedTouches[0];
        reset();
        if (!start || !t || !enabled || !onSwipe) return;
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          onSwipe();
        }
      },
      onTouchCancel: reset,
    },
  };
}

/** State and handlers for swipe-down dismissal on a modal `<dialog>` sheet. */
export interface SheetSwipeApi {
  /** Live downward drag distance in pixels. */
  dragY: number;
  /** Touch handlers to attach to the `<dialog>` element. */
  handlers: {
    onTouchStart: (event: TouchEvent<HTMLDialogElement>) => void;
    onTouchMove: (event: TouchEvent<HTMLDialogElement>) => void;
    onTouchEnd: () => void;
    onTouchCancel: () => void;
  };
}

/**
 * Enables smooth swipe-down dismissal on a bottom sheet when scrolled to the top.
 *
 * @param onDismiss - Callback that closes the sheet.
 * @returns Live `dragY` pixel offset and touch handlers.
 */
export function useSheetSwipe(onDismiss: () => void): SheetSwipeApi {
  const [dragY, setDragY] = useState(0);
  const startY = useRef<number | null>(null);
  const latestY = useRef(0);

  const reset = (): void => {
    startY.current = null;
    latestY.current = 0;
    setDragY(0);
  };

  return {
    dragY,
    handlers: {
      onTouchStart: (event) => {
        if (event.touches.length !== 1) return;
        if (event.currentTarget.scrollTop > 2) return;
        const t = event.touches[0];
        if (t) {
          startY.current = t.clientY;
          latestY.current = 0;
        }
      },
      onTouchMove: (event) => {
        if (startY.current === null) return;
        if (event.currentTarget.scrollTop > 2) {
          reset();
          return;
        }
        const t = event.touches[0];
        if (!t) return;
        const dy = t.clientY - startY.current;
        if (dy > 0) {
          latestY.current = dy;
          setDragY(Math.min(220, dy));
        }
      },
      onTouchEnd: () => {
        const pulled = latestY.current;
        reset();
        if (pulled >= 85) {
          haptic(8);
          onDismiss();
        }
      },
      onTouchCancel: reset,
    },
  };
}