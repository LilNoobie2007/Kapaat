/**
 * One-tap Closet JSON backup: reads every table the member owns, packages it, and hands it
 * to the browser as a download. Depends on the Supabase client, paging helper and types.
 */
import type { Database } from '../types/database';
import type { Garment } from '../types/garment';
import type { Profile } from '../types/profile';
import type { Outcome } from './auth';
import { mumbaiDay } from './mumbaiDate';
import { pageAll } from './paging';
import { supabase } from './supabase';

type Tables = Database['public']['Tables'];

/** The tables included in a backup, as arrays of rows. */
export interface BackupTables {
  /** Every garment. */
  garments: Garment[];
  /** Saved and generated outfits. */
  outfits: Tables['outfits']['Row'][];
  /** Which garments belong to which outfit. */
  outfit_items: Tables['outfit_items']['Row'][];
  /** Everything ever worn. */
  wear_logs: Tables['wear_logs']['Row'][];
  /** Planned trips. */
  trips: Tables['trips']['Row'][];
}

/**
 * The backup file's shape.
 *
 * @remarks Photographs are not inside the file; each garment lists the Storage paths of
 * its images. `format` lets a future restore tool recognise old files.
 */
export interface ClosetBackup extends BackupTables {
  /** Always `Kapaat`. */
  app: 'Kapaat';
  /** Backup file format version. */
  format: 1;
  /** When the file was made (ISO 8601). */
  exportedAt: string;
  /** Who the closet belongs to. */
  member: { display_name: string | null; nickname: string | null; tone: Profile['tone'] };
}

/**
 * Assembles the backup object.
 *
 * @param profile - The member.
 * @param tables - Every owned table.
 * @param now - The moment of export.
 * @returns The object to serialise.
 * @remarks The member's id, email and admin flag are deliberately left out.
 */
export function buildBackup(profile: Profile, tables: BackupTables, now: Date): ClosetBackup {
  return {
    app: 'Kapaat',
    format: 1,
    exportedAt: now.toISOString(),
    member: { display_name: profile.display_name, nickname: profile.nickname, tone: profile.tone },
    ...tables,
  };
}

/**
 * Names the backup file after Mumbai's date.
 *
 * @param now - The moment of export.
 * @returns For example `kapaat-closet-2026-12-17.json`.
 * @remarks The date is taken in Asia/Kolkata so a late-evening backup is not dated tomorrow
 * (or yesterday) when the phone is set to another zone.
 */
export function backupFileName(now: Date): string {
  return `kapaat-closet-${mumbaiDay(now)}.json`;
}

/**
 * Reads every table the member owns.
 *
 * @returns The tables, or a friendly message on any failure.
 * @remarks Row level security already limits each query to the caller's own rows. Each
 * query has a stable order so paging past 1,000 rows is safe.
 */
export async function fetchBackupTables(): Promise<Outcome<BackupTables>> {
  if (!supabase) return { ok: false, message: 'Your atelier is not connected right now.' };
  const db = supabase;
  try {
    const [garments, outfits, outfit_items, wear_logs, trips] = await Promise.all([
      pageAll<Garment>((from, to) =>
        db.from('garments').select('*').order('created_at').order('id').range(from, to),
      ),
      pageAll<Tables['outfits']['Row']>((from, to) =>
        db.from('outfits').select('*').order('created_at').order('id').range(from, to),
      ),
      pageAll<Tables['outfit_items']['Row']>((from, to) =>
        db.from('outfit_items').select('*').order('outfit_id').order('garment_id').range(from, to),
      ),
      pageAll<Tables['wear_logs']['Row']>((from, to) =>
        db.from('wear_logs').select('*').order('created_at').order('id').range(from, to),
      ),
      pageAll<Tables['trips']['Row']>((from, to) =>
        db.from('trips').select('*').order('created_at').order('id').range(from, to),
      ),
    ]);
    return { ok: true, value: { garments, outfits, outfit_items, wear_logs, trips } };
  } catch {
    return { ok: false, message: 'We could not gather your closet just now. Please try again.' };
  }
}

/**
 * Saves JSON to the phone through the browser's download mechanism.
 *
 * @param fileName - Suggested file name.
 * @param data - Any JSON-serialisable value.
 * @remarks Uses a temporary object URL and a hidden link click, which works in Chrome and
 * in Safari (including an installed PWA). The URL is released after a short delay so the
 * download has started.
 */
export function downloadJson(fileName: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Makes and downloads a backup of the member's whole closet.
 *
 * @param profile - The signed-in member.
 * @returns The number of garments saved, or a friendly message.
 */
export async function exportClosetBackup(profile: Profile): Promise<Outcome<number>> {
  const tables = await fetchBackupTables();
  if (!tables.ok) return tables;
  const now = new Date();
  downloadJson(backupFileName(now), buildBackup(profile, tables.value, now));
  return { ok: true, value: tables.value.garments.length };
}
