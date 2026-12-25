/**
 * The member's wear history as live state, with "Wear This" and Undo. Depends on React,
 * the wear-log data layer, Mumbai dates and the stylist types.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Outcome } from '../lib/auth';
import type { SocialGroup } from '../types/taxonomy';
import { mumbaiDay } from '../lib/mumbaiDate';
import { buildLastWorn, fetchWearRows, logWear, undoWear, wornOn, type WearRow } from '../lib/wearLog';
import type { Conditions } from '../lib/weather';

/** What the Today tab can do with the wear history. */
export interface WearLogApi {
  /** All wear rows (newest first once loaded). */
  rows: WearRow[];
  /** Latest wear date per garment, ignoring today, so the day's plan stays steady. */
  lastWornBeforeToday: Map<string, string>;
  /** Garment ids already worn today. */
  wornToday: Set<string>;
  /** Logs these garments as worn today. */
  wear(garmentIds: readonly string[], conditions: Conditions | null, group?: SocialGroup | null): Promise<Outcome<string>>;
  /** Undoes the logged look with this outfit id. */
  undo(outfitId: string): Promise<Outcome>;
}

/**
 * Creates the wear-log state.
 *
 * @param userId - The signed-in member.
 * @returns The history and its actions.
 * @remarks History loads once. Logging adds rows locally at once and Undo removes them,
 * so the screen never waits on the network to reflect a tap. A failed load leaves history
 * empty (everything counts as unworn) rather than blocking the Today tab.
 */
export function useWearLog(userId: string): WearLogApi {
  const [rows, setRows] = useState<WearRow[]>([]);
  const [today, setToday] = useState(() => mumbaiDay());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    void fetchWearRows().then((loaded) => {
      if (alive.current && loaded) setRows((local) => [...local.filter((r) => !loaded.some((l) => l.outfit_id && l.outfit_id === r.outfit_id && l.garment_id === r.garment_id)), ...loaded]);
    });
    const tick = window.setInterval(() => setToday(mumbaiDay()), 60_000);
    return () => {
      alive.current = false;
      window.clearInterval(tick);
    };
  }, []);

  const lastWornBeforeToday = useMemo(() => buildLastWorn(rows, today), [rows, today]);
  const wornToday = useMemo(() => wornOn(rows, today), [rows, today]);

  const wear = useCallback(
    async (garmentIds: readonly string[], conditions: Conditions | null, group: SocialGroup | null = null): Promise<Outcome<string>> => {
      const outcome = await logWear(userId, garmentIds, mumbaiDay(), conditions, group);
      if (!outcome.ok) return outcome;
      setRows((list) => [...outcome.value.rows, ...list]);
      return { ok: true, value: outcome.value.outfitId };
    },
    [userId],
  );

  const undo = useCallback(async (outfitId: string): Promise<Outcome> => {
    const outcome = await undoWear(outfitId);
    if (outcome.ok) setRows((list) => list.filter((row) => row.outfit_id !== outfitId));
    return outcome;
  }, []);

  return { rows, lastWornBeforeToday, wornToday, wear, undo };
}
