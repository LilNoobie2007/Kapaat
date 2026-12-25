/**
 * Unit tests for wear-history helpers and Mumbai dates. Depends on Vitest.
 */
import { describe, expect, it } from 'vitest';
import { mumbaiDay, mumbaiHour } from './mumbaiDate';
import { buildLastWorn, wornOn, type WearRow } from './wearLog';

const rows: WearRow[] = [
  { garment_id: 'a', worn_on: '2026-07-10', outfit_id: 'o1', social_group: null },
  { garment_id: 'a', worn_on: '2026-07-01', outfit_id: null, social_group: null },
  { garment_id: 'b', worn_on: '2026-07-05', outfit_id: null, social_group: null },
  { garment_id: 'c', worn_on: '2026-07-10', outfit_id: 'o1', social_group: null },
];

describe('buildLastWorn', () => {
  it('keeps the latest date per garment', () => {
    expect([...buildLastWorn(rows)].sort()).toEqual([['a', '2026-07-10'], ['b', '2026-07-05'], ['c', '2026-07-10']]);
  });
  it('can ignore today so the day\'s plan stays steady after logging', () => {
    expect([...buildLastWorn(rows, '2026-07-10')].sort()).toEqual([['a', '2026-07-01'], ['b', '2026-07-05']]);
  });
  it('is empty for no history', () => expect(buildLastWorn([]).size).toBe(0));
});

describe('wornOn', () => {
  it('lists the garments worn on a day', () => expect([...wornOn(rows, '2026-07-10')].sort()).toEqual(['a', 'c']));
});

describe('Mumbai date and hour', () => {
  it('uses India time, not the machine zone', () => {
    expect(mumbaiDay(new Date('2026-07-10T20:00:00Z'))).toBe('2026-07-11');
    expect(mumbaiDay(new Date('2026-07-10T18:29:00Z'))).toBe('2026-07-10');
    expect(mumbaiHour(new Date('2026-07-10T20:00:00Z'))).toBe(1);
    expect(mumbaiHour(new Date('2026-07-10T18:30:00Z'))).toBe(0);
    expect(mumbaiHour(new Date('2026-07-10T03:30:00Z'))).toBe(9);
  });
});
