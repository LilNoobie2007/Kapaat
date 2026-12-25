/**
 * Mandatory editorial copyright footer; its credit line opens the colophon.
 * Depends on React and ColophonSheet.
 */
import { useState } from 'react';
import { ColophonSheet } from './ColophonSheet';

/**
 * Attribution footer for the Today and Profile views.
 *
 * @returns The two-line footer together with its colophon sheet.
 * @remarks The whole first line is the tap target (48px tall) so it is easy to hit
 * with a thumb. `mt-auto` pins it to the bottom of short views.
 */
export function CopyrightFooter() {
  const [open, setOpen] = useState(false);

  return (
    <footer className="mt-auto pt-12 pb-6 text-center">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="min-h-12 px-4 font-serif text-base tracking-wide"
      >
        Crafted &amp; Engineered by{' '}
        <span className="underline decoration-brass underline-offset-4">Kevin Makwana</span>
      </button>
      <p className="text-[0.6875rem] leading-relaxed text-muted">
        © 2026 Kevin Makwana · All Rights Reserved · Private Atelier Edition
      </p>
      <ColophonSheet open={open} onClose={() => setOpen(false)} />
    </footer>
  );
}
