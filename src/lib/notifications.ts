/**
 * Supabase-backed notifications and Web Push subscription helpers.
 * Generates 15-day non-repeating editorial notes in English, Hinglish or Hindi
 * without exposing any internal schedules or timings to members.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { TabId } from '../types/navigation';
import type { ToneId } from '../types/profile';
import type { Conditions } from './weather';
import { supabase } from './supabase';

/** Category of an atelier notification. */
export type NotificationKind = 'daily_look' | 'monsoon' | 'laundry' | 'dust_off';

/** One stored notification row from Supabase. */
export interface AtelierNotification {
  /** Primary key. */
  id: string;
  /** Notification category. */
  kind: NotificationKind;
  /** Editorial headline. */
  title: string;
  /** Supporting message. */
  body: string;
  /** Tab to open when tapped. */
  target_tab: TabId;
  /** Deduplication key per member. */
  dedupe_key: string;
  /** Timestamp when read, or null while unread. */
  read_at: string | null;
  /** Creation timestamp. */
  created_at: string;
}

/** Input used to evaluate contextual daily notifications for a member. */
export interface NotificationContext {
  /** Signed-in member id. */
  userId: string;
  /** Member language tone. */
  tone: ToneId;
  /** Current IST calendar date (`YYYY-MM-DD`). */
  day: string;
  /** Current weather conditions, if available. */
  conditions: Conditions | null;
  /** Number of pieces currently in the wash. */
  inWashCount: number;
  /** Label of a forgotten gem (30+ days unworn), or null. */
  forgottenPieceLabel: string | null;
  /** Total garments in the closet. */
  garmentCount: number;
}

const DAILY_POOL: Record<ToneId, ReadonlyArray<readonly [string, string]>> = {
  editorial_en: [
    ['Your look is pressed and ready', 'One considered outfit is waiting in your atelier.'],
    ['Dressing made effortless', 'Today’s pairing is already balanced for the weather outside.'],
    ['Step in for a fresh look', 'Your wardrobe has a crisp pairing lined up for you.'],
    ['A quieter way to get dressed', 'A fresh combination from your own rail is set aside.'],
    ['Your wardrobe has spoken', 'We paired pieces you have not worn together in a while.'],
    ['Curated from your own rail', 'One weather-smart outfit is waiting inside Today.'],
    ['Fresh colours, zero guesswork', 'Your atelier balanced tones and fabrics for the day ahead.'],
    ['Ready when you are', 'A tailored pairing from your closet is set aside for you.'],
    ['An easy choice awaits', 'Open Today to see what pairs best with the sky outside.'],
    ['Styled with your climate in mind', 'Breathable picks from your own rail are lined up.'],
    ['Something fresh from your closet', 'Tap in to view your latest curated look.'],
    ['Consider your outfit sorted', 'Your personal atelier picked a clean, balanced look.'],
    ['Built from what you already love', 'A fresh outfit idea is waiting in Today.'],
    ['Effortless colour harmony', 'Check Today for a balanced, ready-to-wear pairing.'],
    ['Your private lookbook is open', 'A fresh outfit pairing is ready whenever you need it.'],
  ],
  mumbai_hinglish: [
    ['Aaj ka look ready hai', 'Weather ke hisaab se ek mast pairing nikal ke rakha hai.'],
    ['Wardrobe sorted hai boss', 'Dekho aaj kya sabse best lagega.'],
    ['Zero confusion, fresh look', 'Tumhare closet se ek naya combo ready kiya hai.'],
    ['Kapde sochne ki tension mat lo', 'Kapaat mein aaj ka look set hai.'],
    ['Naya pairing try karo', 'Aaj ke liye ek fresh aur breathable combo ready hai.'],
    ['Closet se fresh pick', 'Bahar ke mausam ke hisaab se look curate kar diya hai.'],
    ['Ek tap mein outfit final', 'Today tab mein naya look wait kar raha hai.'],
    ['Style on point rakho', 'Aaj ka colour-matched combo ready hai.'],
    ['Aaj kuch alag pehno', 'Kapaat ne ek badhiya combination chuna hai.'],
    ['Ready to roll?', 'Tumhara look Kapaat mein intezaar kar raha hai.'],
    ['Simple, sharp, sorted', 'Aaj ka outfit bina dimaag lagaye ready hai.'],
    ['Mausam ke hisaab se perfect', 'Open karo aur apna curated look dekho.'],
    ['Apne closet ka best combo', 'Aaj ke liye ek crisp look set hai.'],
    ['Smart styling ready hai', 'Ek nazar daalo aaj ke curated outfit par.'],
    ['Atelier khul gaya hai', 'Aaj ka look ready hai, bas tap karo.'],
  ],
  clean_hindi: [
    ['आज का लुक तैयार है', 'मौसम के अनुसार आपका नया परिधान चुन लिया गया है।'],
    ['तैयार होना अब आसान है', 'आपके वॉर्डरोब से एक नया संयोजन तैयार है।'],
    ['नया संयोजन तैयार है', 'आज का संतुलित लुक टुडे टैब में देखें।'],
    ['बिना उलझन, सही चुनाव', 'आज के मौसम के लिए उपयुक्त कपड़े चुन लिए गए हैं।'],
    ['आपके संग्रह से ताज़ा पसंद', 'आज का लुक देखने के लिए टुडे टैब खोलें।'],
    ['रंगों का सुंदर संतुलन', 'आज के लिए एक सलीकेदार लुक तैयार किया गया है।'],
    ['मौसम के अनुकूल स्टाइल', 'आरामदायक और सजे हुए लुक के लिए टैप करें।'],
    ['आपका निजी एटेलियर तैयार है', 'आज क्या पहनें, इसका जवाब अंदर तैयार है।'],
    ['कुछ नया आज़माएं', 'आपके क्लॉज़ेट से एक ताज़ा जोड़ी तैयार की गई है।'],
    ['संतुलित और सहज लुक', 'आज का चुना हुआ परिधान देखने के लिए खोलें।'],
    ['हर दिन कुछ खास', 'आपका लुक कपाट में तैयार है।'],
    ['कम समय में बेहतर स्टाइल', 'आज के लिए सटीक संयोजन तैयार रखा है।'],
    ['पसंदीदा कपड़ों से नया अंदाज़', 'टुडे टैब में अपना लुक देखें।'],
    ['आत्मविश्वास के साथ शुरुआत', 'आज का सधा हुआ लुक तैयार है।'],
    ['ताज़ा रंग और सही कपड़ा', 'आज का परिधान सुझाव तैयार है।'],
  ],
};

function dbClient(): SupabaseClient | null {
  return supabase as unknown as SupabaseClient | null;
}

/**
 * Picks a deterministic 15-day non-repeating daily note for the given calendar day and tone.
 *
 * @param day - Calendar date (`YYYY-MM-DD`).
 * @param tone - Member language tone.
 * @returns Title and body pair.
 */
export function pickDailyCopy(day: string, tone: ToneId): { title: string; body: string } {
  const pool = DAILY_POOL[tone];
  const ms = Date.parse(`${day}T00:00:00Z`);
  const idx = Number.isFinite(ms) ? Math.abs(Math.floor(ms / 86_400_000)) % pool.length : 0;
  const entry = pool[idx] ?? pool[0]!;
  return { title: entry[0], body: entry[1] };
}

function rainCopy(tone: ToneId, rainChance: number): { title: string; body: string } {
  if (tone === 'mumbai_hinglish') {
    return {
      title: 'Baarish ka alert — Monsoon Guard on',
      body: `Aaj ${rainChance}% rain chance hai. Safe fabrics aur footwear filter kar diye hain.`,
    };
  }
  if (tone === 'clean_hindi') {
    return {
      title: 'बारिश की संभावना — मॉनसून गार्ड सक्रिय',
      body: `आज ${rainChance}% बारिश के आसार हैं। सुरक्षित कपड़े और फुटवियर प्राथमिकता में रखे गए हैं।`,
    };
  }
  return {
    title: 'Monsoon Guard is active',
    body: `Rain looks likely (${rainChance}%). Delicate hems and suede are being held back.`,
  };
}

function laundryCopy(tone: ToneId, count: number): { title: string; body: string } {
  if (tone === 'mumbai_hinglish') {
    return {
      title: `${count} pieces wash mein pade hain`,
      body: 'Kapde dhul gaye ho toh Closet mein "Laundry done" tap karke wapas rotation mein lao.',
    };
  }
  if (tone === 'clean_hindi') {
    return {
      title: `${count} कपड़े धुलाई में हैं`,
      body: 'साफ़ हो जाने पर क्लॉज़ेट में "Laundry done" दबाकर उन्हें फिर से शामिल करें।',
    };
  }
  return {
    title: `${count} pieces resting in the wash`,
    body: 'Tap "Laundry done" in your Closet once they are fresh to bring them back into rotation.',
  };
}

function dustOffCopy(tone: ToneId, piece: string): { title: string; body: string } {
  if (tone === 'mumbai_hinglish') {
    return {
      title: `Apne ${piece} ko miss kar rahe ho?`,
      body: 'Kaafi time se yeh piece pehna nahi gaya. Aaj iske around ek fresh look try karo.',
    };
  }
  if (tone === 'clean_hindi') {
    return {
      title: `आपका ${piece} लंबे समय से प्रतीक्षा में है`,
      body: 'काफ़ी समय से यह नहीं पहना गया। आज इसके साथ नया संयोजन आज़माएं।',
    };
  }
  return {
    title: `Time to revisit your ${piece}`,
    body: 'It has been resting quietly in your rail. Tap Today to style a fresh look around it.',
  };
}

/**
 * Loads the member's recent atelier notifications from Supabase.
 *
 * @param userId - Signed-in member id.
 * @returns List of notifications, newest first.
 */
export async function fetchNotifications(userId: string): Promise<AtelierNotification[]> {
  const db = dbClient();
  if (!db) return [];
  const { data, error } = await db
    .from('notifications')
    .select('id,kind,title,body,target_tab,dedupe_key,read_at,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(25);
  if (error || !Array.isArray(data)) return [];
  return data as AtelierNotification[];
}

/**
 * Evaluates today's contextual atelier notes and upserts any missing rows in Supabase.
 *
 * @param ctx - Current wardrobe, weather and profile context.
 * @returns Updated list of notifications after syncing.
 */
export async function syncContextualNotifications(ctx: NotificationContext): Promise<AtelierNotification[]> {
  const db = dbClient();
  if (!db) return [];

  const drafts: Array<{
    user_id: string;
    kind: NotificationKind;
    title: string;
    body: string;
    target_tab: TabId;
    dedupe_key: string;
  }> = [];

  if (ctx.garmentCount > 0) {
    const daily = pickDailyCopy(ctx.day, ctx.tone);
    drafts.push({
      user_id: ctx.userId,
      kind: 'daily_look',
      title: daily.title,
      body: daily.body,
      target_tab: 'today',
      dedupe_key: `daily:${ctx.day}`,
    });
  }

  if (ctx.conditions && ctx.conditions.rainChance >= 55) {
    const rain = rainCopy(ctx.tone, ctx.conditions.rainChance);
    drafts.push({
      user_id: ctx.userId,
      kind: 'monsoon',
      title: rain.title,
      body: rain.body,
      target_tab: 'today',
      dedupe_key: `monsoon:${ctx.day}`,
    });
  }

  if (ctx.inWashCount >= 3) {
    const wash = laundryCopy(ctx.tone, ctx.inWashCount);
    drafts.push({
      user_id: ctx.userId,
      kind: 'laundry',
      title: wash.title,
      body: wash.body,
      target_tab: 'closet',
      dedupe_key: `laundry:${ctx.day}`,
    });
  }

  if (ctx.forgottenPieceLabel) {
    const gem = dustOffCopy(ctx.tone, ctx.forgottenPieceLabel);
    drafts.push({
      user_id: ctx.userId,
      kind: 'dust_off',
      title: gem.title,
      body: gem.body,
      target_tab: 'today',
      dedupe_key: `dust_off:${ctx.day}`,
    });
  }

  if (drafts.length > 0) {
    await db
      .from('notifications')
      .upsert(drafts, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });
  }

  return fetchNotifications(ctx.userId);
}

/**
 * Marks a single notification as read in Supabase.
 *
 * @param id - Notification id.
 * @returns Resolves once the read timestamp is saved.
 */
export async function markNotificationRead(id: string): Promise<void> {
  const db = dbClient();
  if (!db) return;
  await db.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
}

/**
 * Marks all unread notifications for the member as read in Supabase.
 *
 * @param userId - Signed-in member id.
 * @returns Resolves once all unread rows are updated.
 */
export async function markAllNotificationsRead(userId: string): Promise<void> {
  const db = dbClient();
  if (!db) return;
  await db
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);
}

/** Decodes a URL-safe base64 VAPID public key into an ArrayBuffer. */
function urlBase64ToArrayBuffer(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
  return buffer;
}

/**
 * Registers this device's Web Push subscription and persists it to Supabase.
 *
 * @param userId - Signed-in member id.
 * @returns True when a push subscription is active and stored.
 * @remarks Requires `VITE_VAPID_PUBLIC_KEY` in `.env` / Vercel environment variables.
 */
/** Compares two ArrayBuffers byte-for-byte to detect a rotated VAPID key. */

function sameServerKey(existing: ArrayBuffer | null, expected: ArrayBuffer): boolean {
  if (!existing) return false;
  const a = new Uint8Array(existing);
  const b = new Uint8Array(expected);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * ...keep your existing subscribeWebPush description here...
 * @param userId - Signed-in member id.
 * @returns True when a push subscription is active and stored.
 * @remarks Requires `VITE_VAPID_PUBLIC_KEY` in `.env` / Vercel environment variables.
 */
export async function subscribeWebPush(userId: string): Promise<boolean> {
  const db = dbClient();
  const vapidKey = ((import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? '').trim();
  if (
    !db ||
    !vapidKey ||
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return false;
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    const appKey = urlBase64ToArrayBuffer(vapidKey);
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && !sameServerKey(subscription.options.applicationServerKey, appKey)) {
      await subscription.unsubscribe().catch(() => undefined);
      subscription = null;
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appKey,
      });
    }
    const json = subscription.toJSON();
    const endpoint = json.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (!endpoint || !p256dh || !auth) return false;

    const { error } = await db.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint,
        p256dh,
        auth,
        user_agent: navigator.userAgent.slice(0, 200),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,endpoint' },
    );
    return !error;
  } catch {
    return false;
  }
}