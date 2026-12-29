/**
 * Garment detail bottom sheet: view, edit, toggle laundry and delete one piece,
 * with swipe-down dismissal on touch devices.
 * Depends on React, the form logic, the cached-image hook, swipe hook and taxonomy.
 */
import { useEffect, useRef, useState } from 'react';
import { useCachedImage } from '../hooks/useCachedImage';
import { useSheetSwipe } from '../hooks/useSwipe';
import {
  MAX_TAGS,
  OCCASION_PRESETS,
  addCustomTag,
  buildPatch,
  draftFrom,
  toggleTag,
  type GarmentDraft,
} from '../lib/garmentForm';
import type { Outcome } from '../lib/auth';
import type { Garment, GarmentPatch } from '../types/garment';
import {
  CATEGORIES,
  FABRICS,
  FABRIC_LABELS,
  FABRIC_WEIGHTS,
  GROUP_LABELS,
  WEIGHT_LABELS,
  suggestedWeight,
  type CategoryGroup,
  type Fabric,
} from '../types/taxonomy';

/** Selectable chip used inside the sheet. */
function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-10 rounded-full border px-4 text-sm ${active ? 'border-ink bg-ink text-canvas' : 'border-stone bg-canvas'}`}
    >
      {children}
    </button>
  );
}

/**
 * The body of the sheet; keyed by garment id so its draft resets for each piece.
 *
 * @param props - Component props.
 * @param props.garment - The piece being edited.
 * @param props.onUpdate - Saves a patch.
 * @param props.onDelete - Deletes the piece.
 * @param props.onStyle - Starts Style This Piece for this garment.
 * @param props.onToggleWash - Optional callback to toggle the piece in or out of the wash.
 * @param props.onClose - Closes the sheet.
 * @returns The editing form.
 */
function SheetBody({
  garment,
  onUpdate,
  onDelete,
  onStyle,
  onToggleWash,
  onClose,
}: {
  garment: Garment;
  onStyle: (garment: Garment) => void;
  onToggleWash?: (garment: Garment) => void;
  onUpdate: (id: string, patch: GarmentPatch) => Promise<Outcome<Garment>>;
  onDelete: (garment: Garment) => Promise<Outcome>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<GarmentDraft>(() => draftFrom(garment));
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState(false);
  const { ref, state } = useCachedImage<HTMLDivElement>(garment.cutout_path);

  const set = (patch: Partial<GarmentDraft>): void => setDraft((d) => ({ ...d, ...patch }));
  const extraTags = draft.occasion_tags.filter((tag) => !(OCCASION_PRESETS as readonly string[]).includes(tag));

  const chooseFabric = (fabric: Fabric | null): void =>
    set({
      fabric,
      // Follow the fabric's usual weight, but never override a weight the member set by hand.
      fabric_weight:
        draft.fabric_weight === suggestedWeight(draft.fabric) ? suggestedWeight(fabric) : draft.fabric_weight,
    });

  const save = async (): Promise<void> => {
    const built = buildPatch(garment, draft);
    if (!built.ok) return setMessage(built.message);
    if (Object.keys(built.patch).length === 0) return onClose();
    setBusy(true);
    setMessage('');
    const outcome = await onUpdate(garment.id, built.patch);
    setBusy(false);
    if (outcome.ok) onClose();
    else setMessage(outcome.message);
  };

  const remove = async (): Promise<void> => {
    setBusy(true);
    setMessage('');
    const outcome = await onDelete(garment);
    setBusy(false);
    if (outcome.ok) onClose();
    else setMessage(outcome.message);
  };

  const label = 'mb-2 block text-xs font-medium tracking-[0.18em] text-muted uppercase';
  const groups: CategoryGroup[] = ['indian', 'western', 'footwear'];

  return (
    <div className="px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.75rem)]">
      <div className="mx-auto h-1 w-10 rounded-full bg-stone" />
      <h2 id="garment-title" className="sr-only">
        Garment details
      </h2>
      <div ref={ref} className="relative mx-auto mt-5 aspect-[4/5] w-3/4 max-w-64">
        <span aria-hidden="true" className="absolute inset-x-[14%] bottom-[2%] h-[6%] rounded-[50%] bg-ink/25 blur-md" />
        {state.status === 'ready' && (
          <img
            src={state.url}
            alt=""
            className={`relative size-full object-contain transition-opacity ${garment.in_wash ? 'opacity-50' : ''}`}
          />
        )}
      </div>

      <div className="mt-5 flex flex-col gap-2.5">
        {!garment.in_wash && (
          <button
            type="button"
            onClick={() => onStyle(garment)}
            className="flex min-h-12 w-full items-center justify-center rounded-full border border-brass text-sm font-medium tracking-wide text-brass"
          >
            Style this piece
          </button>
        )}

        {onToggleWash && (
          <button
            type="button"
            onClick={() => onToggleWash(garment)}
            aria-pressed={garment.in_wash}
            className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-full border text-sm font-medium tracking-wide ${
              garment.in_wash
                ? 'border-brass bg-brass/10 text-brass'
                : 'border-stone bg-canvas text-ink'
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 8h14l-1.2 11a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5 8Z" />
              <path d="M8 8c0-2.2 1.8-4 4-4s4 1.8 4 4" />
            </svg>
            {garment.in_wash ? 'Mark as clean (Laundry done)' : 'Put in wash'}
          </button>
        )}
      </div>

      <div className="mt-6 space-y-6">
        <div>
          <label htmlFor="garment-category" className={label}>
            Category
          </label>
          <select
            id="garment-category"
            value={draft.category}
            onChange={(event) => {
              const found = CATEGORIES.find((c) => c.id === event.target.value);
              if (found) set({ category: found.id });
            }}
            className="min-h-12 w-full rounded-2xl border border-stone bg-canvas px-4 text-base"
          >
            {groups.map((group) => (
              <optgroup key={group} label={GROUP_LABELS[group]}>
                {CATEGORIES.filter((c) => c.group === group).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className={label}>Fabric</legend>
          <div className="flex flex-wrap gap-2">
            <Chip active={draft.fabric === null} onClick={() => chooseFabric(null)}>
              Not sure
            </Chip>
            {FABRICS.map((fabric) => (
              <Chip key={fabric} active={draft.fabric === fabric} onClick={() => chooseFabric(fabric)}>
                {FABRIC_LABELS[fabric]}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className={label}>Weight</legend>
          <div className="flex flex-wrap gap-2">
            <Chip active={draft.fabric_weight === null} onClick={() => set({ fabric_weight: null })}>
              Not set
            </Chip>
            {FABRIC_WEIGHTS.map((weight) => (
              <Chip key={weight} active={draft.fabric_weight === weight} onClick={() => set({ fabric_weight: weight })}>
                {WEIGHT_LABELS[weight]}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className={label}>Occasions</legend>
          <div className="flex flex-wrap gap-2">
            {[...OCCASION_PRESETS, ...extraTags].map((tag) => (
              <Chip
                key={tag}
                active={draft.occasion_tags.includes(tag)}
                onClick={() => set({ occasion_tags: toggleTag(draft.occasion_tags, tag) })}
              >
                {tag}
              </Chip>
            ))}
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              set({ occasion_tags: addCustomTag(draft.occasion_tags, custom) });
              setCustom('');
            }}
          >
            <input
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              aria-label="Add your own occasion"
              placeholder="Your own, like sangeet"
              maxLength={20}
              disabled={draft.occasion_tags.length >= MAX_TAGS}
              className="min-h-11 min-w-0 flex-1 rounded-2xl border border-stone bg-canvas px-4 text-base"
            />
            <button type="submit" className="min-h-11 rounded-full border border-ink px-5 text-sm">
              Add
            </button>
          </form>
        </fieldset>

        <div>
          <label htmlFor="garment-price" className={label}>
            Purchase price (optional)
          </label>
          <div className="flex min-h-12 items-center rounded-2xl border border-stone bg-canvas px-4">
            <span aria-hidden="true" className="mr-2 text-muted">
              ₹
            </span>
            <input
              id="garment-price"
              inputMode="decimal"
              value={draft.price}
              onChange={(event) => set({ price: event.target.value })}
              placeholder="1,499"
              className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
            />
          </div>
        </div>
      </div>

      {message && (
        <p role="alert" className="mt-5 text-sm text-terracotta">
          {message}
        </p>
      )}

      <button
        type="button"
        onClick={() => void save()}
        disabled={busy}
        className="mt-6 min-h-12 w-full rounded-full bg-ink text-sm font-medium tracking-wide text-canvas disabled:opacity-60"
      >
        {busy ? 'Saving…' : 'Save'}
      </button>

      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={busy}
          className="mt-3 min-h-12 w-full rounded-full text-sm tracking-wide text-terracotta"
        >
          Remove from closet
        </button>
      ) : (
        <div className="mt-3 rounded-2xl border border-terracotta/50 px-4 py-4 text-center">
          <p className="text-sm">Remove this piece for good? Its photographs and wear history go with it.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="min-h-11 flex-1 rounded-full border border-stone text-sm">
              Keep it
            </button>
            <button type="button" onClick={() => void remove()} disabled={busy} className="min-h-11 flex-1 rounded-full bg-terracotta text-sm text-canvas disabled:opacity-60">
              {busy ? 'Removing…' : 'Remove'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Garment detail sheet.
 *
 * @param props - Component props.
 * @param props.garment - The piece to show, or null when the sheet is closed.
 * @param props.onUpdate - Saves a patch to the piece.
 * @param props.onDelete - Deletes the piece from the database, Storage and the local cache.
 * @param props.onStyle - Called when the member taps "Style this piece".
 * @param props.onToggleWash - Optional callback to flip the piece in or out of the wash.
 * @param props.onClose - Called after the sheet is dismissed by any route.
 * @returns A native modal dialog.
 * @remarks `showModal()` provides focus trapping and Escape dismissal. The form is keyed by
 * garment id, so opening another piece always starts from its stored values.
 */
export function GarmentSheet({
  garment,
  onUpdate,
  onDelete,
  onStyle,
  onToggleWash,
  onClose,
}: {
  garment: Garment | null;
  onStyle: (garment: Garment) => void;
  onToggleWash?: (garment: Garment) => void;
  onUpdate: (id: string, patch: GarmentPatch) => Promise<Outcome<Garment>>;
  onDelete: (garment: Garment) => Promise<Outcome>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const swipe = useSheetSwipe(() => ref.current?.close());
  const open = garment !== null;
  // The last piece shown, kept so the sheet's contents don't vanish mid-dismiss.
  const [shown, setShown] = useState<Garment | null>(garment);
  if (garment && garment !== shown && garment.id !== shown?.id) setShown(garment);
  const live = garment ?? shown;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (open) dialog.scrollTop = 0;
    if (!open && dialog.open) dialog.close();
  }, [open, live?.id]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="garment-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      style={swipe.dragY > 0 ? { transform: `translateY(${swipe.dragY}px)` } : undefined}
      {...swipe.handlers}
    >
      {open && live && (
        <SheetBody
          key={live.id}
          garment={live}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onStyle={onStyle}
          onToggleWash={onToggleWash}
          onClose={() => ref.current?.close()}
        />
      )}
    </dialog>
  );
}