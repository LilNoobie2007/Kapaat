/**
 * Unit tests for hash-to-tab resolution.
 * Depends on Vitest and the navigation module.
 */
import { describe, expect, it } from 'vitest';
import { TABS, tabFromHash } from './navigation';

describe('tabFromHash', () => {
  it('resolves every dock destination', () => {
    for (const tab of TABS) expect(tabFromHash(`#${tab.id}`)).toBe(tab.id);
  });

  it('falls back to Today for empty or unknown hashes', () => {
    expect(tabFromHash('')).toBe('today');
    expect(tabFromHash('#wardrobe')).toBe('today');
  });
});
