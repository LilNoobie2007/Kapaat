/**
 * One photograph in the Studio queue: progress while it is processed, then a review
 * card where category, fabric and colour are confirmed in a tap each. Depends on the
 * queue types, taxonomy and the queue API.
 */
import type { ImportQueueApi } from '../hooks/useImportQueue';
import type { ImportItem } from '../lib/importQueue';
import { CATEGORIES, FABRICS, FABRIC_LABELS, type Fabric, type GarmentCategory } from '../types/taxonomy';
import type { StudioStage } from '../workers/mlProtocol';

const STAGE_COPY: Record<StudioStage, string> = {
  decoding: 'Opening your photograph…',
  cutting: 'Lifting the piece from its background…',
  polishing: 'Giving it a studio finish…',
  tagging: 'Choosing its name…',
  encoding: 'Preparing it for your closet…',
};

const GROUPS = [
  { id: 'indian', label: 'Indian' },
  { id: 'western', label: 'Western' },
  { id: 'footwear', label: 'Footwear' },
] as const;

/**
 * Pill-shaped choice button.
 *
 * @param props - Component props.
 * @param props.selected - Whether this choice is active.
 * @param props.onClick - Called on tap.
 * @param props.children - The label.
 * @returns A toggle button at least 44px tall.
 */
function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-11 rounded-full border px-4 text-sm ${selected ? 'border-ink bg-ink text-canvas' : 'border-stone bg-card'}`}
    >
      {children}
    </button>
  );
}

/**
 * Review form for a processed photograph.
 *
 * @param props - Component props.
 * @param props.item - The item in review.
 * @param props.queue - Queue actions.
 * @returns Cutout on a linen card, with choices and confirm/skip buttons.
 * @remarks The cutout sits on a soft elliptical "contact shadow" so it reads as fabric
 * resting on linen. Chips show the models' top guesses; a select reaches every category.
 */
function Review({ item, queue }: { item: ImportItem; queue: ImportQueueApi }) {
  const result = item.result;
  if (!result) return null;
  const guesses = result.categories.slice(0, 3).map((entry) => entry.id);
  const fabricGuesses = result.fabrics.slice(0, 3).map((entry) => entry.id);
  const fabricChoices: Fabric[] = fabricGuesses.length > 0 ? fabricGuesses : [...FABRICS].slice(0, 3);
  const saving = item.status === 'saving';

  return (
    <div>
      <div className="relative flex aspect-[4/5] items-center justify-center rounded-2xl bg-canvas p-6">
        {item.previewUrl && (
          <img src={item.previewUrl} alt="Your piece, cut out" className="relative z-10 max-h-full max-w-full object-contain" />
        )}
        <div aria-hidden="true" className="absolute bottom-8 h-4 w-2/3 rounded-full bg-ink/20 blur-md" />
      </div>

      <fieldset className="mt-5">
        <legend className="text-xs font-medium tracking-[0.15em] text-muted uppercase">What is it?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {guesses.map((id) => (
            <Chip key={id} selected={item.category === id} onClick={() => queue.setCategory(item.id, id)}>
              {CATEGORIES.find((category) => category.id === id)?.label ?? id}
            </Chip>
          ))}
        </div>
        <label className="mt-3 block">
          <span className="sr-only">Choose another category</span>
          <select
            value={item.category && !guesses.includes(item.category) ? item.category : ''}
            onChange={(event) => event.target.value && queue.setCategory(item.id, event.target.value as GarmentCategory)}
            className="min-h-11 w-full rounded-2xl border border-stone bg-card px-4 text-base"
          >
            <option value="">{guesses.length > 0 ? 'Something else…' : 'Choose a category…'}</option>
            {GROUPS.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {CATEGORIES.filter((category) => category.group === group.id).map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-xs font-medium tracking-[0.15em] text-muted uppercase">Fabric</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {fabricChoices.map((fabric) => (
            <Chip key={fabric} selected={item.fabric === fabric} onClick={() => queue.setFabric(item.id, fabric)}>
              {FABRIC_LABELS[fabric]}
            </Chip>
          ))}
          <Chip selected={item.fabric === null} onClick={() => queue.setFabric(item.id, null)}>
            Not sure
          </Chip>
        </div>
      </fieldset>

      <div className="mt-5">
        <p className="text-xs font-medium tracking-[0.15em] text-muted uppercase">Colour</p>
        <div className="mt-2 flex items-center gap-4">
          <span className="flex items-center gap-2 text-sm">
            <span
              role="img"
              aria-label={`Main colour ${item.dominantHex ?? ''}`}
              className="size-10 rounded-full border border-stone"
              style={{ backgroundColor: item.dominantHex ?? 'transparent' }}
            />
            Main
          </span>
          {item.accentHex && (
            <button
              type="button"
              aria-label={`Make ${item.accentHex} the main colour`}
              onClick={() => queue.swapColors(item.id)}
              className="flex min-h-11 items-center gap-2 text-sm text-muted"
            >
              <span className="size-7 rounded-full border border-stone" style={{ backgroundColor: item.accentHex }} />
              Accent · tap to swap
            </button>
          )}
        </div>
      </div>

      {item.error && (
        <p role="alert" className="mt-4 text-sm text-terracotta">
          {item.error}
        </p>
      )}
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          disabled={saving || !item.category}
          onClick={() => queue.save(item.id)}
          className="min-h-12 flex-1 rounded-full bg-ink text-sm font-medium tracking-wide text-canvas disabled:opacity-50"
        >
          {saving ? 'Adding…' : 'Add to closet'}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => queue.remove(item.id)}
          className="min-h-12 rounded-full border border-stone px-6 text-sm text-muted disabled:opacity-50"
        >
          Skip
        </button>
      </div>
    </div>
  );
}

/**
 * Card for one queue item, whatever its state.
 *
 * @param props - Component props.
 * @param props.item - The item to show.
 * @param props.queue - Queue actions.
 * @returns An ivory card with state-appropriate content.
 * @remarks Wording stays warm and jargon-free; progress is announced politely to
 * screen readers.
 */
export function ImportCard({ item, queue }: { item: ImportItem; queue: ImportQueueApi }) {
  return (
    <li className="rounded-3xl border border-stone bg-card p-5 shadow-[0_18px_24px_-20px_rgb(28_25_23/0.28)]">
      {item.status === 'queued' && <p className="text-sm text-muted">Waiting its turn · {item.fileName}</p>}
      {item.status === 'processing' && (
        <p role="status" className="font-serif text-lg italic">
          {STAGE_COPY[item.stage ?? 'decoding']}
        </p>
      )}
      {item.status === 'failed' && (
        <div>
          <p role="alert" className="text-sm text-terracotta">
            {item.error}
          </p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => queue.retry(item.id)}
              className="min-h-11 rounded-full border border-ink px-6 text-sm"
            >
              Try again
            </button>
            <button type="button" onClick={() => queue.remove(item.id)} className="min-h-11 px-4 text-sm text-muted">
              Remove
            </button>
          </div>
        </div>
      )}
      {(item.status === 'review' || item.status === 'saving') && <Review item={item} queue={queue} />}
      {item.status === 'saved' && (
        <p role="status" className="font-serif text-lg">
          Added to your closet
        </p>
      )}
    </li>
  );
}
