/**
 * The member's closet as live state: loads once, then applies edits optimistically.
 * Depends on React, the closet data layer and the garment types.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteGarment, fetchGarments, setWash, updateGarment } from '../lib/closet';
import type { Outcome } from '../lib/auth';
import type { Garment, GarmentPatch } from '../types/garment';

/** Where the closet is in loading. */
export type ClosetStatus = 'loading' | 'ready' | 'error';

/**
 * What the Closet screen and the import queue can do with the closet.
 *
 * @remarks Returned by {@link useCloset}; lives above the tab views so the closet is
 * loaded once per session, not on every tab change.
 */
export interface ClosetApi {
  /** Loading state. */
  status: ClosetStatus;
  /** Every garment, newest first. */
  garments: Garment[];
  /** Loads the closet again (used by the retry button). */
  reload(): void;
  /** Adds a freshly saved garment at the top without another round trip. */
  add(garment: Garment): void;
  /** Saves edits; resolves with the stored row or a friendly message. */
  update(id: string, patch: GarmentPatch): Promise<Outcome<Garment>>;
  /** Flips one garment in or out of the wash, instantly, undoing itself if the save fails. */
  toggleWash(id: string): void;
  /** Marks the given garments clean in one request; resolves false (and rolls back) on failure. */
  markClean(ids: readonly string[]): Promise<boolean>;
  /** Puts the given garments back in the wash (used by Undo). */
  markDirty(ids: readonly string[]): Promise<boolean>;
  /** Deletes a garment everywhere. */
  remove(garment: Garment): Promise<Outcome>;
}

/**
 * Creates the closet state.
 *
 * @returns The closet and its actions.
 * @remarks Optimistic changes keep the previous values and restore exactly those on
 * failure, so a flaky connection can never leave the screen disagreeing with the
 * database. A request counter ignores a slow earlier load that finishes after a newer one.
 */
export function useCloset(): ClosetApi {
  const [status, setStatus] = useState<ClosetStatus>('loading');
  const [garments, setGarments] = useState<Garment[]>([]);
  const request = useRef(0);
  const current = useRef<Garment[]>([]);
  current.current = garments;

  const load = useCallback(() => {
    const mine = ++request.current;
    setStatus('loading');
    void fetchGarments().then((rows) => {
      if (mine !== request.current) return;
      if (rows) {
        setGarments(rows);
        setStatus('ready');
      } else {
        setStatus('error');
      }
    });
  }, []);

  useEffect(() => {
    load();
    return () => {
      request.current++;
    };
  }, [load]);

  const patchLocal = useCallback((ids: readonly string[], patch: GarmentPatch): Map<string, Garment> => {
    const before = new Map<string, Garment>();
    setGarments((list) =>
      list.map((garment) => {
        if (!ids.includes(garment.id)) return garment;
        before.set(garment.id, garment);
        return { ...garment, ...patch };
      }),
    );
    return before;
  }, []);

  const restore = useCallback((before: Map<string, Garment>): void => {
    setGarments((list) => list.map((garment) => before.get(garment.id) ?? garment));
  }, []);

  const changeWash = useCallback(
    async (ids: readonly string[], inWash: boolean): Promise<boolean> => {
      const targets = ids.filter((id) => current.current.some((g) => g.id === id && g.in_wash !== inWash));
      if (targets.length === 0) return true;
      const before = new Map(current.current.filter((g) => targets.includes(g.id)).map((g) => [g.id, g]));
      patchLocal(targets, { in_wash: inWash });
      const outcome = await setWash(targets, inWash);
      if (!outcome.ok) restore(before);
      return outcome.ok;
    },
    [patchLocal, restore],
  );

  return {
    status,
    garments,
    reload: load,
    add: (garment) => setGarments((list) => (list.some((g) => g.id === garment.id) ? list : [garment, ...list])),
    update: async (id, patch) => {
      const outcome = await updateGarment(id, patch);
      if (outcome.ok) setGarments((list) => list.map((g) => (g.id === id ? outcome.value : g)));
      return outcome;
    },
    toggleWash: (id) => {
      const garment = current.current.find((g) => g.id === id);
      if (garment) void changeWash([id], !garment.in_wash);
    },
    markClean: (ids) => changeWash(ids, false),
    markDirty: (ids) => changeWash(ids, true),
    remove: async (garment) => {
      const outcome = await deleteGarment(garment);
      if (outcome.ok) setGarments((list) => list.filter((g) => g.id !== garment.id));
      return outcome;
    },
  };
}
