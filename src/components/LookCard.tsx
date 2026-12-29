/**
 * The full-bleed Editorial Look Card: a look's pieces laid out like a magazine spread,
 * supporting swipe-to-shuffle on touch devices.
 * Depends on the cached-image hook, horizontal swipe hook, garment type and taxonomy labels.
 */
import { useCachedImage } from '../hooks/useCachedImage';
import { useHorizontalSwipe } from '../hooks/useSwipe';
import type { Garment } from '../types/garment';
import { categoryLabel } from '../types/taxonomy';

/**
 * One piece on the card.
 *
 * @param props - Component props.
 * @param props.garment - The piece.
 * @param props.tall - Whether it spans two rows (the lead piece of an odd-sized look).
 * @returns A tile with the cutout, a contact shadow and its name.
 */
function Piece({ garment, tall }: { garment: Garment; tall: boolean }) {
  const { ref, state } = useCachedImage<HTMLDivElement>(garment.cutout_path);
  return (
    <figure data-garment={garment.id} className={`flex flex-col ${tall ? 'row-span-2' : ''}`}>
      <div ref={ref} className={`relative w-full flex-1 ${tall ? 'min-h-48' : 'aspect-square'}`}>
        <span aria-hidden="true" className="absolute inset-x-[14%] bottom-[2%] h-[5%] rounded-[50%] bg-ink/25 blur-md" />
        {state.status === 'ready' && (
          <img src={state.url} alt={categoryLabel(garment.category)} draggable={false} className="relative size-full object-contain" />
        )}
      </div>
      <figcaption className="mt-1 text-center text-[0.7rem] font-medium tracking-[0.18em] text-muted uppercase">
        {categoryLabel(garment.category)}
      </figcaption>
    </figure>
  );
}

/**
 * Editorial Look Card.
 *
 * @param props - Component props.
 * @param props.items - The look's pieces in dressing order.
 * @param props.onShuffle - Optional shuffle handler triggered by horizontal swipe.
 * @param props.canShuffle - Enables horizontal swipe-to-shuffle when more than one look exists.
 * @returns An ivory, edge-to-edge spread.
 * @remarks Extends past the page gutters (`-mx-4`) to feel full-bleed. A single piece is
 * centred; an odd count of three or more gives the lead piece two rows beside the others;
 * otherwise a plain two-column grid.
 */
export function LookCard({
  items,
  onShuffle,
  canShuffle = false,
}: {
  items: readonly Garment[];
  onShuffle?: () => void;
  canShuffle?: boolean;
}) {
  const lead = items.length >= 3 && items.length % 2 === 1;
  const swipe = useHorizontalSwipe(onShuffle, canShuffle);

  return (
    <section
      aria-label="Today's look"
      data-no-tab-swipe={canShuffle ? 'true' : undefined}
      className="-mx-4 overflow-hidden border-y border-stone bg-card px-5 py-6 shadow-[0_18px_24px_-20px_rgb(28_25_23/0.28)]"
      {...swipe.handlers}
    >
      <div
        className={swipe.offsetX === 0 ? 'transition-transform duration-200 ease-out' : undefined}
        style={
          swipe.offsetX !== 0
            ? {
                transform: `translateX(${swipe.offsetX}px)`,
                opacity: Math.max(0.7, 1 - Math.abs(swipe.offsetX) / 220),
              }
            : undefined
        }
      >
        {items.length === 1 && items[0] ? (
          <div className="mx-auto w-3/5">
            <Piece garment={items[0]} tall={false} />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {items.map((garment, index) => (
              <Piece key={garment.id} garment={garment} tall={lead && index === 0} />
            ))}
          </div>
        )}
      </div>
      {canShuffle && (
        <p className="mt-4 text-center text-[0.65rem] tracking-[0.18em] text-muted/80 uppercase">
          Swipe card to shuffle
        </p>
      )}
    </section>
  );
}