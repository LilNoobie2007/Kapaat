/**
 * Keeps the active tab in the URL hash so the phone's back button works.
 * Depends on React and the navigation types.
 */
import { useEffect, useState } from 'react';
import { tabFromHash, type TabId } from '../types/navigation';

/**
 * Tracks the tab named by the URL hash.
 *
 * @returns The currently active tab id.
 * @remarks Navigation happens through ordinary `#tab` links, so no router library is
 * needed. Each tab change scrolls back to the top.
 */
export function useHashTab(): TabId {
  const [tab, setTab] = useState<TabId>(() => tabFromHash(window.location.hash));

  useEffect(() => {
    const sync = (): void => {
      setTab(tabFromHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  return tab;
}
