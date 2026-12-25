/**
 * Appearance preference: daylight (default) or the optional Velvet Atelier.
 * Depends on React, localStorage and the CSS tokens in index.css.
 */
import { useEffect, useState } from 'react';

/**
 * Available appearances.
 *
 * @remarks `daylight` is the light-first default required by the design system.
 */
export type Theme = 'daylight' | 'velvet';

const STORAGE_KEY = 'kapaat.theme';

/**
 * Reads the saved appearance.
 *
 * @returns The stored theme, or `daylight` when unset or unreadable.
 * @remarks Storage access can throw in private browsing, hence the guard.
 */
function readTheme(): Theme {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'velvet' ? 'velvet' : 'daylight';
  } catch {
    return 'daylight';
  }
}

/**
 * Applies and remembers the chosen appearance.
 *
 * @returns A tuple of the current theme and a setter.
 * @remarks Also updates the `theme-color` meta tag so the phone's status bar matches.
 * Call once, from the root component.
 */
export function useTheme(): [Theme, (next: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    document.documentElement.dataset['theme'] = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'velvet' ? '#141210' : '#F6F3EE');
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // The choice still applies for this visit.
    }
  }, [theme]);

  return [theme, setTheme];
}
