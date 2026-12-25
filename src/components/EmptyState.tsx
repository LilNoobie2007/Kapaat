/**
 * Warm editorial placeholder card for a view that has nothing to show yet.
 * Depends on TabIcon and the navigation types.
 */
import type { TabId } from '../types/navigation';
import { TabIcon } from './TabIcon';

/**
 * Props for {@link EmptyState}.
 *
 * @remarks `action` is optional so no view ever shows a button that leads nowhere.
 */
export interface EmptyStateProps {
  /** Which line illustration to show. */
  icon: TabId;
  /** Serif headline. */
  title: string;
  /** One or two sentences in the stylist's voice. */
  body: string;
  /** Optional link onward to another tab. */
  action?: { label: string; to: TabId };
}

/**
 * Invitation card shown in place of an empty collection.
 *
 * @param props - See {@link EmptyStateProps}.
 * @param props.icon - Illustration to show.
 * @param props.title - Headline.
 * @param props.body - Supporting copy.
 * @param props.action - Optional onward link.
 * @returns An ivory card with a soft contact shadow.
 * @remarks The shadow is deliberately low and warm, like fabric resting on linen.
 */
export function EmptyState({ icon, title, body, action }: EmptyStateProps) {
  return (
    <section className="rounded-3xl border border-stone bg-card px-8 py-14 text-center shadow-[0_18px_24px_-20px_rgb(28_25_23/0.28)]">
      <TabIcon tab={icon} className="mx-auto size-14 text-brass" />
      <h2 className="mt-6 font-serif text-2xl font-medium tracking-wide">{title}</h2>
      <p className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-muted">{body}</p>
      {action && (
        <a
          href={`#${action.to}`}
          className="mt-8 inline-flex min-h-12 items-center rounded-full border border-ink px-7 text-sm font-medium tracking-wide"
        >
          {action.label}
        </a>
      )}
    </section>
  );
}
