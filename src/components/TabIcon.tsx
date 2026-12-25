/**
 * Hand-drawn line icons for the five destinations.
 * Depends on the navigation types.
 */
import type { TabId } from '../types/navigation';

const PATHS: Record<TabId, string> = {
  today: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 6v3M5 10l2 2M19 10l-2 2',
  closet: 'M10 7a2 2 0 1 1 2 2v2l8.5 5.5a.8.8 0 0 1-.4 1.5H3.9a.8.8 0 0 1-.4-1.5L12 11',
  studio: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  trips: 'M4 8h16v12H4zM9 8V4h6v4M8 8v12M16 8v12',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21c1-4 4-6 8-6s7 2 8 6',
};

/**
 * Decorative icon for a destination.
 *
 * @param props - Component props.
 * @param props.tab - Which destination to draw.
 * @param props.className - Sizing and colour utilities.
 * @returns An SVG hidden from screen readers; adjacent text carries the meaning.
 * @remarks Strokes use `currentColor` so both themes work without variants.
 */
export function TabIcon({ tab, className }: { tab: TabId; className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[tab]} />
    </svg>
  );
}
