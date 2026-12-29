/**
 * Editorial masthead shared by every view.
 * Pure presentational component with an optional right-side action slot.
 */
import type { ReactNode } from 'react';

/**
 * Heading block at the top of a view.
 *
 * @param props - Component props.
 * @param props.eyebrow - Small line above the title.
 * @param props.title - Page title, set in the serif face.
 * @param props.action - Optional button (such as the notification bell) aligned top-right.
 * @returns A header element containing the page's only `h1`.
 * @remarks Top padding respects the notch safe area.
 */
export function ViewHeader({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-3 pt-[calc(env(safe-area-inset-top)+2rem)] pb-6">
      <div className="min-w-0">
        <p className="text-xs font-medium tracking-[0.2em] text-muted uppercase">{eyebrow}</p>
        <h1 className="mt-2 font-serif text-4xl font-medium tracking-wide">{title}</h1>
      </div>
      {action && <div className="shrink-0 pt-1">{action}</div>}
    </header>
  );
}