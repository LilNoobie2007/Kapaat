/**
 * One piece in the lookbook: a cutout on an ivory card with a soft linen contact shadow.
 * Depends on the cached-image hook and the taxonomy labels.
 */
import { useCachedImage } from '../hooks/useCachedImage';
import type { Garment } from '../types/garment';
import { categoryLabel } from '../types/taxonomy';

/**
 * Lookbook card.
 *
 * @param props - Component props.
 * @param props.garment - The piece to show.
 * @param props.onOpen - Called when the card is tapped.
 * @param props.onToggleWash - Called when the small laundry button is tapped.
 * @returns A card whose image area reserves its space before the picture loads, so the
 * masonry does not jump.
 * @remarks Pieces in the wash are dimmed and carry a brass "In wash" label. The laundry
 * button is a separate 44 px target so it never competes with opening the card.
 */
export function GarmentCard({
  garment,
  onOpen,
  onToggleWash,
}: {
  garment: Garment;
  onOpen: () => void;
  onToggleWash: () => void;
}) {
  const { ref, state } = useCachedImage<HTMLButtonElement>(garment.thumb_path);
  const name = categoryLabel(garment.category);

  return (
    <li className="mb-3 break-inside-avoid">
      <div className="relative rounded-2xl border border-stone bg-card">
        <button
          ref={ref}
          type="button"
          onClick={onOpen}
          aria-label={`${name}${garment.in_wash ? ', in the wash' : ''}. Open details`}
          className="block w-full rounded-2xl px-3 pt-3 pb-2 text-left"
        >
          <span className="relative block aspect-[4/5] w-full">
            <span
              aria-hidden="true"
              className="absolute inset-x-[14%] bottom-[3%] h-[7%] rounded-[50%] bg-ink/25 blur-md"
            />
            {state.status === 'ready' && (
              <img
                src={state.url}
                alt=""
                draggable={false}
                className={`relative size-full object-contain transition-opacity duration-300 ${garment.in_wash ? 'opacity-45' : ''}`}
              />
            )}
            {state.status === 'failed' && (
              <span className="absolute inset-0 grid place-items-center text-center text-xs text-muted">
                Picture resting
              </span>
            )}
          </span>
          <span className="mt-2 block truncate font-serif text-base leading-tight">{name}</span>
        </button>
        {garment.in_wash && (
          <span className="pointer-events-none absolute top-3 left-3 rounded-full border border-brass bg-card/90 px-2.5 py-0.5 text-[0.65rem] font-medium tracking-[0.12em] text-brass uppercase">
            In wash
          </span>
        )}
        <button
          type="button"
          onClick={onToggleWash}
          aria-pressed={garment.in_wash}
          aria-label={garment.in_wash ? `Mark ${name} as clean` : `Put ${name} in the wash`}
          className="absolute right-1 bottom-1 grid size-11 place-items-center rounded-full text-muted"
        >
          <svg viewBox="0 0 24 24" className={`size-5 ${garment.in_wash ? 'text-brass' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 8h14l-1.2 11a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5 8Z" />
            <path d="M8 8c0-2.2 1.8-4 4-4s4 1.8 4 4" />
          </svg>
        </button>
      </div>
    </li>
  );
}
