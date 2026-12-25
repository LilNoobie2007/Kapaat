/**
 * "About This Atelier" colophon, presented as a boutique bottom sheet.
 * Depends on React, the .sheet styles in index.css and the hidden Storage Health meter.
 */
import { useEffect, useRef, useState } from 'react';
import { registerTap } from '../lib/adminStorage';
import { StorageHealth } from './StorageHealth';

const HIGHLIGHTS = [
  'Kapaat · Private Release v1.0',
  'On-Device Vision Studio (Zero-Cloud Privacy)',
  'Mumbai Climate & OKLCH Color-Science Engine',
  'Designed & Engineered from scratch by Kevin Makwana · Mumbai, India',
] as const;

/**
 * The colophon sheet.
 *
 * @param props - Component props.
 * @param props.open - Whether the sheet should be showing.
 * @param props.onClose - Called after the sheet is dismissed by any route.
 * @returns A native modal dialog.
 * @remarks `showModal()` provides focus trapping and Escape dismissal. A tap whose
 * target is the dialog itself can only be on the backdrop, because the inner
 * wrapper covers the whole panel. Five quick taps on the title reveal the admin Storage
 * Health meter; it renders nothing unless the database confirms the member is an admin.
 */
export function ColophonSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const taps = useRef<number[]>([]);
  const [meter, setMeter] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) setMeter(false); // a new visit starts hidden again
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="colophon-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="px-7 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.75rem)] text-center">
        <div className="mx-auto h-1 w-10 rounded-full bg-stone" />
        <h2
          id="colophon-title"
          onClick={() => {
            const next = registerTap(taps.current, Date.now());
            taps.current = next.taps;
            if (next.unlocked) setMeter(true);
          }}
          className="mt-6 font-serif text-3xl font-medium tracking-wide select-none"
        >
          About This Atelier
        </h2>
        <ul className="mt-6 divide-y divide-stone border-y border-stone">
          {HIGHLIGHTS.map((line) => (
            <li key={line} className="py-4 font-serif text-lg leading-snug">
              {line}
            </li>
          ))}
        </ul>
        {meter && <StorageHealth />}
        <form method="dialog">
          <button className="mt-6 min-h-12 w-full rounded-full bg-ink text-sm font-medium tracking-wide text-canvas">
            Close
          </button>
        </form>
      </div>
    </dialog>
  );
}
