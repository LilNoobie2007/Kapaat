/**
 * Pan-India trip cities and keyless city search (Open-Meteo geocoding).
 * Depends on the weather module's `Place` type.
 */
import type { Place } from './weather';

/** The six preset trip cities. */
export const INDIA_CITIES: readonly Place[] = [
  { name: 'Jaipur', latitude: 26.9124, longitude: 75.7873 },
  { name: 'Goa', latitude: 15.4909, longitude: 73.8278 },
  { name: 'Udaipur', latitude: 24.5854, longitude: 73.7125 },
  { name: 'Manali', latitude: 32.2396, longitude: 77.1887 },
  { name: 'Delhi', latitude: 28.6139, longitude: 77.209 },
  { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946 },
];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Builds the geocoding request address.
 *
 * @param query - City name typed by the member.
 * @returns The Open-Meteo geocoding URL, asking for five matches in English.
 */
export function geocodeUrl(query: string): string {
  const params = new URLSearchParams({ name: query.trim(), count: '5', language: 'en', format: 'json' });
  return `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
}

/**
 * Reads a geocoding response.
 *
 * @param json - The decoded response.
 * @returns Up to five places; entries without a name or coordinates are dropped. The display
 * name adds the state when known ("Pune, Maharashtra").
 */
export function parseGeocode(json: unknown): Place[] {
  if (!isRecord(json) || !Array.isArray(json.results)) return [];
  const places: Place[] = [];
  for (const item of json.results) {
    if (!isRecord(item) || typeof item.name !== 'string' || typeof item.latitude !== 'number' || typeof item.longitude !== 'number') continue;
    const region = typeof item.admin1 === 'string' && item.admin1 !== item.name ? `, ${item.admin1}` : '';
    places.push({ name: `${item.name}${region}`, latitude: item.latitude, longitude: item.longitude });
  }
  return places.slice(0, 5);
}

/**
 * Searches for a city by name.
 *
 * @param query - What the member typed (two or more characters).
 * @param doFetch - Network function (defaults to `fetch`).
 * @returns Matching places, or an empty list when the query is too short, the network fails
 * or the answer is malformed.
 */
export async function searchCities(query: string, doFetch: typeof fetch = fetch): Promise<Place[]> {
  if (query.trim().length < 2) return [];
  try {
    const response = await doFetch(geocodeUrl(query));
    return response.ok ? parseGeocode(await response.json()) : [];
  } catch {
    return [];
  }
}
