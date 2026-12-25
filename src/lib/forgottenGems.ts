/**
 * "Dust-Off" Forgotten Gem nudge: finds pieces untouched for 30 days or more. Pure helpers
 * plus a tiny dismissal memory. Depends on the garment type, wear rows and Mumbai dates.
 */
import type { Garment } from '../types/garment';
import { mumbaiDay } from './mumbaiDate';
import { daysBetween } from './stylistEngine';
import type { KeyValueStore } from './weather';
import { buildLastWorn, type WearRow } from './wearLog';

/** Days untouched at which a piece counts as forgotten. */
export const GEM_DAYS = 30;
/** Days a dismissed gem stays hidden. */
export const DISMISS_DAYS = 7;

/** A piece that has been forgotten. */
export interface Gem {
  /** The piece. */
  garment: Garment;
  /** Days since it was last worn, or since it was added if it never was. */
  idleDays: number;
  /** True when it has never been worn. */
  neverWorn: boolean;
}

/**
 * Finds forgotten pieces.
 *
 * @param garments - The closet.
 * @param rows - The wear history.
 * @param today - Today's Mumbai date.
 * @param minDays - Days untouched to qualify (default 30).
 * @returns Qualifying pieces, longest-idle first. Pieces in the wash are skipped. A piece
 * that was never worn counts from the day it was added, so something bought last week is
 * not "forgotten".
 */
export function findForgottenGems(garments: readonly Garment[], rows: readonly WearRow[], today: string, minDays = GEM_DAYS): Gem[] {
  const last = buildLastWorn(rows);
  const gems: Gem[] = [];
  for (const garment of garments) {
    if (garment.in_wash) continue;
    const worn = last.get(garment.id);
    const since = worn ?? (garment.created_at ? mumbaiDay(new Date(garment.created_at)) : null);
    const idle = since ? daysBetween(since, today) : null;
    if (idle !== null && idle >= minDays) gems.push({ garment, idleDays: idle, neverWorn: worn === undefined });
  }
  return gems.sort((a, b) => b.idleDays - a.idleDays || a.garment.id.localeCompare(b.garment.id));
}

const KEY = 'kapaat.dustoff.v1';

/**
 * Reads which gems are currently dismissed.
 *
 * @param store - Storage (may be null or throw).
 * @param today - Today's Mumbai date.
 * @returns Ids dismissed within the last {@link DISMISS_DAYS} days.
 */
export function readDismissed(store: KeyValueStore | null, today: string): Set<string> {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return new Set();
    return new Set(
      Object.entries(parsed as Record<string, unknown>)
        .filter(([, day]) => typeof day === 'string' && (daysBetween(day, today) ?? DISMISS_DAYS) < DISMISS_DAYS)
        .map(([id]) => id),
    );
  } catch {
    return new Set();
  }
}

/**
 * Remembers that a gem was dismissed.
 *
 * @param store - Storage (may be null or throw).
 * @param id - The garment id.
 * @param today - Today's Mumbai date.
 * @remarks Entries older than the dismissal window are dropped so the record cannot grow forever.
 */
export function dismiss(store: KeyValueStore | null, id: string, today: string): void {
  try {
    if (!store) return;
    const raw = store.getItem(KEY);
    const current: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const kept = Object.fromEntries(Object.entries(current).filter(([, day]) => typeof day === 'string' && (daysBetween(day, today) ?? 99) < DISMISS_DAYS));
    store.setItem(KEY, JSON.stringify({ ...kept, [id]: today }));
  } catch {
    /* A forgotten dismissal only means the card returns sooner. */
  }
}
