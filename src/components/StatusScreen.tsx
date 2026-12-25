/**
 * Full-screen calm messages shown before the atelier opens: preparing, not open
 * yet, and unreachable. Depends on React types only.
 */
import type { ReactNode } from 'react';

/**
 * Centred editorial message with an optional action.
 *
 * @param props - Component props.
 * @param props.title - Serif headline.
 * @param props.children - Supporting text.
 * @param props.action - Optional button label; shown with `onAction`.
 * @param props.onAction - Called when the button is tapped.
 * @returns A full-height centred block.
 * @remarks Wording stays warm and free of technical jargon, per the design system.
 */
export function StatusScreen({
  title,
  children,
  action,
  onAction,
}: {
  title: string;
  children?: ReactNode;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-8 text-center">
      <h1 className="font-serif text-3xl font-medium tracking-wide">{title}</h1>
      {children && <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">{children}</p>}
      {action && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-8 min-h-12 rounded-full border border-ink px-7 text-sm font-medium tracking-wide"
        >
          {action}
        </button>
      )}
    </main>
  );
}
