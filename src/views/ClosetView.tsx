/**
 * Closet tab: the wearer's lookbook with instant filters, detail sheet, Insights and laundry basket.
 * Depends on the closet state, filters, card, filter bar, sheet and shared headers.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { ClosetInsights } from '../components/ClosetInsights';
import { FilterBar } from '../components/FilterBar';
import { GarmentCard } from '../components/GarmentCard';
import { GarmentSheet } from '../components/GarmentSheet';
import { ViewHeader } from '../components/ViewHeader';
import type { ClosetApi } from '../hooks/useCloset';
import type { WearRow } from '../lib/wearLog';
import { DEFAULT_FILTERS, applyFilters, colorFamiliesPresent, isFiltering, washCount, type ClosetFilters } from '../lib/closetFilters';

/**
 * Closet tab.
 *
 * @param props - Component props.
 * @param props.closet - The closet state and actions, owned by the shell.
 * @param props.onStylePiece - Called with a garment id when the member taps "Style this piece".
 * @param props.wearRows - Wear history, for the Insights view.
 * @param props.forcedMode - Optional sub-mode controlled by the guided tour.
 * @returns Masthead, filters, masonry lookbook and the detail sheet.
 * @remarks Masonry uses CSS columns, so cards keep their natural height with no layout
 * script. "Laundry done" clears the whole basket and offers an eight-second Undo.
 */
export function ClosetView({
  closet,
  onStylePiece,
  wearRows,
  forcedMode = null,
}: {
  closet: ClosetApi;
  onStylePiece: (id: string) => void;
  wearRows: readonly WearRow[];
  forcedMode?: 'lookbook' | 'insights' | null;
}) {
  const { garments, status } = closet;
  const [filters, setFilters] = useState<ClosetFilters>(DEFAULT_FILTERS);
  const [openId, setOpenId] = useState<string | null>(null);
  const [undo, setUndo] = useState<string[] | null>(null);
  const [notice, setNotice] = useState('');
  const [mode, setMode] = useState<'lookbook' | 'insights'>('lookbook');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (forcedMode) setMode(forcedMode);
  }, [forcedMode]);

  const families = useMemo(() => colorFamiliesPresent(garments), [garments]);
  const visible = useMemo(() => applyFilters(garments, filters), [garments, filters]);
  const inWash = washCount(garments);
  const opened = garments.find((g) => g.id === openId) ?? null;

  // A colour that no longer exists in the closet (after a delete) must not silently hide everything.
  useEffect(() => {
    if (filters.color && !families.some((f) => f.family === filters.color)) setFilters((f) => ({ ...f, color: null }));
  }, [families, filters.color]);

  const laundryDone = async (): Promise<void> => {
    const ids = garments.filter((g) => g.in_wash).map((g) => g.id);
    const ok = await closet.markClean(ids);
    window.clearTimeout(timer.current);
    if (!ok) {
      setUndo(null);
      setNotice('That did not go through. Please try again.');
      return;
    }
    setNotice('');
    setUndo(ids);
    timer.current = window.setTimeout(() => setUndo(null), 8000);
  };

  const undoLaundry = async (): Promise<void> => {
    if (!undo) return;
    window.clearTimeout(timer.current);
    const ids = undo;
    setUndo(null);
    if (!(await closet.markDirty(ids))) setNotice('That did not go through. Please try again.');
  };

  if (status === 'loading' && garments.length === 0) {
    return (
      <>
        <ViewHeader eyebrow="Your wardrobe" title="Closet" />
        <p role="status" className="py-16 text-center font-serif text-xl text-muted">
          Opening your wardrobe…
        </p>
      </>
    );
  }

  if (status === 'error' && garments.length === 0) {
    return (
      <>
        <ViewHeader eyebrow="Your wardrobe" title="Closet" />
        <section className="rounded-3xl border border-stone bg-card px-8 py-12 text-center">
          <h2 className="font-serif text-2xl">The wardrobe door is stuck</h2>
          <p className="mx-auto mt-3 max-w-xs text-sm text-muted">We could not reach your closet. Check your connection and try again.</p>
          <button type="button" onClick={closet.reload} className="mt-6 min-h-12 rounded-full border border-ink px-7 text-sm font-medium tracking-wide">
            Try again
          </button>
        </section>
      </>
    );
  }

  if (garments.length === 0) {
    return (
      <>
        <ViewHeader eyebrow="Your wardrobe" title="Closet" />
        <div data-tour="closet-modes">
          <div data-tour="closet-content">
            <EmptyState
              icon="closet"
              title="An open rail"
              body="Kurtas, shirts, favourite denims and juttis will rest here, each on its own linen card."
              action={{ label: 'Step into the studio', to: 'studio' }}
            />
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <ViewHeader eyebrow="Your wardrobe" title="Closet" />
      <div data-tour="closet-modes" role="group" aria-label="Closet view" className="mb-4 flex gap-2">
        {(['lookbook', 'insights'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-11 rounded-full border px-5 text-sm tracking-wide ${mode === m ? 'border-ink bg-ink text-canvas' : 'border-stone bg-card'}`}
          >
            {m === 'lookbook' ? 'Lookbook' : 'Insights'}
          </button>
        ))}
      </div>
      <div data-tour="closet-content">
        {mode === 'insights' ? (
          <ClosetInsights
            garments={garments}
            rows={wearRows}
            onPickColor={(family) => {
              setFilters({ ...DEFAULT_FILTERS, color: family });
              setMode('lookbook');
            }}
          />
        ) : (
          <>
            <FilterBar filters={filters} onChange={setFilters} families={families} washCount={inWash} />

            <div className="mb-4 flex min-h-11 items-center justify-between gap-3">
              <p role="status" className="text-sm text-muted">
                {isFiltering(filters) ? `${visible.length} of ${garments.length} pieces` : `${garments.length} ${garments.length === 1 ? 'piece' : 'pieces'}`}
              </p>
              {inWash > 0 && (
                <button type="button" onClick={() => void laundryDone()} className="min-h-11 rounded-full border border-brass px-5 text-sm tracking-wide text-brass">
                  Laundry done · {inWash}
                </button>
              )}
            </div>

            {notice && (
              <p role="alert" className="mb-4 text-sm text-terracotta">
                {notice}
              </p>
            )}

            {visible.length === 0 ? (
              <section className="rounded-3xl border border-stone bg-card px-8 py-12 text-center">
                <h2 className="font-serif text-2xl">Nothing quite matches</h2>
                <p className="mx-auto mt-3 max-w-xs text-sm text-muted">Loosen a filter and your pieces will come back into view.</p>
                <button type="button" onClick={() => setFilters(DEFAULT_FILTERS)} className="mt-6 min-h-12 rounded-full border border-ink px-7 text-sm font-medium tracking-wide">
                  Show everything
                </button>
              </section>
            ) : (
              <ul className="columns-2 gap-3">
                {visible.map((garment) => (
                  <GarmentCard
                    key={garment.id}
                    garment={garment}
                    onOpen={() => setOpenId(garment.id)}
                    onToggleWash={() => closet.toggleWash(garment.id)}
                  />
                ))}
              </ul>
            )}

            {undo && (
              <div role="status" className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-sm items-center justify-between gap-4 rounded-full bg-ink px-5 py-2 text-sm text-canvas">
                <span>Fresh and ready to wear.</span>
                <button type="button" onClick={() => void undoLaundry()} className="min-h-11 px-2 font-medium text-brass">
                  Undo
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <GarmentSheet
        garment={opened}
        onUpdate={closet.update}
        onDelete={closet.remove}
        onToggleWash={(garment) => closet.toggleWash(garment.id)}
        onStyle={(garment) => {
          setOpenId(null);
          onStylePiece(garment.id);
        }}
        onClose={() => setOpenId(null)}
      />
    </>
  );
}