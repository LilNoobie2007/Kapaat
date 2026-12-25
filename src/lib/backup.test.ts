/**
 * Unit tests for backup packaging, paging and the download limiter. Depends on Vitest and
 * the backup and paging modules.
 */
import { describe, expect, it } from 'vitest';
import type { Profile } from '../types/profile';
import { backupFileName, buildBackup } from './backup';
import { createLimiter, pageAll } from './paging';

const profile: Profile = {
  id: 'secret-id', display_name: 'Asha Mehta', nickname: 'Asha', tone: 'mumbai_hinglish', is_admin: true,
  onboarded_at: '2026-12-01T00:00:00Z', created_at: '', updated_at: '',
};

describe('backup', () => {
  it('packages the tables and leaves private fields out', () => {
    const backup = buildBackup(profile, { garments: [], outfits: [], outfit_items: [], wear_logs: [], trips: [] }, new Date('2026-12-17T10:00:00Z'));
    expect(backup).toMatchObject({ app: 'Kapaat', format: 1, exportedAt: '2026-12-17T10:00:00.000Z' });
    expect(backup.member).toEqual({ display_name: 'Asha Mehta', nickname: 'Asha', tone: 'mumbai_hinglish' });
    expect(JSON.stringify(backup)).not.toMatch(/secret-id|is_admin/);
  });

  it('dates the file in Mumbai time', () => {
    expect(backupFileName(new Date('2026-12-17T10:00:00Z'))).toBe('kapaat-closet-2026-12-17.json');
    // 20:00 UTC on the 17th is already 01:30 on the 18th in India.
    expect(backupFileName(new Date('2026-12-17T20:00:00Z'))).toBe('kapaat-closet-2026-12-18.json');
  });
});

describe('pageAll', () => {
  const rows = Array.from({ length: 2500 }, (_, i) => i);
  const source = async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null });

  it('reads every page, including a final partial one', async () => {
    expect(await pageAll(source)).toEqual(rows);
  });

  it('handles an exact multiple of the page size and an empty table', async () => {
    expect(await pageAll(async (from, to) => ({ data: rows.slice(0, 2000).slice(from, to + 1), error: null }))).toHaveLength(2000);
    expect(await pageAll(async () => ({ data: [], error: null }))).toEqual([]);
  });

  it('throws on a failed page', async () => {
    let message = '';
    try {
      await pageAll(async () => ({ data: null, error: { message: 'boom' } }));
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toBe('boom');
  });
});

describe('createLimiter', () => {
  it('never runs more than the limit at once and finishes everything', async () => {
    const limit = createLimiter(3);
    let running = 0;
    let peak = 0;
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        limit(async () => {
          running++;
          peak = Math.max(peak, running);
          await new Promise((resolve) => setTimeout(resolve, 5));
          running--;
          return i;
        }),
      ),
    );
    expect(peak).toBe(3);
    expect(results).toEqual(Array.from({ length: 12 }, (_, i) => i));
  });

  it('keeps going after a task fails', async () => {
    const limit = createLimiter(1);
    let failed = false;
    await limit(async () => { throw new Error('x'); }).catch(() => { failed = true; });
    expect(failed).toBe(true);
    expect(await limit(async () => 'ok')).toBe('ok');
  });
});
