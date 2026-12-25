/**
 * Unit tests for form helpers and for agreement between the TypeScript taxonomy and
 * the SQL migration. Depends on Vitest, Node's fs and the helper modules.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, FABRICS } from '../types/taxonomy';
import { TONES } from '../types/profile';
import {
  cleanOtp,
  friendlyAuthMessage,
  isValidEmail,
  isValidOtp,
  looksLikeInviteCode,
  normalizeInviteCode,
} from './inviteCode';

const sql = readFileSync(
  fileURLToPath(new URL('../../supabase/migrations/001_init.sql', import.meta.url)),
  'utf8',
);

describe('invite code helpers', () => {
  it('normalises pasted codes however they are written', () => {
    expect(normalizeInviteCode(' kpt-1a2b3-c4d5e ')).toBe('KPT1A2B3C4D5E');
    expect(normalizeInviteCode('KPT 1A2B3 C4D5E')).toBe('KPT1A2B3C4D5E');
  });

  it('rejects codes that are obviously too short', () => {
    expect(looksLikeInviteCode('KPT-1A2B3-C4D5E')).toBe(true);
    expect(looksLikeInviteCode('abc')).toBe(false);
    expect(looksLikeInviteCode('')).toBe(false);
  });

  it('validates emails and one-time codes leniently', () => {
    expect(isValidEmail(' asha@example.com ')).toBe(true);
    expect(isValidEmail('asha@')).toBe(false);
    expect(cleanOtp('123 456')).toBe('123456');
    expect(isValidOtp('123 456')).toBe(true);
    expect(isValidOtp('12345')).toBe(false);
  });
});

describe('friendlyAuthMessage', () => {
  it('hides the database wording behind a gentle sentence', () => {
    const msg = friendlyAuthMessage('Database error saving new user');
    expect(msg).toMatch(/invitation/i);
    expect(msg).not.toMatch(/database/i);
  });

  it('falls back to a generic retry message', () => {
    expect(friendlyAuthMessage('boom')).toMatch(/try again/i);
  });
});

describe('taxonomy matches the SQL migration', () => {
  it('lists every category in the garments CHECK constraint', () => {
    for (const category of CATEGORIES) expect(sql).toContain(`'${category.id}'`);
    expect(CATEGORIES).toHaveLength(21);
  });

  it('lists every fabric and tone', () => {
    for (const fabric of FABRICS) expect(sql).toContain(`'${fabric}'`);
    for (const tone of TONES) expect(sql).toContain(`'${tone.id}'`);
  });
});
