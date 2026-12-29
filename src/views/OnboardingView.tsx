/**
 * Three-step invite-only onboarding: Invitation, Name, Language & Tone. Also hosts
 * the returning-member sign-in. Depends on the auth helpers, input helpers, tone
 * list and shared form components.
 */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Field } from '../components/Field';
import {
  requestSigninCode,
  requestSignupCode,
  saveProfile,
  verifyEmailCode,
} from '../lib/auth';
import { isValidEmail, isValidOtp, looksLikeInviteCode } from '../lib/inviteCode';
import { TONES, type Profile, type ToneId } from '../types/profile';

const BUTTON =
  'mt-6 min-h-12 w-full rounded-full bg-ink text-sm font-medium tracking-wide text-canvas disabled:opacity-50';
const SECONDARY_BUTTON =
  'mt-3 min-h-11 w-full rounded-full border border-stone bg-card text-sm font-medium tracking-wide text-ink disabled:opacity-50';
const LINK = 'mt-4 min-h-12 w-full text-sm text-muted underline underline-offset-4';
const RESEND_SECONDS = 30;

/** Pulls a 6-to-8 digit code out of pasted text (e.g. a full email subject line). */
function extractOtpFromText(raw: string): string {
  const match = /\b(\d{6,8})\b/.exec(raw);
  return match?.[1] ?? raw;
}

/**
 * Shared frame: progress bars, serif title, intro and body.
 *
 * @param props - Component props.
 * @param props.step - Current step, 1 to 3, or 0 for the returning-member screen.
 * @param props.title - Serif heading.
 * @param props.intro - Short line under the heading.
 * @param props.children - The step's form.
 * @returns The padded page frame.
 */
function Frame({
  step,
  title,
  intro,
  children,
}: {
  step: 0 | 1 | 2 | 3;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto min-h-dvh max-w-lg px-6 pt-[calc(env(safe-area-inset-top)+2.5rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      {step > 0 && (
        <>
          <div className="flex gap-2" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span key={n} className={`h-px flex-1 ${n <= step ? 'bg-terracotta' : 'bg-stone'}`} />
            ))}
          </div>
          <p className="mt-4 text-xs font-medium tracking-[0.2em] text-muted uppercase">Step {step} of 3</p>
        </>
      )}
      <h1 className="mt-3 font-serif text-4xl font-medium tracking-wide">{title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">{intro}</p>
      <div className="mt-8">{children}</div>
    </main>
  );
}

/**
 * Inline error line announced to screen readers.
 *
 * @param props - Component props.
 * @param props.message - Friendly text, or empty for nothing.
 * @returns A paragraph, or nothing.
 */
function ErrorLine({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="mt-4 text-sm text-terracotta">
      {message}
    </p>
  ) : null;
}

/**
 * Step 1 (and returning sign-in): invitation or email, then the emailed code.
 *
 * @returns The authentication form.
 * @remarks Two modes (`join`, `return`) and two phases (`details`, `code`). Once the
 * code is verified the session hook flips the app to step 2 on its own.
 */
function InvitationStep() {
  const [mode, setMode] = useState<'join' | 'return'>('join');
  const [phase, setPhase] = useState<'details' | 'code'>('details');
  const [invite, setInvite] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const joining = mode === 'join';

  useEffect(() => {
    if (phase !== 'code' || cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((seconds) => (seconds > 1 ? seconds - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, cooldown]);

  const send = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (joining && !looksLikeInviteCode(invite)) return setError('Please enter your invitation code.');
    if (!isValidEmail(email)) return setError('Please enter a valid email address.');
    setBusy(true);
    setError('');
    setNotice('');
    const result = joining ? await requestSignupCode(email, invite) : await requestSigninCode(email);
    setBusy(false);
    if (result.ok) {
      setPhase('code');
      setCooldown(RESEND_SECONDS);
    } else {
      setError(result.message);
    }
  };

  const resend = async (): Promise<void> => {
    if (busy || cooldown > 0) return;
    setBusy(true);
    setError('');
    setNotice('');
    const result = joining ? await requestSignupCode(email, invite) : await requestSigninCode(email);
    setBusy(false);
    if (result.ok) {
      setCooldown(RESEND_SECONDS);
      setNotice('A fresh code is on its way.');
    } else {
      setError(result.message);
    }
  };

  const submitCode = async (rawCode: string): Promise<void> => {
    if (!isValidOtp(rawCode)) return setError('Please enter the code from your email.');
    setBusy(true);
    setError('');
    setNotice('');
    const result = await verifyEmailCode(email, rawCode);
    // On success the session hook takes over, so there is nothing more to do here.
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
    }
  };

  const verify = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    await submitCode(code);
  };

  const pasteFromClipboard = async (): Promise<void> => {
    setError('');
    setNotice('');
    if (!navigator.clipboard?.readText) {
      setError('Tap the code box and paste directly from your keyboard.');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      const extracted = extractOtpFromText(text).trim();
      if (!extracted) {
        setError('Your clipboard looks empty. Copy the 6-digit code from your email first.');
        return;
      }
      setCode(extracted);
      if (isValidOtp(extracted)) {
        await submitCode(extracted);
      }
    } catch {
      setError('Clipboard access was blocked — tap the code box and paste directly.');
    }
  };

  if (phase === 'code') {
    return (
      <Frame
        step={joining ? 1 : 0}
        title="Check your email"
        intro={`We sent a 6-digit code to ${email.trim()}. Enter or paste it below to step inside.`}
      >
        <form onSubmit={verify} noValidate>
          <Field
            label="Your code"
            value={code}
            onChange={(e) => setCode(extractOtpFromText(e.target.value))}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={10}
            autoFocus
          />
          <button
            type="button"
            className={SECONDARY_BUTTON}
            onClick={() => void pasteFromClipboard()}
            disabled={busy}
          >
            Paste code from clipboard
          </button>
          {notice && (
            <p role="status" className="mt-4 text-sm text-forest">
              {notice}
            </p>
          )}
          <ErrorLine message={error} />
          <button className={BUTTON} disabled={busy}>
            {busy ? 'One moment…' : 'Enter the atelier'}
          </button>
        </form>
        <button
          type="button"
          className={LINK}
          disabled={busy || cooldown > 0}
          onClick={() => void resend()}
        >
          {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
        </button>
        <button
          type="button"
          className={LINK.replace('mt-4', 'mt-1')}
          onClick={() => {
            setPhase('details');
            setCode('');
            setError('');
            setNotice('');
            setCooldown(0);
          }}
        >
          Use a different email
        </button>
      </Frame>
    );
  }

  return (
    <Frame
      step={joining ? 1 : 0}
      title={joining ? 'By invitation' : 'Welcome back'}
      intro={
        joining
          ? 'Kapaat is a private atelier. Enter the code you were given and the email you would like to use.'
          : 'Enter your email and we will send you a code.'
      }
    >
      <form onSubmit={send} noValidate className="space-y-5">
        {joining && (
          <Field
            label="Invitation code"
            value={invite}
            onChange={(e) => setInvite(e.target.value)}
            placeholder="KPT-XXXXX-XXXXX"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
          />
        )}
        <Field
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          inputMode="email"
        />
        <ErrorLine message={error} />
        <button className={BUTTON.replace('mt-6', 'mt-1')} disabled={busy}>
          {busy ? 'One moment…' : 'Send my code'}
        </button>
      </form>
      <button
        type="button"
        className={LINK}
        onClick={() => {
          setMode(joining ? 'return' : 'join');
          setError('');
        }}
      >
        {joining ? 'Already a member? Sign in' : 'Have an invitation? Join'}
      </button>
    </Frame>
  );
}

/**
 * Step 2: name and nickname.
 *
 * @param props - Component props.
 * @param props.profile - The member's profile row.
 * @param props.onSaved - Called with the saved profile; moves on to step 3.
 * @returns The name form.
 * @remarks The nickname is optional and defaults to the first word of the name, since
 * the concierge greets people by it ("Arey Asha, ...").
 */
function NameStep({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const [name, setName] = useState(profile.display_name ?? '');
  const [nickname, setNickname] = useState(profile.nickname ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const full = name.trim();
    if (!full) return setError('Please tell us your name.');
    setBusy(true);
    setError('');
    const result = await saveProfile(profile.id, {
      display_name: full.slice(0, 60),
      nickname: (nickname.trim() || full.split(/\s+/)[0] || full).slice(0, 30),
    });
    setBusy(false);
    if (result.ok) onSaved(result.value);
    else setError(result.message);
  };

  return (
    <Frame step={2} title="Introduce yourself" intro="So your stylist knows exactly who they are dressing.">
      <form onSubmit={submit} noValidate className="space-y-5">
        <Field
          label="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          maxLength={60}
          autoFocus
        />
        <Field
          label="What should we call you?"
          hint="Optional. We will use your first name if you leave this blank."
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={30}
        />
        <ErrorLine message={error} />
        <button className={BUTTON.replace('mt-6', 'mt-1')} disabled={busy}>
          {busy ? 'One moment…' : 'Continue'}
        </button>
      </form>
    </Frame>
  );
}

/**
 * Step 3: preferred language and tone, which completes onboarding.
 *
 * @param props - Component props.
 * @param props.profile - The member's profile row.
 * @param props.onSaved - Called with the saved profile; this opens the atelier.
 * @returns Three tone cards and a Begin button.
 * @remarks Saving stamps `onboarded_at`, which is what releases the main app.
 */
function ToneStep({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const [tone, setTone] = useState<ToneId>(profile.tone);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const name = profile.nickname ?? profile.display_name ?? 'friend';

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const result = await saveProfile(profile.id, { tone, onboarded_at: new Date().toISOString() });
    setBusy(false);
    if (result.ok) onSaved(result.value);
    else setError(result.message);
  };

  return (
    <Frame step={3} title="How shall we speak?" intro="Choose the voice your stylist will use. You can change it any time.">
      <form onSubmit={submit}>
        <fieldset className="space-y-3">
          <legend className="sr-only">Language and tone</legend>
          {TONES.map((option) => (
            <label
              key={option.id}
              className={`block rounded-3xl border bg-card p-5 ${tone === option.id ? 'border-terracotta' : 'border-stone'}`}
            >
              <input
                type="radio"
                name="tone"
                className="sr-only"
                checked={tone === option.id}
                onChange={() => setTone(option.id)}
              />
              <span className="block font-serif text-xl tracking-wide">{option.label}</span>
              <span className="block text-xs text-muted">{option.hint}</span>
              <span className="mt-3 block text-sm leading-relaxed italic">{option.sample(name)}</span>
            </label>
          ))}
        </fieldset>
        <ErrorLine message={error} />
        <button className={BUTTON} disabled={busy}>
          {busy ? 'One moment…' : 'Begin'}
        </button>
      </form>
    </Frame>
  );
}

/**
 * Onboarding entry point.
 *
 * @param props - Component props.
 * @param props.profile - The signed-in member's profile, or `null` when signed out.
 * @param props.onProfile - Called whenever a step saves the profile.
 * @returns Step 1 when signed out, otherwise step 2 then step 3.
 * @remarks The step is derived rather than stored: no profile means step 1, and a
 * member who quits mid-way resumes at step 2 after signing in again.
 */
export function OnboardingView({
  profile,
  onProfile,
}: {
  profile: Profile | null;
  onProfile: (profile: Profile) => void;
}) {
  const [nameDone, setNameDone] = useState(false);
  if (!profile) return <InvitationStep />;
  if (!nameDone) {
    return (
      <NameStep
        profile={profile}
        onSaved={(saved) => {
          onProfile(saved);
          setNameDone(true);
        }}
      />
    );
  }
  return <ToneStep profile={profile} onSaved={onProfile} />;
}