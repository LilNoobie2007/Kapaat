/**
 * Runs the Studio import queue: accepts photographs, feeds them one at a time to the ML
 * worker, and saves confirmed pieces to the closet. Depends on React, the queue
 * reducer, the studio client, the garment store and the error wording.
 */
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { EMPTY_QUEUE, importReducer, nextToProcess, type ImportItem, type ImportState } from '../lib/importQueue';
import { saveGarment } from '../lib/garmentStore';
import type { Garment } from '../types/garment';
import { friendlyStudioError } from '../lib/studioErrors';
import { getStudio } from '../lib/studioClient';
import type { Fabric, GarmentCategory } from '../types/taxonomy';

/** Largest batch the queue accepts at once, to keep memory and patience in check. */
export const MAX_BATCH = 40;
/** Largest single photograph accepted, in bytes. */
export const MAX_PHOTO_BYTES = 30 * 1024 * 1024;

/**
 * What the Studio screen can do with the queue.
 *
 * @remarks Returned by {@link useImportQueue}; lives above the tab views so a batch
 * keeps processing while the member browses other tabs.
 */
export interface ImportQueueApi {
  /** Current queue contents. */
  items: ImportItem[];
  /** Adds photographs; non-images and oversize files are skipped. Returns how many were skipped. */
  addFiles(files: ArrayLike<File>): number;
  /** Chooses a category for an item. */
  setCategory(id: string, category: GarmentCategory): void;
  /** Chooses a fabric (or null for "not sure"). */
  setFabric(id: string, fabric: Fabric | null): void;
  /** Makes the accent colour the main colour and vice versa. */
  swapColors(id: string): void;
  /** Confirms and saves an item to the closet. */
  save(id: string): void;
  /** Sends a failed photograph back to the queue. */
  retry(id: string): void;
  /** Removes an item (skipping it). */
  remove(id: string): void;
  /** Removes every saved item from the list. */
  clearSaved(): void;
}

/**
 * Creates the import queue.
 *
 * @param userId - Signed-in member's id, used for storage paths.
 * @param onSaved - Called with each garment once it is safely stored, so the closet can show it at once.
 * @returns The queue state and its actions.
 * @remarks The effect that starts the next photograph is guarded by a `started` set so
 * React StrictMode's double-invoked effects cannot process a photograph twice. Preview
 * object URLs are revoked on removal and on unmount.
 */
export function useImportQueue(userId: string, onSaved?: (garment: Garment) => void): ImportQueueApi {
  const [state, dispatch] = useReducer(importReducer, EMPTY_QUEUE);
  const files = useRef(new Map<string, File>());
  const started = useRef(new Set<string>());
  const latest = useRef<ImportState>(state);
  latest.current = state;
  const savedCallback = useRef(onSaved);
  savedCallback.current = onSaved;

  const next = nextToProcess(state);
  const nextId = next?.id;

  useEffect(() => {
    if (!nextId || started.current.has(nextId)) return;
    const file = files.current.get(nextId);
    if (!file) return;
    started.current.add(nextId);
    dispatch({ type: 'start', id: nextId });
    getStudio()
      .process(nextId, file, (stage) => dispatch({ type: 'stage', id: nextId, stage }))
      .then((result) =>
        dispatch({ type: 'done', id: nextId, result, previewUrl: URL.createObjectURL(result.cutout) }),
      )
      .catch((error: unknown) =>
        dispatch({ type: 'fail', id: nextId, message: friendlyStudioError(error instanceof Error ? error.message : '') }),
      );
  }, [nextId]);

  useEffect(
    () => () => {
      latest.current.items.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
    },
    [],
  );

  const addFiles = useCallback((picked: ArrayLike<File>): number => {
    const room = Math.max(0, MAX_BATCH - latest.current.items.length);
    const accepted: File[] = [];
    let skipped = 0;
    for (let i = 0; i < picked.length; i++) {
      const file = picked[i];
      if (!file) continue;
      if (!file.type.startsWith('image/') || file.size > MAX_PHOTO_BYTES || accepted.length >= room) skipped++;
      else accepted.push(file);
    }
    const entries = accepted.map((file) => ({ id: crypto.randomUUID(), fileName: file.name }));
    entries.forEach((entry, index) => {
      const file = accepted[index];
      if (file) files.current.set(entry.id, file);
    });
    if (entries.length > 0) dispatch({ type: 'add', entries });
    return skipped;
  }, []);

  const release = useCallback((id: string): void => {
    const item = latest.current.items.find((candidate) => candidate.id === id);
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    files.current.delete(id);
    started.current.delete(id);
  }, []);

  const save = useCallback(
    (id: string): void => {
      const item = latest.current.items.find((candidate) => candidate.id === id);
      if (!item?.result || !item.category || !item.dominantHex || item.status !== 'review') return;
      dispatch({ type: 'saving', id });
      void saveGarment({
        userId,
        cutout: item.result.cutout,
        thumb: item.result.thumb,
        category: item.category,
        fabric: item.fabric,
        dominantHex: item.dominantHex,
        accentHex: item.accentHex,
      }).then((outcome) => {
        if (outcome.ok) {
          files.current.delete(id);
          savedCallback.current?.(outcome.value);
          dispatch({ type: 'saved', id });
        } else {
          dispatch({ type: 'saveFailed', id, message: outcome.message });
        }
      });
    },
    [userId],
  );

  return {
    items: state.items,
    addFiles,
    setCategory: (id, category) => dispatch({ type: 'setCategory', id, category }),
    setFabric: (id, fabric) => dispatch({ type: 'setFabric', id, fabric }),
    swapColors: (id) => dispatch({ type: 'swapColors', id }),
    save,
    retry: (id) => {
      started.current.delete(id);
      dispatch({ type: 'retry', id });
    },
    remove: (id) => {
      release(id);
      dispatch({ type: 'remove', id });
    },
    clearSaved: () =>
      latest.current.items
        .filter((item) => item.status === 'saved')
        .forEach((item) => {
          release(item.id);
          dispatch({ type: 'remove', id: item.id });
        }),
  };
}
