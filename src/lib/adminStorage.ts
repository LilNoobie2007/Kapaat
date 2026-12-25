/**
 * Admin Storage Health: reads the per-member usage report and formats it, plus the secret
 * tap-sequence detector that reveals the meter. Depends on the Supabase client.
 */
import { supabase } from './supabase';

/** Supabase free-tier file storage allowance, in megabytes. */
export const STORAGE_LIMIT_MB = 1000;

/** One member's usage. */
export interface MemberUsage {
  /** Member id. */
  id: string;
  /** Nickname or name; "Member" when neither is set. */
  name: string;
  /** Garments owned. */
  garments: number;
  /** Outfits recorded. */
  outfits: number;
  /** Wear-log rows. */
  wears: number;
  /** Trips saved. */
  trips: number;
  /** Bytes of images stored. */
  bytes: number;
}

/** The whole report. */
export interface StorageReport {
  /** Members, oldest first. */
  members: MemberUsage[];
  /** Total bytes stored. */
  totalBytes: number;
  /** Total in megabytes (1 MB = 1,000,000 bytes, as Supabase counts). */
  usedMB: number;
  /** Share of the allowance used, 0 to 100 (not capped, so an overrun is visible). */
  percent: number;
  /** Total garments across members. */
  totalGarments: number;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0;
};

/**
 * Reads the report function's rows.
 *
 * @param rows - The decoded response.
 * @returns The report; malformed rows are skipped and large counts arriving as strings
 * (Postgres bigint) are accepted.
 */
export function parseReport(rows: unknown): StorageReport {
  const members: MemberUsage[] = [];
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (!isRecord(row) || typeof row.member_id !== 'string') continue;
      members.push({
        id: row.member_id,
        name: typeof row.member_name === 'string' && row.member_name ? row.member_name : 'Member',
        garments: num(row.garment_count),
        outfits: num(row.outfit_count),
        wears: num(row.wear_count),
        trips: num(row.trip_count),
        bytes: num(row.bytes_used),
      });
    }
  }
  const totalBytes = members.reduce((sum, m) => sum + m.bytes, 0);
  const usedMB = totalBytes / 1_000_000;
  return { members, totalBytes, usedMB, percent: (usedMB / STORAGE_LIMIT_MB) * 100, totalGarments: members.reduce((sum, m) => sum + m.garments, 0) };
}

/**
 * Formats a byte count for the meter.
 *
 * @param bytes - Bytes.
 * @returns `0 KB`, `812 KB` or `12.4 MB`; megabytes carry one decimal below 100 MB.
 */
export function formatSize(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  const mb = bytes / 1_000_000;
  return `${mb < 100 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/**
 * How worried the meter should look.
 *
 * @param percent - Share of the allowance used.
 * @returns `calm` below 70%, `watch` from 70%, `near` from 90%.
 */
export function usageLevel(percent: number): 'calm' | 'watch' | 'near' {
  return percent >= 90 ? 'near' : percent >= 70 ? 'watch' : 'calm';
}

/**
 * Loads the report.
 *
 * @returns The report, or `null` when the caller is not an admin, is offline or the
 * function is not installed. The app treats every failure as "nothing to show".
 */
export async function fetchStorageReport(): Promise<StorageReport | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('admin_storage_report');
  return error || !data ? null : parseReport(data);
}

/**
 * Records a tap toward the secret sequence.
 *
 * @param taps - Timestamps (ms) of recent taps.
 * @param now - Time of this tap.
 * @param needed - Taps required (default 5).
 * @param windowMs - Window in which they must all fall (default 3000 ms).
 * @returns The taps still inside the window and whether the sequence is complete. After a
 * completed sequence the list is empty so the next five taps start fresh.
 */
export function registerTap(taps: readonly number[], now: number, needed = 5, windowMs = 3000): { taps: number[]; unlocked: boolean } {
  const recent = [...taps.filter((t) => now - t <= windowMs), now];
  return recent.length >= needed ? { taps: [], unlocked: true } : { taps: recent, unlocked: false };
}
