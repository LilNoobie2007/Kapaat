/**
 * Saved trips: turning a solved capsule into the compact JSON stored in the `trips` table and
 * back, plus the table reads and writes. Depends on the Supabase client, the capsule solver
 * and the database types.
 */
import type { Database, Json } from '../types/database';
import type { Garment } from '../types/garment';
import type { Outcome } from './auth';
import { supabase } from './supabase';
import type { Capsule, ChecklistItem, TripDay } from './tripCapsule';
import type { Place } from './weather';

/** A trip as the screen uses it. */
export interface SavedTrip {
  /** Database id. */
  id: string;
  /** Destination name. */
  place: Place;
  /** First day, `YYYY-MM-DD`. */
  start: string;
  /** Last day, `YYYY-MM-DD`. */
  end: string;
  /** The weather each day was planned for. */
  days: TripDay[];
  /** The plan as saved: which pieces were packed and what is worn each day. */
  plan: StoredPlan | null;
  /** The packing checklist with its ticks. */
  checklist: ChecklistItem[];
}

/** The stored shape of a capsule: ids only, so deleted garments simply drop out. */
export interface StoredPlan {
  /** Packed garment ids. */
  pieces: string[];
  /** Per day: the date, garments worn, and the optional layer. */
  days: Array<{ date: string; ids: string[]; layerId: string | null }>;
  /** Distinct looks the packed pieces can make. */
  outfitsPossible: number;
  /** True when looks repeat. */
  repeats: boolean;
}

type TripRow = Database['public']['Tables']['trips']['Row'];
const FAILED = 'That did not go through. Please try again.';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/**
 * Converts a capsule to its stored form.
 *
 * @param capsule - The solved capsule.
 * @returns Ids only (see {@link StoredPlan}).
 */
export function storePlan(capsule: Capsule): StoredPlan {
  return {
    pieces: capsule.pieces.map((p) => p.id),
    days: capsule.days.map((d) => ({ date: d.date, ids: d.outfit.items.map((i) => i.id), layerId: d.outfit.layer?.garment.id ?? null })),
    outfitsPossible: capsule.outfitsPossible,
    repeats: capsule.repeats,
  };
}

/**
 * Reads a stored plan.
 *
 * @param json - Whatever the `capsule` column holds.
 * @returns The plan, or `null` when it is missing or malformed.
 */
export function readPlan(json: unknown): StoredPlan | null {
  if (!isRecord(json) || !Array.isArray(json.days)) return null;
  const days: StoredPlan['days'] = [];
  for (const d of json.days) {
    if (!isRecord(d) || typeof d.date !== 'string') continue;
    days.push({ date: d.date, ids: strings(d.ids), layerId: typeof d.layerId === 'string' ? d.layerId : null });
  }
  return {
    pieces: strings(json.pieces),
    days,
    outfitsPossible: typeof json.outfitsPossible === 'number' ? json.outfitsPossible : 0,
    repeats: json.repeats === true,
  };
}

/**
 * Rebuilds a capsule from a stored plan and the current closet.
 *
 * @param plan - The stored plan.
 * @param garments - The closet.
 * @returns The capsule; pieces that no longer exist are dropped, and a day left with no
 * pieces is omitted.
 * @remarks Scores and notes are not stored, so rebuilt looks carry neutral values.
 */
export function rehydrate(plan: StoredPlan, garments: readonly Garment[]): Capsule {
  const byId = new Map(garments.map((g) => [g.id, g]));
  const pick = (ids: readonly string[]): Garment[] => ids.flatMap((id) => byId.get(id) ?? []);
  const days = plan.days.flatMap((d) => {
    const items = pick(d.ids);
    if (items.length === 0) return [];
    const layer = d.layerId ? byId.get(d.layerId) : undefined;
    return [{ date: d.date, outfit: { id: items.map((i) => i.id).join('+'), items, layer: layer ? { garment: layer, reason: 'chosen' as const } : null, score: 0, harmony: 'single' as const, notes: [] } }];
  });
  return { pieces: pick(plan.pieces), days, outfitsPossible: plan.outfitsPossible, repeats: plan.repeats };
}

/**
 * Reads the checklist column.
 *
 * @param json - Whatever the column holds.
 * @returns Valid checklist lines only.
 */
export function readChecklist(json: unknown): ChecklistItem[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((x): ChecklistItem[] =>
    isRecord(x) && typeof x.id === 'string' && typeof x.label === 'string'
      ? [{ id: x.id, label: x.label, checked: x.checked === true, ...(typeof x.garmentId === 'string' ? { garmentId: x.garmentId } : {}) }]
      : [],
  );
}

function readDays(json: unknown): TripDay[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((x): TripDay[] => {
    if (!isRecord(x) || typeof x.date !== 'string' || typeof x.minC !== 'number' || !isRecord(x.conditions)) return [];
    const c = x.conditions;
    if (typeof c.tempC !== 'number' || typeof c.humidity !== 'number' || typeof c.rainChance !== 'number') return [];
    return [{ date: x.date, minC: x.minC, estimated: x.estimated === true, conditions: { tempC: c.tempC, humidity: c.humidity, rainChance: c.rainChance } }];
  });
}

/**
 * Converts a table row to a trip.
 *
 * @param row - The database row.
 * @returns The trip.
 */
export function tripFromRow(row: TripRow): SavedTrip {
  return {
    id: row.id,
    place: { name: row.city, latitude: row.latitude ?? 0, longitude: row.longitude ?? 0 },
    start: row.start_date,
    end: row.end_date,
    days: readDays(row.forecast),
    plan: readPlan(row.capsule),
    checklist: readChecklist(row.checklist),
  };
}

/**
 * Casts plain data to the database's JSON type.
 *
 * @param value - Data made only of strings, numbers, booleans, null, arrays and objects.
 * @returns The same value typed as JSON.
 * @remarks Round-trips through JSON so `undefined` fields are dropped, which is what
 * the database would do anyway.
 */
export function toJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value ?? null)) as Json;
}

/**
 * Loads the member's trips.
 *
 * @returns Trips, soonest first, or `null` when they could not be loaded.
 */
export async function fetchTrips(): Promise<SavedTrip[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('trips').select('*').order('start_date', { ascending: true });
  return error || !data ? null : data.map(tripFromRow);
}

/**
 * Saves a new trip.
 *
 * @param userId - The member.
 * @param trip - The trip without an id.
 * @returns The saved trip, or a friendly message.
 */
export async function createTrip(userId: string, trip: Omit<SavedTrip, 'id'>): Promise<Outcome<SavedTrip>> {
  if (!supabase) return { ok: false, message: FAILED };
  const { data, error } = await supabase
    .from('trips')
    .insert({
      user_id: userId,
      city: trip.place.name,
      latitude: trip.place.latitude,
      longitude: trip.place.longitude,
      start_date: trip.start,
      end_date: trip.end,
      forecast: toJson(trip.days),
      capsule: toJson(trip.plan),
      checklist: toJson(trip.checklist),
    })
    .select('*')
    .single();
  return error || !data ? { ok: false, message: FAILED } : { ok: true, value: tripFromRow(data) };
}

/**
 * Saves the checklist ticks.
 *
 * @param id - The trip.
 * @param checklist - The checklist as it now stands.
 * @returns Success or a friendly message.
 */
export async function saveChecklist(id: string, checklist: readonly ChecklistItem[]): Promise<Outcome> {
  if (!supabase) return { ok: false, message: FAILED };
  const { error } = await supabase.from('trips').update({ checklist: toJson(checklist) }).eq('id', id);
  return error ? { ok: false, message: FAILED } : { ok: true, value: undefined };
}

/**
 * Deletes a trip.
 *
 * @param id - The trip.
 * @returns Success or a friendly message.
 */
export async function deleteTrip(id: string): Promise<Outcome> {
  if (!supabase) return { ok: false, message: FAILED };
  const { error } = await supabase.from('trips').delete().eq('id', id);
  return error ? { ok: false, message: FAILED } : { ok: true, value: undefined };
}
