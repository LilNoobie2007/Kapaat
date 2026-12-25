/**
 * Closet Insights: the Color DNA swatch wheel and the ₹ cost-per-wear leaderboard.
 * Depends on the analytics module, colour families and the garment/wear types.
 */
import { useMemo } from 'react';
import { arcPath, colorWheel, costPerWear, wearCounts } from '../lib/closetAnalytics';
import { FAMILY_LABELS, FAMILY_SWATCH, type ColorFamily } from '../lib/colorFamily';
import type { WearRow } from '../lib/wearLog';
import type { Garment } from '../types/garment';
import { categoryLabel } from '../types/taxonomy';

const rupees = (n: number): string => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n)}`;

/**
 * Insights panel.
 *
 * @param props - Component props.
 * @param props.garments - The closet.
 * @param props.rows - Wear history.
 * @param props.onPickColor - Called with a colour family when its slice is tapped.
 * @returns The wheel (each slice a button that shows those pieces in the lookbook) and the leaderboard.
 * @remarks Cost per wear is price divided by distinct days worn; pieces never worn are
 * listed separately as "waiting for their first outing". Pieces without a price are left out.
 */
export function ClosetInsights({ garments, rows, onPickColor }: { garments: readonly Garment[]; rows: readonly WearRow[]; onPickColor: (family: ColorFamily) => void }) {
  const wheel = useMemo(() => colorWheel(garments), [garments]);
  const board = useMemo(() => costPerWear(garments, wearCounts(rows)), [garments, rows]);
  const size = 220;
  const c = size / 2;

  return (
    <div className="space-y-10">
      <section aria-label="Color DNA">
        <h2 className="font-serif text-2xl">Your colour story</h2>
        <p className="mt-1 text-sm text-muted">Tap a colour to see those pieces.</p>
        <svg viewBox={`0 0 ${size} ${size}`} role="group" aria-label="Colour wheel" className="mx-auto mt-4 size-56">
          {wheel.map((seg) => (
            <path
              key={seg.family}
              data-family={seg.family}
              d={arcPath(c, c, 104, 58, seg.start, seg.end)}
              fill={FAMILY_SWATCH[seg.family]}
              stroke="#FDFBF7"
              strokeWidth="2"
              tabIndex={0}
              role="button"
              aria-label={`${FAMILY_LABELS[seg.family]}, ${seg.count} ${seg.count === 1 ? 'piece' : 'pieces'}`}
              onClick={() => onPickColor(seg.family)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onPickColor(seg.family)}
              className="cursor-pointer outline-none focus-visible:stroke-ink"
            />
          ))}
          <text x={c} y={c - 2} textAnchor="middle" className="fill-ink font-serif text-3xl">
            {garments.length}
          </text>
          <text x={c} y={c + 18} textAnchor="middle" className="fill-muted text-[10px] tracking-widest uppercase">
            pieces
          </text>
        </svg>
        <ul className="mt-4 flex flex-wrap justify-center gap-2">
          {wheel.map((seg) => (
            <li key={seg.family}>
              <button type="button" onClick={() => onPickColor(seg.family)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-stone bg-card px-3 text-sm">
                <span aria-hidden="true" className="size-3 rounded-full border border-stone" style={{ background: FAMILY_SWATCH[seg.family] }} />
                {FAMILY_LABELS[seg.family]} · {Math.round(seg.share * 100)}%
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Cost per wear">
        <h2 className="font-serif text-2xl">Worth every rupee</h2>
        {board.ranked.length === 0 && board.waiting.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Add a price to a piece and its cost per wear will appear here as you wear it.</p>
        ) : (
          <>
            {board.ranked.length > 0 && (
              <ol className="mt-3 divide-y divide-stone rounded-3xl border border-stone bg-card">
                {board.ranked.slice(0, 8).map((entry, i) => (
                  <li key={entry.garment.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span>
                      <span className="mr-3 font-serif text-lg text-brass">{i + 1}</span>
                      {categoryLabel(entry.garment.category)}
                    </span>
                    <span className="text-right">
                      <span className="font-medium">{rupees(entry.cpw)}</span>
                      <span className="block text-xs text-muted">
                        per wear · {entry.wears} {entry.wears === 1 ? 'wear' : 'wears'}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {board.waiting.length > 0 && (
              <>
                <h3 className="mt-6 text-xs font-medium tracking-[0.18em] text-muted uppercase">Waiting for a first outing</h3>
                <ul className="mt-2 divide-y divide-stone rounded-3xl border border-stone bg-card">
                  {board.waiting.slice(0, 5).map((entry) => (
                    <li key={entry.garment.id} className="flex items-center justify-between px-4 py-3 text-sm">
                      <span>{categoryLabel(entry.garment.category)}</span>
                      <span className="text-muted">{rupees(entry.price)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
