/**
 * Dispatches Kapaat's daily look and rain alerts via Web Push and records them in
 * Supabase `public.notifications`. Executed on GitHub Actions using repository secrets.
 */
import * as webpushModule from 'web-push';

const webpush = webpushModule.default ?? webpushModule;

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const VAPID_PUBLIC = (process.env.VAPID_PUBLIC_KEY || '').trim();
const VAPID_PRIVATE = (process.env.VAPID_PRIVATE_KEY || '').trim();
const VAPID_SUBJECT = (process.env.VAPID_SUBJECT || 'mailto:makwanakevin25@gmail.com').trim();

if (!SUPABASE_URL || !SERVICE_KEY || !VAPID_PUBLIC || !VAPID_PRIVATE) {
  console.error('Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, or VAPID_PRIVATE_KEY.');
  process.exit(1);
}

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

const DAILY_COPY = {
  editorial_en: [
    ['Your look is pressed and ready', 'One considered outfit is waiting in your atelier.'],
    ['Dressing made effortless', 'Today’s pairing is already balanced for the weather outside.'],
    ['Step in for a fresh look', 'Your wardrobe has a crisp pairing lined up for you.'],
    ['A quieter way to get dressed', 'Open Kapaat for a fresh combination from your own closet.'],
    ['Your wardrobe has spoken', 'We pulled a fresh pairing you have not worn in a while.'],
    ['Curated from your own rail', 'One weather-smart outfit is waiting inside.'],
    ['Fresh colours, zero guesswork', 'Your atelier matched tones and fabrics for the day ahead.'],
    ['Ready when you are', 'A tailored pairing from your closet is set aside for you.'],
    ['An easy choice awaits', 'Open Today to see what pairs best with the sky outside.'],
    ['Styled with your climate in mind', 'Breathable picks from your own rail are lined up.'],
    ['Something fresh from your closet', 'Tap in to view your latest curated look.'],
    ['Consider your outfit sorted', 'Your personal atelier picked a clean, balanced look.'],
    ['Built from what you already love', 'A fresh look is waiting in Today.'],
    ['Effortless colour harmony', 'Open Kapaat to check today’s balanced pairing.'],
    ['Your private lookbook is open', 'A fresh outfit idea is ready whenever you need it.'],
  ],
  mumbai_hinglish: [
    ['Aaj ka look ready hai', 'Weather ke hisaab se ek mast pairing nikal ke rakha hai.'],
    ['Wardrobe sorted hai boss', 'Open karo aur dekho aaj kya sabse best lagega.'],
    ['Zero confusion, fresh look', 'Tumhare closet se ek naya combo ready kiya hai.'],
    ['Kapde sochne ki tension mat lo', 'Kapaat mein aaj ka look set hai.'],
    ['Naya pairing try karo', 'Aaj ke liye ek fresh aur breathable combo ready hai.'],
    ['Closet se fresh pick', 'Bahar ke mausam ke hisaab se look curate kar diya hai.'],
    ['Ek tap mein outfit final', 'Today tab mein naya look wait kar raha hai.'],
    ['Style on point rakho', 'Aaj ka colour-matched combo ready hai.'],
    ['Aaj kuch alag pehno', 'Kapaat ne ek badhiya combination chuna hai.'],
    ['Ready to roll?', 'Tumhara daily look Kapaat mein intezaar kar raha hai.'],
    ['Simple, sharp, sorted', 'Aaj ka outfit bina dimaag lagaye ready hai.'],
    ['Mausam ke hisaab se perfect', 'Open karo aur apna curated look dekho.'],
    ['Apne closet ka best combo', 'Aaj ke liye ek crisp look set hai.'],
    ['Smart styling ready hai', 'Ek nazar daalo aaj ke curated outfit par.'],
    ['Atelier khul gaya hai', 'Aaj ka look ready hai, bas tap karo.'],
  ],
  clean_hindi: [
    ['आज का लुक तैयार है', 'मौसम के अनुसार आपका नया परिधान चुन लिया गया है।'],
    ['तैयार होना अब आसान है', 'आपके वॉर्डरोब से एक नया संयोजन तैयार है।'],
    ['नया संयोजन आपका इंतज़ार कर रहा है', 'कपाट खोलें और आज का संतुलित लुक देखें।'],
    ['बिना उलझन, सही चुनाव', 'आज के मौसम के लिए उपयुक्त कपड़े चुन लिए गए हैं।'],
    ['आपके अपने संग्रह से ताज़ा पसंद', 'आज का लुक देखने के लिए कपाट खोलें।'],
    ['रंगों का सुंदर संतुलन', 'आज के लिए एक सलीकेदार लुक तैयार किया गया है।'],
    ['मौसम के अनुकूल स्टाइल', 'आरामदायक और सजे हुए लुक के लिए टैप करें।'],
    ['आपका निजी एटेलियर तैयार है', 'आज क्या पहनें, इसका जवाब अंदर तैयार है।'],
    ['कुछ नया आज़माएं', 'आपके क्लॉज़ेट से एक ताज़ा जोड़ी तैयार की गई है।'],
    ['संतुलित और सहज लुक', 'आज का चुना हुआ परिधान देखने के लिए खोलें।'],
    ['हर दिन कुछ खास', 'आपका दैनिक लुक कपाट में तैयार है।'],
    ['कम समय में बेहतर स्टाइल', 'आज के लिए सटीक संयोजन तैयार रखा है।'],
    ['आपके पसंदीदा कपड़ों से नया अंदाज़', 'टुडे टैब में अपना लुक देखें।'],
    ['आत्मविश्वास के साथ शुरुआत', 'आज का सधा हुआ लुक तैयार है।'],
    ['ताज़ा रंग और सही कपड़ा', 'आज का परिधान सुझाव तैयार है।'],
  ],
};

function istDayString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value || '01';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function dayIndex15(dayStr) {
  const ms = Date.parse(`${dayStr}T00:00:00Z`);
  return Math.abs(Math.floor(ms / 86_400_000)) % 15;
}

async function sbFetch(path, options = {}) {
  const authHeaders = SERVICE_KEY.startsWith('sb_secret_')
    ? { apikey: SERVICE_KEY }
    : { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };

  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      ...authHeaders,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase ${path} failed (${res.status}): ${text}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function getMumbaiRainChance() {
  try {
    const res = await fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=19.0760&longitude=72.8777&daily=precipitation_probability_max&timezone=Asia%2FKolkata&forecast_days=1',
    );
    if (!res.ok) return 0;
    const data = await res.json();
    return Number(data?.daily?.precipitation_probability_max?.[0] || 0);
  } catch {
    return 0;
  }
}

async function main() {
  const today = istDayString();
  const idx = dayIndex15(today);
  const rainChance = await getMumbaiRainChance();

  const [subs, profiles] = await Promise.all([
    sbFetch('push_subscriptions?select=id,user_id,endpoint,p256dh,auth'),
    sbFetch('profiles?select=id,tone'),
  ]);

  const toneByUser = new Map(profiles.map((p) => [p.id, p.tone || 'editorial_en']));
  const subsByUser = new Map();
  for (const sub of subs) {
    const list = subsByUser.get(sub.user_id) || [];
    list.push(sub);
    subsByUser.set(sub.user_id, list);
  }

  let sent = 0;
  for (const [userId, userSubs] of subsByUser.entries()) {
    const rawTone = toneByUser.get(userId);
    const tone = DAILY_COPY[rawTone] ? rawTone : 'editorial_en';
    const [title, body] = DAILY_COPY[tone][idx];
    const rainNote =
      rainChance >= 55
        ? tone === 'mumbai_hinglish'
          ? ' Baarish ka chance hai — Monsoon Guard active rakho.'
          : tone === 'clean_hindi'
            ? ' बारिश की संभावना है — सुरक्षित कपड़े चुनें।'
            : ' Rain looks likely — Monsoon Guard is active.'
        : '';

    const finalBody = `${body}${rainNote}`;

    // Store in Supabase notifications table (deduped per day).
    await sbFetch('notifications?on_conflict=user_id,dedupe_key', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: userId,
        kind: rainChance >= 55 ? 'monsoon' : 'daily_look',
        title,
        body: finalBody,
        target_tab: 'today',
        dedupe_key: `daily:${today}`,
      }),
    });

    const payload = JSON.stringify({
      title,
      body: finalBody,
      tab: 'today',
      tag: `daily:${today}`,
    });
    for (const sub of userSubs) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          { TTL: 60 * 60 * 6, urgency: 'high' },
        );
        sent += 1;
      } catch (err) {
        const code = err?.statusCode;
        if (code === 404 || code === 410) {
          await sbFetch(`push_subscriptions?id=eq.${sub.id}`, { method: 'DELETE' }).catch(() => {});
        } else {
          console.error(`Push failed for ${sub.id} (${code ?? 'err'}):`, err?.body || err?.message || err);
        }
      }
    }
  }

  console.log(`Dispatched ${sent} push notifications for ${today}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});