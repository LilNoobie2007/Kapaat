/**
 * Navigation domain: the five destinations of the mobile shell.
 * No runtime dependencies.
 */

/**
 * Ordered list of dock destinations; the first entry is the landing tab.
 *
 * @remarks The order is the left-to-right order of the bottom dock.
 */
export const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'closet', label: 'Closet' },
  { id: 'studio', label: 'Studio' },
  { id: 'trips', label: 'Trips' },
  { id: 'profile', label: 'Profile' },
] as const;

/**
 * Identifier of one dock destination, also used as the URL hash.
 *
 * @remarks Derived from {@link TABS} so the two cannot drift apart.
 */
export type TabId = (typeof TABS)[number]['id'];

/**
 * Turns a URL hash into a known tab so stale or mistyped links still open something.
 *
 * @param hash - Raw `window.location.hash`, with or without the leading `#`.
 * @returns The matching tab id, or `today` when nothing matches.
 * @remarks Matching is exact and case-sensitive.
 */
export function tabFromHash(hash: string): TabId {
  const wanted = hash.replace(/^#/, '');
  return TABS.find((tab) => tab.id === wanted)?.id ?? 'today';
}
