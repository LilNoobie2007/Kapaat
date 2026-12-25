/**
 * Exposes the studio's readiness to React and starts the quiet model preload.
 * Depends on React and the studio client.
 */
import { useEffect, useState } from 'react';
import { getStudio, type StudioState } from '../lib/studioClient';

/**
 * Subscribes to the studio's readiness.
 *
 * @returns The current {@link StudioState}.
 */
export function useStudioStatus(): StudioState {
  const [state, setState] = useState<StudioState>(() => getStudio().state);
  useEffect(() => {
    setState(getStudio().state);
    return getStudio().subscribe(setState);
  }, []);
  return state;
}

/**
 * Starts loading the on-device models in the background once the atelier opens.
 *
 * @remarks Skipped when the phone has Data Saver on; the studio then loads on the first
 * photograph instead. Nothing is shown to the member: the models simply become ready.
 */
export function useStudioPreload(): void {
  useEffect(() => {
    const connection = (navigator as unknown as { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    getStudio().warm();
  }, []);
}
