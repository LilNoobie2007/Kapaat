/**
 * Form logic for the garment detail sheet: occasion tags, rupee prices and building a
 * minimal update from the member's edits. Pure; depends on the garment and taxonomy types.
 */
import type { Garment, GarmentPatch } from '../types/garment';
import type { Fabric, FabricWeight, GarmentCategory } from '../types/taxonomy';

/** Occasions offered as one-tap chips. */
export const OCCASION_PRESETS = ['casual', 'office', 'college', 'festive', 'wedding', 'party', 'date', 'travel', 'home'] as const;

/** Most tags one garment may carry. */
export const MAX_TAGS = 8;

/** Longest single tag, in characters. */
export const MAX_TAG_LENGTH = 20;

/** Largest price the database column holds (numeric(10,2)). */
const MAX_PRICE = 99_999_999.99;

/**
 * Cleans a typed tag.
 *
 * @param raw - Whatever the member typed.
 * @returns Lower-case letters, digits, spaces and hyphens only, single-spaced, trimmed and
 * cut to {@link MAX_TAG_LENGTH}. Empty when nothing usable remains.
 * @remarks Letters and combining marks are matched with Unicode classes so Devanagari vowel signs survive.
 */
export function normalizeTag(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TAG_LENGTH)
    .trim();
}

/**
 * Switches a tag on or off.
 *
 * @param tags - Current tags.
 * @param tag - The tag to toggle (already normalised).
 * @returns A new list: without the tag if it was present, else with it appended unless
 * the list is full.
 */
export function toggleTag(tags: readonly string[], tag: string): string[] {
  if (tags.includes(tag)) return tags.filter((existing) => existing !== tag);
  return tags.length >= MAX_TAGS ? [...tags] : [...tags, tag];
}

/**
 * Adds a custom tag typed by the member.
 *
 * @param tags - Current tags.
 * @param raw - The typed text.
 * @returns A new list; unchanged when the text is empty, a duplicate, or the list is full.
 */
export function addCustomTag(tags: readonly string[], raw: string): string[] {
  const tag = normalizeTag(raw);
  if (!tag || tags.includes(tag) || tags.length >= MAX_TAGS) return [...tags];
  return [...tags, tag];
}

/** Result of reading a price field. */
export type PriceResult = { ok: true; value: number | null } | { ok: false };

/**
 * Reads the optional rupee price field.
 *
 * @param raw - Typed text such as `1,499`, `₹ 1499.50` or empty.
 * @returns `value: null` for an empty field, a number rounded to paise otherwise, or
 * `ok: false` for anything that is not a non-negative amount the database can hold.
 */
export function parsePrice(raw: string): PriceResult {
  const cleaned = raw.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '');
  if (cleaned === '') return { ok: true, value: null };
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return { ok: false };
  const value = Math.round(Number(cleaned) * 100) / 100;
  return value <= MAX_PRICE ? { ok: true, value } : { ok: false };
}

/**
 * Formats an amount in Indian rupees with lakh grouping.
 *
 * @param value - Amount in rupees, or null.
 * @returns For example `₹1,499` or `₹12,50,000`; an empty string for null.
 */
export function formatRupees(value: number | null): string {
  if (value === null) return '';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

/** The editable state of the detail sheet. */
export interface GarmentDraft {
  /** Chosen category. */
  category: GarmentCategory;
  /** Chosen fabric, or null. */
  fabric: Fabric | null;
  /** Chosen weight, or null. */
  fabric_weight: FabricWeight | null;
  /** Occasion tags. */
  occasion_tags: string[];
  /** Price field text. */
  price: string;
}

/**
 * Starting draft for a garment.
 *
 * @param garment - The garment being edited.
 * @returns A draft equal to the stored values.
 */
export function draftFrom(garment: Garment): GarmentDraft {
  return {
    category: garment.category,
    fabric: garment.fabric,
    fabric_weight: garment.fabric_weight,
    occasion_tags: [...garment.occasion_tags],
    price: garment.purchase_price_inr === null ? '' : String(garment.purchase_price_inr),
  };
}

/**
 * Builds the smallest update that turns a garment into the draft.
 *
 * @param garment - The stored garment.
 * @param draft - The member's edits.
 * @returns The changed fields (an empty patch when nothing changed), or a friendly
 * message when the price is invalid.
 * @remarks Tags are compared as sets, so reordering alone is not a change.
 */
export function buildPatch(
  garment: Garment,
  draft: GarmentDraft,
): { ok: true; patch: GarmentPatch } | { ok: false; message: string } {
  const price = parsePrice(draft.price);
  if (!price.ok) return { ok: false, message: 'Please enter the price in rupees, like 1,499.' };

  const patch: GarmentPatch = {};
  if (draft.category !== garment.category) patch.category = draft.category;
  if (draft.fabric !== garment.fabric) patch.fabric = draft.fabric;
  if (draft.fabric_weight !== garment.fabric_weight) patch.fabric_weight = draft.fabric_weight;
  const before = [...garment.occasion_tags].sort().join('|');
  const after = [...draft.occasion_tags].sort().join('|');
  if (before !== after) patch.occasion_tags = draft.occasion_tags;
  if (price.value !== garment.purchase_price_inr) patch.purchase_price_inr = price.value;
  return { ok: true, patch };
}
