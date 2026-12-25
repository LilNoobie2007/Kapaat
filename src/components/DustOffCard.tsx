/**
 * "Dust-Off" nudge: one forgotten piece with two styling ideas. Depends on the cached-image
 * hook, concierge copy, the stylist's Outfit type and taxonomy labels.
 */
import { useCachedImage } from '../hooks/useCachedImage';
import { dustOffLine, retentionLabels } from '../lib/conciergeCopy';
import type { Gem } from '../lib/forgottenGems';
import type { Outfit } from '../lib/stylistEngine';
import type { ToneId } from '../types/profile';
import { categoryLabel } from '../types/taxonomy';

/**
 * Forgotten-gem card.
 *
 * @param props - Component props.
 * @param props.gem - The forgotten piece.
 * @param props.ideas - Up to two outfits built around it.
 * @param props.tone - The member's tone.
 * @param props.onStyle - Starts Style This Piece for the gem.
 * @param props.onDismiss - Hides the card for a week.
 * @returns A quiet ivory card with the piece, two idea lines and two buttons.
 */
export function DustOffCard({ gem, ideas, tone, onStyle, onDismiss }: { gem: Gem; ideas: readonly Outfit[]; tone: ToneId; onStyle: () => void; onDismiss: () => void }) {
  const labels = retentionLabels(tone);
  const { ref, state } = useCachedImage<HTMLDivElement>(gem.garment.thumb_path);
  return (
    <section aria-label={labels.dustHeading} className="mb-6 rounded-3xl border border-brass bg-card p-4">
      <p className="text-xs font-medium tracking-[0.18em] text-brass uppercase">{labels.dustHeading}</p>
      <div className="mt-3 flex gap-4">
        <div ref={ref} className="size-20 shrink-0 rounded-2xl border border-stone bg-canvas">
          {state.status === 'ready' && <img src={state.url} alt={categoryLabel(gem.garment.category)} className="size-full object-contain" />}
        </div>
        <div className="min-w-0">
          <p className="font-serif text-lg leading-snug">{dustOffLine(tone, categoryLabel(gem.garment.category), gem.idleDays, gem.neverWorn)}</p>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {ideas.map((idea) => (
              <li key={idea.id}>{idea.items.map((g) => categoryLabel(g.category)).join(' · ')}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-4 flex gap-3">
        <button type="button" onClick={onStyle} className="min-h-11 flex-1 rounded-full bg-ink text-sm font-medium text-canvas">
          {labels.styleIt}
        </button>
        <button type="button" onClick={onDismiss} className="min-h-11 rounded-full border border-stone px-5 text-sm text-muted">
          {labels.notNow}
        </button>
      </div>
    </section>
  );
}
