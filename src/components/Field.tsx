/**
 * Labelled text input in the quiet-luxury style, shared by the onboarding steps.
 * Depends on React types only.
 */
import type { InputHTMLAttributes } from 'react';

/**
 * A single labelled input.
 *
 * @param props - Standard input attributes plus a visible label and optional hint.
 * @param props.label - Text shown above the input.
 * @param props.hint - Optional small print below the input.
 * @returns A label wrapping the input, so tapping the label focuses it.
 * @remarks Font size is 16px (`text-base`) on purpose: smaller text makes iOS Safari
 * zoom the page when the field is focused.
 */
export function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="text-xs font-medium tracking-[0.15em] text-muted uppercase">{label}</span>
      <input
        {...input}
        className="mt-2 min-h-12 w-full rounded-2xl border border-stone bg-card px-4 text-base text-ink placeholder:text-muted/60"
      />
      {hint && <span className="mt-2 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
