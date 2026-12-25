/**
 * The full-bleed Editorial Look Card: a look's pieces laid out like a magazine spread.
 * Depends on the cached-image hook, the garment type and the taxonomy labels.
 */
import { useCachedImage } from '../hooks/useCachedImage';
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
    <figure data-garment={garment.id} className={`flex flex-col ${tall ? "row-span-2" : ""}`}>
      <div ref={ref} className={`relative w-full flex-1 ${tall ? 'min-h-48' : 'aspect-square'}`}>
        <span aria-hidden="true" className="absolute inset-x-[14%] bottom-[2%] h-[5%] rounded-[50%] bg-ink/25 blur-md" />
        {state.status === 'ready' && <img src={state.url} alt={categoryLabel(garment.category)} draggable={false} className="relative size-full object-contain" />}
      </div>
      <figcaption className="mt-1 text-center text-[0.7rem] font-medium tracking-[0.18em] text-muted uppercase">{categoryLabel(garment.category)}</figcaption>
    </figure>
  );
}

/**
 * Editorial Look Card.
 *
 * @param props - Component props.
 * @param props.items - The look's pieces in dressing order.
 * @returns An ivory, edge-to-edge spread.
 * @remarks Extends past the page gutters (`-mx-4`) to feel full-bleed. A single piece is
 * centred; an odd count of three or more gives the lead piece two rows beside the others;
 * otherwise a plain two-column grid.
 */
export function LookCard({ items }: { items: readonly Garment[] }) {
  const lead = items.length >= 3 && items.length % 2 === 1;
  return (
    <section aria-label="Today's look" className="-mx-4 border-y border-stone bg-card px-5 py-6 shadow-[0_18px_24px_-20px_rgb(28_25_23/0.28)]">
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
    </section>
  );
}
