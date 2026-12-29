/**
 * The concierge's text box, microphone and quick chips. Depends on the voice hook, quick-chip
 * parser and concierge copy; it only reports what the member said, the Today tab acts on it.
 */
import { useState, type FormEvent } from 'react';
import { useVoiceConcierge } from '../hooks/useVoiceConcierge';
import { barLabels } from '../lib/conciergeCopy';
import { quickChips } from '../lib/hinglishParser';
import type { ToneId } from '../types/profile';

/**
 * Concierge input.
 *
 * @param props - Component props.
 * @param props.tone - The member's tone (language of chips, labels and listening).
 * @param props.reply - The last reply line to show, or empty.
 * @param props.onSubmit - Called with typed, spoken or chip text.
 * @returns A text field with a microphone (when the browser can listen) and five chips.
 * @remarks Spoken words are sent straight on, exactly like typed ones. A chip's label is
 * itself parseable, so tapping it behaves like typing it.
 */
export function ConciergeBar({ tone, reply, onSubmit }: { tone: ToneId; reply: string; onSubmit: (text: string) => void }) {
  const labels = barLabels(tone);
  const [text, setText] = useState('');
  const voice = useVoiceConcierge(tone, (heard) => onSubmit(heard));

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    onSubmit(value);
    setText('');
  };

  return (
    <section aria-label="Concierge" className="mb-6">
      <form onSubmit={submit} className="flex items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={labels.placeholder}
          aria-label={labels.placeholder}
          enterKeyHint="send"
          className="min-h-12 min-w-0 flex-1 rounded-full border border-stone bg-card px-5 text-base outline-none focus:border-ink"
        />
        {voice.supported && (
          <button
            type="button"
            onClick={voice.listening ? voice.stop : voice.start}
            aria-label={labels.listen}
            aria-pressed={voice.listening}
            className={`grid size-12 shrink-0 place-items-center rounded-full border ${voice.listening ? 'border-terracotta text-terracotta' : 'border-ink'}`}
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
            </svg>
          </button>
        )}
        <button type="submit" aria-label={labels.send} className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-canvas">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>
      {voice.listening && (
        <p role="status" className="mt-2 text-sm text-terracotta">
          {labels.listening}
        </p>
      )}
      {voice.error && (
        <p role="alert" className="mt-2 text-sm text-terracotta">
          {voice.error}
        </p>
      )}
      <ul className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {quickChips(tone).map((chip) => (
          <li key={chip.id} className="shrink-0">
            <button type="button" onClick={() => onSubmit(chip.label)} className="min-h-11 rounded-full border border-stone bg-card px-4 text-sm whitespace-nowrap">
              {chip.label}
            </button>
          </li>
        ))}
      </ul>
      {reply && (
        <p role="status" className="mt-3 font-serif text-lg italic">
          {reply}
        </p>
      )}
    </section>
  );
}