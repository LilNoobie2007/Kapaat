/**
 * Today tab: the Morning 10-Second Concierge. Greeting, live weather, notification bell,
 * one considered look with swipe-to-shuffle, "Wear This", Style This Piece mode,
 * the multilingual concierge bar, the stylist's note, Repeat Guard, Dust-Off nudge
 * and the flat-lay share button.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ConciergeBar } from '../components/ConciergeBar';
import { CopyrightFooter } from '../components/CopyrightFooter';
import { DustOffCard } from '../components/DustOffCard';
import { EmptyState } from '../components/EmptyState';
import { LookCard } from '../components/LookCard';
import { ViewHeader } from '../components/ViewHeader';
import type { ClosetApi } from '../hooks/useCloset';
import type { WeatherState } from '../hooks/useWeather';
import type { WearLogApi } from '../hooks/useWearLog';
import { replyFor, retentionLabels, type ReplyKind } from '../lib/conciergeCopy';
import { renderFlatLay, shareFlatLay } from '../lib/flatLayExporter';
import { colorFamilyOf } from '../lib/colorFamily';
import { dismiss, findForgottenGems, readDismissed } from '../lib/forgottenGems';
import { haptic } from '../lib/haptics';
import { parseUtterance } from '../lib/hinglishParser';
import { mumbaiDay, mumbaiHour } from '../lib/mumbaiDate';
import { repeatGuard, repeatMessage, SOCIAL_GROUPS } from '../lib/repeatGuard';
import { stylistNote } from '../lib/stylistCopy';
import { daysBetween, rankOutfits, styleThisPiece, type Outfit, type Wish } from '../lib/stylistEngine';
import { callName, conciergeLabels, greeting, layerLine, reasonChips, weatherHeadline } from '../lib/todayCopy';
import { conditionsNow } from '../lib/weather';
import type { Profile } from '../types/profile';
import { categoryLabel, type SocialGroup } from '../types/taxonomy';

/**
 * The morning landing view.
 *
 * @param props - Component props.
 * @param props.profile - The signed-in member.
 * @param props.closet - Closet state.
 * @param props.weather - Live weather state.
 * @param props.wearLog - Wear history and actions.
 * @param props.lockedId - Garment chosen in Style This Piece, or null.
 * @param props.onClearLock - Leaves Style This Piece mode.
 * @param props.onStylePiece - Starts Style This Piece for a garment id.
 * @param props.unreadCount - Unread atelier notifications count.
 * @param props.onOpenNotifications - Opens the Atelier Notes sheet.
 * @returns Greeting, weather pill, look card, actions and the footer.
 */
export function TodayView({
  profile,
  closet,
  weather,
  wearLog,
  lockedId,
  onClearLock,
  onStylePiece,
  unreadCount = 0,
  onOpenNotifications,
}: {
  profile: Profile;
  closet: ClosetApi;
  weather: WeatherState;
  wearLog: WearLogApi;
  lockedId: string | null;
  onClearLock: () => void;
  onStylePiece: (id: string) => void;
  unreadCount?: number;
  onOpenNotifications?: () => void;
}) {
  const tone = profile.tone;
  const labels = conciergeLabels(tone);
  const name = callName(profile.nickname, profile.display_name);
  const now = new Date();
  const today = mumbaiDay(now);
  const dateLine = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(now);
  const conditions = weather.forecast ? conditionsNow(weather.forecast) : null;

  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [wish, setWish] = useState<Wish | null>(null);
  const [reply, setReply] = useState('');
  const [group, setGroup] = useState<SocialGroup | null>(null);
  const [overridden, setOverridden] = useState('');
  const [sharing, setSharing] = useState('');
  const [dismissTick, setDismissTick] = useState(0);
  useEffect(() => setIndex(0), [lockedId]);

  const { garments } = closet;
  const { lastWornBeforeToday } = wearLog;
  const styled = useMemo(() => {
    const input = { garments, lastWorn: lastWornBeforeToday, conditions, today, ...(wish ? { wish } : {}) };
    return lockedId ? styleThisPiece(input, lockedId) : { outfits: rankOutfits(input), anchor: null, anchorInWash: false };
    // `conditions` is rebuilt each render; its three numbers are the real dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garments, lastWornBeforeToday, conditions?.tempC, conditions?.humidity, conditions?.rainChance, today, lockedId, wish]);

  const outfits = styled.outfits;
  const look: Outfit | undefined = outfits[index % Math.max(1, outfits.length)];
  const wornLook = look !== undefined && look.items.every((g) => wearLog.wornToday.has(g.id));
  const loggedOutfitId = wornLook ? wearLog.rows.find((r) => r.outfit_id && look.items.some((g) => g.id === r.garment_id) && r.worn_on === today)?.outfit_id ?? null : null;
  const shownLookId = useRef<string | undefined>(undefined);
  shownLookId.current = look?.id;

  const wishMissed = wish !== null && look !== undefined && !look.notes.includes('wish_match');
  const warning = look && !wornLook ? repeatGuard(wearLog.rows, look.items, group, today) : null;
  const groupLabel = SOCIAL_GROUPS.find((g) => g.id === group)?.label ?? '';
  const warningKey = `${look?.id ?? ''}|${group ?? ''}`;
  const showWarning = warning !== null && overridden !== warningKey;
  const note = useMemo(() => {
    if (!look) return '';
    const idle = new Map<string, number | null>();
    for (const g of [...look.items, ...(look.layer ? [look.layer.garment] : [])]) {
      const last = lastWornBeforeToday.get(g.id);
      idle.set(g.id, last ? daysBetween(last, today) : null);
    }
    return stylistNote({ tone, outfit: look, idleDays: idle });
  }, [look, lastWornBeforeToday, today, tone]);

  const store = (() => {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null;
    }
  })();
  const gem = useMemo(() => {
    const hidden = readDismissed(store, today);
    return findForgottenGems(garments, wearLog.rows, today).find((g) => !hidden.has(g.garment.id)) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garments, wearLog.rows, today, dismissTick]);
  const gemIdeas = useMemo(
    () => (gem ? styleThisPiece({ garments, lastWorn: lastWornBeforeToday, conditions, today }, gem.garment.id).outfits.slice(0, 2) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gem?.garment.id, garments, lastWornBeforeToday, conditions?.tempC, conditions?.humidity, conditions?.rainChance, today],
  );

  const wear = async (): Promise<void> => {
    if (!look || busy) return;
    setBusy(true);
    setMessage('');
    const outcome = await wearLog.wear(look.items.map((g) => g.id), conditions, group);
    setBusy(false);
    if (!outcome.ok) setMessage(outcome.message);
  };
  const undo = async (): Promise<void> => {
    if (!loggedOutfitId || busy) return;
    setBusy(true);
    const outcome = await wearLog.undo(loggedOutfitId);
    setBusy(false);
    if (!outcome.ok) setMessage(outcome.message);
  };
  const shuffle = (): void => {
    haptic(10);
    setMessage('');
    setIndex((i) => (outfits.length > 0 ? (i + 1) % outfits.length : 0));
  };

  const say = (kind: ReplyKind): void => setReply(replyFor(kind, tone));
  const heard = (text: string): void => {
    const intent = parseUtterance(text);
    switch (intent.kind) {
      case 'suggest':
        if (lockedId) onClearLock();
        setWish(intent.wish);
        setIndex(0);
        setReply('');
        break;
      case 'shuffle':
        shuffle();
        say('shuffle');
        break;
      case 'wear':
        if (!look || wornLook) say('worn_already');
        else {
          void wear();
          say('wear');
        }
        break;
      case 'laundry_done': {
        const ids = garments.filter((g) => g.in_wash).map((g) => g.id);
        if (ids.length === 0) say('none_to_wash');
        else {
          void closet.markClean(ids);
          say('washed');
        }
        break;
      }
      case 'style_piece': {
        const match = garments.find(
          (g) =>
            !g.in_wash &&
            (intent.piece.category === undefined || g.category === intent.piece.category) &&
            (intent.piece.color === undefined || colorFamilyOf(g.dominant_hex) === intent.piece.color) &&
            (intent.piece.category !== undefined || intent.piece.color !== undefined),
        );
        if (match) {
          onStylePiece(match.id);
          say('style_piece');
        } else say('no_piece');
        break;
      }
      case 'trip':
        try {
          sessionStorage.setItem('kapaat.tripIntent', JSON.stringify(intent.trip));
        } catch {
          /* The Trips tab simply opens empty. */
        }
        say('trip');
        window.location.hash = '#trips';
        break;
      default:
        say('unknown');
    }
  };
  const retention = retentionLabels(tone);
  const share = async (): Promise<void> => {
    if (!look || sharing) return;
    setSharing(retention.sharing);
    const blob = await renderFlatLay({ items: [...look.items, ...(look.layer ? [look.layer.garment] : [])], day: today, title: retention.posterTitle });
    if (!blob) {
      setSharing('');
      setMessage('That did not go through. Please try again.');
      return;
    }
    const outcome = await shareFlatLay(blob, `kapaat-${today}.png`);
    setSharing(outcome === 'downloaded' ? retention.saved : '');
  };

  const bell = onOpenNotifications ? (
    <button
      type="button"
      data-tour="notification-bell"
      onClick={() => {
        haptic(8);
        onOpenNotifications();
      }}
      aria-label={unreadCount > 0 ? `Atelier Notes, ${unreadCount} unread` : 'Atelier Notes'}
      className="relative grid size-11 place-items-center rounded-full border border-stone bg-card text-ink"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 17H5l1.4-1.4A2 2 0 0 0 7 14.2V10a5 5 0 0 1 10 0v4.2a2 2 0 0 0 .6 1.4L19 17h-4Z" />
        <path d="M9.5 17a2.5 2.5 0 0 0 5 0" />
      </svg>
      {unreadCount > 0 && (
        <span aria-hidden="true" className="absolute top-2 right-2 size-2.5 rounded-full border border-card bg-terracotta" />
      )}
    </button>
  ) : undefined;

  const header = <ViewHeader eyebrow={dateLine} title={greeting(tone, name, mumbaiHour(now))} action={bell} />;
  const pill =
    weather.status === 'ready' && weather.forecast ? (
      <p className="mb-3 inline-flex flex-wrap items-center gap-x-3 rounded-full border border-stone bg-card px-4 py-2 text-sm">
        <span className="font-medium">{Math.round(weather.forecast.now.tempC)}°C</span>
        <span className="text-muted">Humidity {weather.forecast.now.humidity}%</span>
        <span className="text-muted">Rain {weather.forecast.now.rainChance}%</span>
        {weather.stale && <span className="text-xs text-muted">last known</span>}
      </p>
    ) : (
      <p className="mb-3 inline-flex rounded-full border border-stone bg-card px-4 py-2 text-sm text-muted">
        {weather.status === 'loading' ? 'Reading the sky…' : 'Weather is resting'}
      </p>
    );
  const headline = weatherHeadline(tone, name, conditions);

  if (closet.status === 'loading' && garments.length === 0) {
    return (
      <>
        {header}
        <p role="status" className="py-12 text-center font-serif text-xl text-muted">
          Opening your wardrobe…
        </p>
        <CopyrightFooter />
      </>
    );
  }

  let body: React.ReactNode;
  if (garments.length === 0) {
    body = (
      <EmptyState
        icon="today"
        title="Your first look awaits"
        body="Once a few favourite pieces are home in your closet, mornings begin here with one considered outfit."
        action={{ label: 'See your closet', to: 'closet' }}
      />
    );
  } else if (lockedId && styled.anchor === null) {
    body = <Notice title="That piece has moved on" text="It is no longer in your closet." action={<ClearButton label={labels.clear} onClick={onClearLock} />} />;
  } else if (styled.anchorInWash && styled.anchor) {
    body = (
      <Notice
        title={`Your ${categoryLabel(styled.anchor.category)} is in the wash`}
        text="Mark it clean in your closet and it can be styled."
        action={<ClearButton label={labels.clear} onClick={onClearLock} />}
      />
    );
  } else if (!look) {
    const allWash = garments.every((g) => g.in_wash);
    body = (
      <Notice
        title={allWash ? 'Everything is in the wash' : 'A few more pieces, please'}
        text={
          allWash
            ? 'Mark pieces clean in your closet and a look will appear here.'
            : 'A look needs a top and a bottom, or a dress, saree or co-ord set. Add a few more in the Studio.'
        }
        action={lockedId ? <ClearButton label={labels.clear} onClick={onClearLock} /> : <a href={allWash ? '#closet' : '#studio'} className="mt-6 inline-flex min-h-12 items-center rounded-full border border-ink px-7 text-sm font-medium tracking-wide">{allWash ? 'Open your closet' : 'Step into the studio'}</a>}
      />
    );
  } else {
    const chips = reasonChips(tone, look);
    body = (
      <>
        {lockedId && styled.anchor && (
          <div className="mb-4 flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-brass bg-card px-4 text-sm">
            <span>
              Styled around your {categoryLabel(styled.anchor.category)} · {(index % outfits.length) + 1} of {outfits.length}
            </span>
            <button type="button" onClick={onClearLock} className="min-h-11 px-2 font-medium text-brass">
              {labels.clear}
            </button>
          </div>
        )}
        {wish && (
          <div className="mb-4 flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-stone bg-card px-4 text-sm">
            <span>{wishMissed ? replyFor('no_match', tone) : replyFor('suggest', tone)}</span>
            <button type="button" onClick={() => { setWish(null); setReply(''); }} className="min-h-11 px-2 font-medium text-brass">
              {labels.clear}
            </button>
          </div>
        )}
        <LookCard items={look.items} onShuffle={shuffle} canShuffle={outfits.length > 1} />
        {message && (
          <p role="alert" className="mt-4 text-sm text-terracotta">
            {message}
          </p>
        )}
        {!wornLook && (
          <div className="mt-5">
            <p className="text-xs font-medium tracking-[0.18em] text-muted uppercase">{retention.withWhom}</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {SOCIAL_GROUPS.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    aria-pressed={group === g.id}
                    onClick={() => setGroup(group === g.id ? null : g.id)}
                    className={`min-h-11 rounded-full border px-4 text-sm ${group === g.id ? 'border-ink bg-ink text-canvas' : 'border-stone bg-card'}`}
                  >
                    {g.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {showWarning && warning && (
          <p role="alert" className="mt-4 rounded-2xl border border-terracotta bg-card px-4 py-3 text-sm">
            {repeatMessage(warning, groupLabel, tone, warning.garmentId ? categoryLabel(look.items.find((g) => g.id === warning.garmentId)?.category ?? 'shirt') : '')}
          </p>
        )}
        <div className="mt-6 flex gap-3">
          {wornLook ? (
            <div className="flex min-h-12 flex-1 items-center justify-between rounded-full border border-forest px-5 text-sm text-forest">
              <span role="status">{labels.worn}</span>
              {loggedOutfitId && (
                <button type="button" onClick={() => void undo()} disabled={busy} className="min-h-11 px-2 font-medium underline">
                  {labels.undo}
                </button>
              )}
            </div>
          ) : showWarning ? (
            <button type="button" onClick={() => setOverridden(warningKey)} className="min-h-12 flex-1 rounded-full border border-terracotta text-sm font-medium tracking-wide text-terracotta">
              {retention.wearAnyway}
            </button>
          ) : (
            <button type="button" onClick={() => void wear()} disabled={busy} className="min-h-12 flex-1 rounded-full bg-ink text-sm font-medium tracking-wide text-canvas disabled:opacity-60">
              {labels.wear}
            </button>
          )}
          {outfits.length > 1 && (
            <button type="button" onClick={shuffle} className="min-h-12 rounded-full border border-ink px-6 text-sm font-medium tracking-wide">
              {labels.shuffle}
            </button>
          )}
        </div>
        {chips.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2">
            {chips.map((chip) => (
              <li key={chip} className="rounded-full border border-stone bg-card px-3 py-1 text-xs tracking-wide text-muted">
                {chip}
              </li>
            ))}
          </ul>
        )}
        {look.layer && (
          <p className="mt-4 font-serif text-lg italic">{layerLine(tone, { category: look.layer.garment.category, reason: look.layer.reason })}</p>
        )}
        {note && <p data-testid="stylist-note" className="mt-4 text-sm leading-relaxed text-muted">{note}</p>}
        <button type="button" onClick={() => void share()} disabled={sharing !== ''} className="mt-5 min-h-11 text-sm font-medium underline underline-offset-4 disabled:opacity-60">
          {sharing || retention.share}
        </button>
      </>
    );
  }

  return (
    <>
      {header}
      <div data-tour="today-weather">
        {pill}
        {headline && <p className="mb-6 font-serif text-xl leading-snug italic">{headline}</p>}
        {garments.length > 0 && <ConciergeBar tone={tone} reply={reply} onSubmit={heard} />}
      </div>
      {body}
      {gem && !lockedId && !wish && (
        <div className="mt-8">
          <DustOffCard
            gem={gem}
            ideas={gemIdeas}
            tone={tone}
            onStyle={() => onStylePiece(gem.garment.id)}
            onDismiss={() => {
              dismiss(store, gem.garment.id, today);
              setDismissTick((n) => n + 1);
            }}
          />
        </div>
      )}
      <CopyrightFooter />
    </>
  );
}

/** A quiet notice card with an optional action. */
function Notice({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-stone bg-card px-8 py-12 text-center">
      <h2 className="font-serif text-2xl">{title}</h2>
      <p className="mx-auto mt-3 max-w-xs text-sm text-muted">{text}</p>
      {action}
    </section>
  );
}

/** Button that leaves Style This Piece mode. */
function ClearButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-6 min-h-12 rounded-full border border-ink px-7 text-sm font-medium tracking-wide">
      {label}
    </button>
  );
}