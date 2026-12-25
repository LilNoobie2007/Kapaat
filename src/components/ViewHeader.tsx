/**
 * Editorial masthead shared by every view.
 * Pure presentational component.
 */

/**
 * Heading block at the top of a view.
 *
 * @param props - Component props.
 * @param props.eyebrow - Small line above the title.
 * @param props.title - Page title, set in the serif face.
 * @returns A header element containing the page's only `h1`.
 * @remarks Top padding respects the notch safe area.
 */
export function ViewHeader({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <header className="pt-[calc(env(safe-area-inset-top)+2rem)] pb-6">
      <p className="text-xs font-medium tracking-[0.2em] text-muted uppercase">{eyebrow}</p>
      <h1 className="mt-2 font-serif text-4xl font-medium tracking-wide">{title}</h1>
    </header>
  );
}
