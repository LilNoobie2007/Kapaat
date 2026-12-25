/**
 * Trips tab: the Pan-India Trip Capsule Packer. Pick a city and dates, see the forecast, get a
 * minimal capsule with a look for every day, tick a packing checklist and keep the trip.
 * Depends on the city list, weather service, capsule solver, trips data layer and shared UI.
 */
import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { ViewHeader } from '../components/ViewHeader';
import { useCachedImage } from '../hooks/useCachedImage';
import type { ClosetApi } from '../hooks/useCloset';
import { INDIA_CITIES, searchCities } from '../lib/cities';
import { haptic } from '../lib/haptics';
import { mumbaiDay } from '../lib/mumbaiDate';
import { buildTripDays, dateRange, MAX_TRIP_DAYS, packingChecklist, solveCapsule, type Capsule, type ChecklistItem, type TripDay } from '../lib/tripCapsule';
import { createTrip, deleteTrip, fetchTrips, rehydrate, saveChecklist, storePlan, type SavedTrip } from '../lib/trips';
import { fetchForecast, type Place } from '../lib/weather';
import type { Garment } from '../types/garment';
import type { ToneId } from '../types/profile';
import { categoryLabel } from '../types/taxonomy';

/** A trip on screen: either freshly planned or opened from the saved list. */
interface Working {
  /** Database id once saved. */
  tripId: string | null;
  place: Place;
  start: string;
  end: string;
  days: TripDay[];
  capsule: Capsule;
  checklist: ChecklistItem[];
}

const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const shortDate = (day: string): string => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

/** Small cutout thumbnail. */
function Thumb({ garment }: { garment: Garment }) {
  const { ref, state } = useCachedImage<HTMLDivElement>(garment.thumb_path);
  return (
    <div ref={ref} className="size-14 shrink-0 rounded-xl border border-stone bg-canvas">
      {state.status === 'ready' && <img src={state.url} alt={categoryLabel(garment.category)} className="size-full object-contain" />}
    </div>
  );
}

/**
 * Trips tab.
 *
 * @param props - Component props.
 * @param props.userId - The signed-in member.
 * @param props.closet - The closet, which the capsule is chosen from.
 * @param props.tone - The member's tone (language of the packing essentials).
 * @returns The planner, the working trip and the saved trips.
 * @remarks Days beyond the 14-day forecast are planned from the last forecast day and marked
 * "estimated". A concierge request such as "Goa 3 din" arrives through sessionStorage and
 * pre-fills the city and length. Checklist ticks save as they are made.
 */
export function TripsView({ userId, closet, tone }: { userId: string; closet: ClosetApi; tone: ToneId }) {
  const today = mumbaiDay();
  const [place, setPlace] = useState<Place>(INDIA_CITIES[0]!);
  const [custom, setCustom] = useState('');
  const [found, setFound] = useState<Place[]>([]);
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(addDays(today, 2));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState<Working | null>(null);
  const [saved, setSaved] = useState<SavedTrip[]>([]);
  const searchSeq = useRef(0);

  useEffect(() => {
    void fetchTrips().then((trips) => trips && setSaved(trips));
    try {
      const raw = sessionStorage.getItem('kapaat.tripIntent');
      sessionStorage.removeItem('kapaat.tripIntent');
      const intent: unknown = raw ? JSON.parse(raw) : null;
      if (typeof intent === 'object' && intent !== null) {
        const { city, days } = intent as { city?: unknown; days?: unknown };
        const preset = INDIA_CITIES.find((c) => c.name.toLowerCase() === String(city).toLowerCase());
        if (preset) setPlace(preset);
        if (typeof days === 'number' && days >= 1) setEnd(addDays(today, Math.min(MAX_TRIP_DAYS, Math.floor(days)) - 1));
      }
    } catch {
      /* No pre-filled trip. */
    }
  }, [today]);

  const search = async (query: string): Promise<void> => {
    setCustom(query);
    const mine = ++searchSeq.current;
    const results = await searchCities(query);
    if (mine === searchSeq.current) setFound(results);
  };

  const plan = async (): Promise<void> => {
    setMessage('');
    if (end < start) return setMessage('The trip cannot end before it begins.');
    if (dateRange(start, end).length === 0) return setMessage('Please choose valid dates.');
    setBusy(true);
    const result = await fetchForecast(place);
    if (!result) {
      setBusy(false);
      return setMessage('The forecast is out of reach right now. Please try again in a moment.');
    }
    const days = buildTripDays(result.forecast, start, end);
    const capsule = solveCapsule(closet.garments, days);
    setBusy(false);
    if (!capsule) return setMessage('A capsule needs a top and a bottom (or a dress) that are not in the wash. Add a few pieces in the Studio.');
    haptic(10);
    setWorking({ tripId: null, place, start, end, days, capsule, checklist: packingChecklist(capsule, days, tone, (g) => categoryLabel(g.category)) });
  };

  const save = async (): Promise<void> => {
    if (!working || working.tripId) return;
    const outcome = await createTrip(userId, { place: working.place, start: working.start, end: working.end, days: working.days, plan: storePlan(working.capsule), checklist: working.checklist });
    if (!outcome.ok) return setMessage(outcome.message);
    setWorking({ ...working, tripId: outcome.value.id });
    setSaved((list) => [...list, outcome.value].sort((a, b) => a.start.localeCompare(b.start)));
  };

  const tick = async (id: string): Promise<void> => {
    if (!working) return;
    const checklist = working.checklist.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i));
    setWorking({ ...working, checklist });
    setSaved((list) => list.map((t) => (t.id === working.tripId ? { ...t, checklist } : t)));
    if (working.tripId) {
      const outcome = await saveChecklist(working.tripId, checklist);
      if (!outcome.ok) setMessage(outcome.message);
    }
  };

  const open = (trip: SavedTrip): void => {
    if (!trip.plan) return;
    setMessage('');
    setWorking({ tripId: trip.id, place: trip.place, start: trip.start, end: trip.end, days: trip.days, capsule: rehydrate(trip.plan, closet.garments), checklist: trip.checklist });
  };

  const remove = async (trip: SavedTrip): Promise<void> => {
    const outcome = await deleteTrip(trip.id);
    if (!outcome.ok) return setMessage(outcome.message);
    setSaved((list) => list.filter((t) => t.id !== trip.id));
    if (working?.tripId === trip.id) setWorking(null);
  };

  const packed = working?.checklist.filter((i) => i.checked).length ?? 0;

  return (
    <>
      <ViewHeader eyebrow="Pack lightly" title="Trips" />

      {closet.garments.length === 0 ? (
        <EmptyState icon="trips" title="Where to next?" body="Once a few pieces are home in your closet, Jaipur, Goa or a wedding in Udaipur can be packed here in a few taps." action={{ label: 'Step into the studio', to: 'studio' }} />
      ) : (
        <section aria-label="Plan a trip" className="rounded-3xl border border-stone bg-card p-5">
          <h2 className="font-serif text-2xl">Where to next?</h2>
          <ul className="-mx-1 mt-3 flex flex-wrap gap-2">
            {INDIA_CITIES.map((c) => (
              <li key={c.name}>
                <button type="button" aria-pressed={place.name === c.name} onClick={() => setPlace(c)} className={`min-h-11 rounded-full border px-4 text-sm ${place.name === c.name ? 'border-ink bg-ink text-canvas' : 'border-stone bg-canvas'}`}>
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
          <label className="mt-4 block text-xs font-medium tracking-[0.18em] text-muted uppercase">
            Another city
            <input value={custom} onChange={(e) => void search(e.target.value)} placeholder="Pune, Kochi, Rishikesh…" className="mt-2 min-h-12 w-full rounded-full border border-stone bg-canvas px-5 text-base font-normal tracking-normal text-ink normal-case outline-none focus:border-ink" />
          </label>
          {found.length > 0 && (
            <ul className="mt-2 divide-y divide-stone rounded-2xl border border-stone bg-canvas">
              {found.map((c) => (
                <li key={`${c.latitude},${c.longitude}`}>
                  <button type="button" onClick={() => { setPlace(c); setFound([]); setCustom(''); }} className="min-h-11 w-full px-4 text-left text-sm">
                    {c.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="text-xs font-medium tracking-[0.18em] text-muted uppercase">
              From
              <input type="date" value={start} onChange={(e) => { setStart(e.target.value); if (e.target.value > end) setEnd(e.target.value); }} className="mt-2 min-h-12 w-full rounded-2xl border border-stone bg-canvas px-3 text-base font-normal tracking-normal text-ink normal-case" />
            </label>
            <label className="text-xs font-medium tracking-[0.18em] text-muted uppercase">
              To
              <input type="date" value={end} min={start} max={addDays(start, MAX_TRIP_DAYS - 1)} onChange={(e) => setEnd(e.target.value)} className="mt-2 min-h-12 w-full rounded-2xl border border-stone bg-canvas px-3 text-base font-normal tracking-normal text-ink normal-case" />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted">Up to {MAX_TRIP_DAYS} days. Packing for {place.name}.</p>
          <button type="button" onClick={() => void plan()} disabled={busy} className="mt-4 min-h-12 w-full rounded-full bg-ink text-sm font-medium tracking-wide text-canvas disabled:opacity-60">
            {busy ? 'Reading the sky…' : 'Pack my capsule'}
          </button>
        </section>
      )}

      {message && (
        <p role="alert" className="mt-4 text-sm text-terracotta">
          {message}
        </p>
      )}

      {working && (
        <article aria-label={`${working.place.name} capsule`} className="mt-8 space-y-8">
          <header>
            <h2 className="font-serif text-3xl">{working.place.name}</h2>
            <p className="mt-1 text-sm text-muted">
              {shortDate(working.start)} to {shortDate(working.end)} · {working.capsule.pieces.length} pieces · {working.capsule.outfitsPossible} possible looks
            </p>
            {working.capsule.repeats && <p className="mt-2 text-sm text-brass">Your closet is small for this many days, so a favourite look returns.</p>}
          </header>

          <section aria-label="Forecast">
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {working.days.map((d) => (
                <li key={d.date} className="w-24 shrink-0 rounded-2xl border border-stone bg-card p-3 text-center text-sm">
                  <p className="text-xs text-muted">{shortDate(d.date)}</p>
                  <p className="mt-1 font-medium">{Math.round(d.conditions.tempC)}°C</p>
                  <p className="text-xs text-muted">Rain {d.conditions.rainChance}%</p>
                  {d.estimated && <p className="mt-1 text-[0.65rem] tracking-wide text-brass uppercase">estimated</p>}
                </li>
              ))}
            </ul>
          </section>

          <section aria-label="Look for each day">
            <h3 className="font-serif text-2xl">A look for every day</h3>
            <ol className="mt-3 divide-y divide-stone rounded-3xl border border-stone bg-card">
              {working.capsule.days.map((d) => (
                <li key={d.date} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-16 shrink-0 text-xs text-muted">{shortDate(d.date)}</span>
                  <span className="flex gap-1">
                    {[...d.outfit.items, ...(d.outfit.layer ? [d.outfit.layer.garment] : [])].map((g) => (
                      <Thumb key={g.id} garment={g} />
                    ))}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-label="Packing checklist">
            <h3 className="font-serif text-2xl">Packing list</h3>
            <p role="status" className="mt-1 text-sm text-muted">
              {packed} of {working.checklist.length} packed
            </p>
            <ul className="mt-3 divide-y divide-stone rounded-3xl border border-stone bg-card">
              {working.checklist.map((item) => {
                const garment = item.garmentId ? working.capsule.pieces.find((p) => p.id === item.garmentId) : undefined;
                return (
                  <li key={item.id}>
                    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2">
                      <input type="checkbox" checked={item.checked} onChange={() => void tick(item.id)} className="size-5 accent-[#1F3A32]" />
                      {garment && <Thumb garment={garment} />}
                      <span className={item.checked ? 'text-muted line-through' : ''}>{item.label}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>

          {!working.tripId && (
            <button type="button" onClick={() => void save()} className="min-h-12 w-full rounded-full border border-ink text-sm font-medium tracking-wide">
              Keep this trip
            </button>
          )}
        </article>
      )}

      {saved.length > 0 && (
        <section aria-label="Saved trips" className="mt-10">
          <h2 className="font-serif text-2xl">Your trips</h2>
          <ul className="mt-3 space-y-3">
            {saved.map((trip) => (
              <li key={trip.id} className="flex items-center justify-between gap-3 rounded-2xl border border-stone bg-card px-4 py-3">
                <button type="button" onClick={() => open(trip)} disabled={!trip.plan} className="min-h-11 flex-1 text-left">
                  <span className="block font-serif text-lg">{trip.place.name}</span>
                  <span className="text-xs text-muted">
                    {shortDate(trip.start)} to {shortDate(trip.end)} · {trip.checklist.filter((i) => i.checked).length}/{trip.checklist.length} packed
                  </span>
                </button>
                <button type="button" onClick={() => void remove(trip)} aria-label={`Remove ${trip.place.name} trip`} className="min-h-11 px-3 text-sm text-muted">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
