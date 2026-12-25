/**
 * Unit tests for the storage report parser, formatter and secret tap sequence. Depends on Vitest.
 */
import { describe, expect, it } from 'vitest';
import { formatSize, parseReport, registerTap, usageLevel } from './adminStorage';

describe('parseReport', () => {
  const rows = [
    { member_id: 'a', member_name: 'Asha', garment_count: 12, outfit_count: 3, wear_count: 40, trip_count: 1, bytes_used: 5_000_000 },
    { member_id: 'b', member_name: null, garment_count: '4', outfit_count: 0, wear_count: 0, trip_count: 0, bytes_used: '2500000' },
    { nope: true },
  ];
  it('totals bytes, megabytes, percent and garments', () => {
    const r = parseReport(rows);
    expect(r.members).toHaveLength(2);
    expect(r.totalBytes).toBe(7_500_000);
    expect(r.usedMB).toBeCloseTo(7.5);
    expect(r.percent).toBeCloseTo(0.75);
    expect(r.totalGarments).toBe(16);
  });
  it('accepts bigint strings and names unnamed members', () => {
    const r = parseReport(rows);
    expect(r.members[1]).toMatchObject({ name: 'Member', garments: 4, bytes: 2_500_000 });
  });
  it('survives garbage', () => {
    expect(parseReport(null).members).toEqual([]);
    expect(parseReport([{ member_id: 'x', bytes_used: -5, garment_count: 'abc' }]).members[0]).toMatchObject({ bytes: 0, garments: 0 });
    expect(parseReport([]).percent).toBe(0);
  });
  it('does not cap an overrun', () => {
    expect(parseReport([{ member_id: 'a', bytes_used: 1_200_000_000 }]).percent).toBeCloseTo(120);
  });
});

describe('formatSize and usageLevel', () => {
  it('formats sizes', () => {
    expect(formatSize(0)).toBe('0 KB');
    expect(formatSize(812_000)).toBe('812 KB');
    expect(formatSize(12_400_000)).toBe('12.4 MB');
    expect(formatSize(250_600_000)).toBe('251 MB');
  });
  it('levels at 70 and 90 percent', () => {
    expect([0, 69.9, 70, 89.9, 90, 130].map(usageLevel)).toEqual(['calm', 'calm', 'watch', 'watch', 'near', 'near']);
  });
});

describe('registerTap', () => {
  const run = (times: number[]): boolean => {
    let taps: number[] = [];
    let unlocked = false;
    for (const t of times) ({ taps, unlocked } = registerTap(taps, t));
    return unlocked;
  };
  it('unlocks on the fifth tap within three seconds', () => {
    expect(run([0, 500, 1000, 1500, 2000])).toBe(true);
  });
  it('does not unlock when taps are too slow', () => {
    expect(run([0, 1000, 2000, 3000, 4000])).toBe(false);
  });
  it('does not unlock on four taps', () => {
    expect(run([0, 100, 200, 300])).toBe(false);
  });
  it('resets after unlocking', () => {
    const first = registerTap([0, 100, 200, 300], 400);
    expect(first).toEqual({ taps: [], unlocked: true });
    expect(registerTap(first.taps, 500).unlocked).toBe(false);
  });
});
