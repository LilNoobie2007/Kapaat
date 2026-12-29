/**
 * Studio tab: batch photograph import with on-device cutouts and one-tap confirmation.
 * Depends on the queue API, studio status hook, ViewHeader and ImportCard.
 */
import { useState } from 'react';
import { ImportCard } from '../components/ImportCard';
import { ViewHeader } from '../components/ViewHeader';
import { useStudioStatus } from '../hooks/useStudioStatus';
import type { ImportQueueApi } from '../hooks/useImportQueue';

/**
 * The Studio screen.
 *
 * @param props - Component props.
 * @param props.queue - The import queue, owned by the main shell so it survives tab changes.
 * @returns A picker card, the queue, and a quiet readiness line.
 * @remarks The picker is a `<label>` wrapping a visually hidden file input, which opens
 * the photo library reliably on iOS Safari. The input is reset after each pick so the
 * same photograph can be chosen again.
 */
export function StudioView({ queue }: { queue: ImportQueueApi }) {
  const status = useStudioStatus();
  const [skipped, setSkipped] = useState(0);
  const saved = queue.items.filter((item) => item.status === 'saved').length;
  const waiting = queue.items.filter((item) => item.status === 'review').length;

  return (
    <>
      <ViewHeader eyebrow="Where pieces arrive" title="Studio" />
      {(status.phase === 'warming' || status.phase === 'idle') && (
        <p role="status" className="-mt-3 mb-4 text-sm text-muted italic">
          Preparing your personal studio…
        </p>
      )}
      {status.phase === 'failed' && (
        <p className="-mt-3 mb-4 text-sm text-muted">Your studio will be ready when you add a photograph.</p>
      )}

      <section data-tour="studio-picker" className="rounded-3xl border border-stone bg-card px-6 py-10 text-center">
        <h2 className="font-serif text-2xl font-medium tracking-wide">
          {queue.items.length === 0 ? 'Bring in your pieces' : 'Add more pieces'}
        </h2>
        <p className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-muted">
          Choose several photographs at once. Lay each piece flat on a plain surface in daylight, and the studio will do the rest.
        </p>
        <input
          id="studio-picker"
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(event) => {
            setSkipped(queue.addFiles(event.target.files ?? []));
            event.target.value = '';
          }}
        />
        <label
          htmlFor="studio-picker"
          className="mt-6 inline-flex min-h-12 cursor-pointer items-center rounded-full border border-ink px-7 text-sm font-medium tracking-wide"
        >
          Choose photographs
        </label>
        {skipped > 0 && (
          <p role="status" className="mt-4 text-xs text-muted">
            {skipped === 1 ? 'One file' : `${skipped} files`} could not be added. Photographs under 30 MB work best.
          </p>
        )}
      </section>

      {queue.items.length > 0 && (
        <section className="mt-8" aria-label="Your photographs">
          <div className="mb-4 flex items-baseline justify-between">
            <p className="text-sm text-muted">
              {waiting > 0 ? `${waiting} ready to confirm` : `${queue.items.length} in the studio`}
            </p>
            {saved > 0 && (
              <button type="button" onClick={queue.clearSaved} className="min-h-11 text-sm text-muted underline underline-offset-4">
                Clear added
              </button>
            )}
          </div>
          <ul className="space-y-5">
            {queue.items.map((item) => (
              <ImportCard key={item.id} item={item} queue={queue} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}