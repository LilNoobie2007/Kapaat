import * as webpushModule from 'web-push';

const webpush = webpushModule.default ?? webpushModule;

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const VAPID_PUBLIC = (process.env.VAPID_PUBLIC_KEY || '').trim();
const VAPID_PRIVATE = (process.env.VAPID_PRIVATE_KEY || '').trim();
const VAPID_SUBJECT = (process.env.VAPID_SUBJECT || 'mailto:makwanakevin25@gmail.com').trim();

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