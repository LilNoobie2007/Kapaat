/**
 * Voice input for the concierge using the browser's Web Speech API (en-IN or hi-IN). Depends
 * on React and the tone type; nothing is sent to any Kapaat or paid service.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToneId } from '../types/profile';

/** One recognised alternative. */
interface SpeechAlternative {
  /** The words heard. */
  transcript: string;
}
/** A recognition result list entry. */
interface SpeechResult {
  /** Number of alternatives. */
  length: number;
  /** Alternative by index. */
  [index: number]: SpeechAlternative | undefined;
}
/** The event delivered when speech is recognised. */
interface SpeechResultEvent {
  /** All results so far. */
  results: { length: number; [index: number]: SpeechResult | undefined };
}
/** The event delivered on a recognition error. */
interface SpeechErrorEvent {
  /** Browser error code, such as `not-allowed` or `no-speech`. */
  error: string;
}
/** Minimal shape of the browser's speech recogniser. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

/**
 * Language to listen in.
 *
 * @param tone - The member's tone.
 * @returns `hi-IN` for Clean Hindi, `en-IN` otherwise (Indian-accented English also catches
 * Romanized Hinglish well).
 */
export function recognitionLanguage(tone: ToneId): 'hi-IN' | 'en-IN' {
  return tone === 'clean_hindi' ? 'hi-IN' : 'en-IN';
}

/**
 * A friendly sentence for a recognition error.
 *
 * @param code - The browser's error code.
 * @param tone - The member's tone.
 * @returns Plain wording with no technical terms.
 */
export function voiceErrorMessage(code: string, tone: ToneId): string {
  const denied = code === 'not-allowed' || code === 'service-not-allowed';
  const quiet = code === 'no-speech' || code === 'aborted';
  if (tone === 'clean_hindi') return denied ? 'माइक्रोफ़ोन की अनुमति दें, या नीचे लिखकर बताएँ।' : quiet ? 'आवाज़ सुनाई नहीं दी। एक बार फिर बोलें।' : 'अभी सुन नहीं पाई। नीचे लिखकर बताएँ।';
  if (tone === 'mumbai_hinglish') return denied ? 'Mic ki permission de do, ya neeche type kar do.' : quiet ? 'Kuch suna nahi. Ek baar aur bolo.' : 'Abhi sun nahi paayi. Neeche type kar do.';
  return denied ? 'Allow the microphone, or type below instead.' : quiet ? 'I did not catch that. Please try once more.' : 'I could not listen just now. Please type below instead.';
}

/** What the Today tab gets from the voice hook. */
export interface VoiceConcierge {
  /** Whether this browser can listen at all (Safari and some browsers cannot). */
  supported: boolean;
  /** True while the microphone is open. */
  listening: boolean;
  /** A friendly message after a failure, or `null`. */
  error: string | null;
  /** Opens the microphone; the heard words go to `onHeard`. */
  start(): void;
  /** Closes the microphone. */
  stop(): void;
}

function constructor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Speech-to-text for the concierge.
 *
 * @param tone - The member's tone, which picks `hi-IN` or `en-IN`.
 * @param onHeard - Called once with the words heard.
 * @returns Controls and state (see {@link VoiceConcierge}).
 * @remarks Single utterance, no interim results. Chrome sends audio to Google's recogniser
 * (browser feature, not a Kapaat API); where it is unavailable the hook reports
 * `supported: false` and the screen keeps the text box. The recogniser is aborted on unmount.
 */
export function useVoiceConcierge(tone: ToneId, onHeard: (text: string) => void): VoiceConcierge {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<Recognition | null>(null);
  const heard = useRef(onHeard);
  heard.current = onHeard;
  const supported = constructor() !== null;

  const start = useCallback(() => {
    const Ctor = constructor();
    if (!Ctor) return;
    active.current?.abort();
    setError(null);
    const rec = new Ctor();
    rec.lang = recognitionLanguage(tone);
    rec.interimResults = false;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript?.trim();
      if (text) heard.current(text);
    };
    rec.onerror = (event) => setError(voiceErrorMessage(event.error, tone));
    rec.onend = () => {
      setListening(false);
      if (active.current === rec) active.current = null;
    };
    try {
      rec.start();
      active.current = rec;
      setListening(true);
    } catch {
      setError(voiceErrorMessage('other', tone));
    }
  }, [tone]);

  const stop = useCallback(() => active.current?.stop(), []);
  useEffect(() => () => active.current?.abort(), []);

  return { supported, listening, error, start, stop };
}
