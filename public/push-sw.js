/* Background Web Push handler imported by Kapaat's Workbox service worker. */

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Kapaat',
    body: 'Your atelier has a fresh note ready.',
    tab: 'today',
    tag: '',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: typeof parsed.title === 'string' && parsed.title ? parsed.title.slice(0, 80) : payload.title,
        body: typeof parsed.body === 'string' ? parsed.body.slice(0, 300) : payload.body,
        tab: typeof parsed.tab === 'string' && parsed.tab ? parsed.tab : payload.tab,
        tag: typeof parsed.tag === 'string' ? parsed.tag : '',
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text.slice(0, 300);
    }
  }

  const tag = payload.tag || `kapaat-${payload.tab}`;
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag,
      renotify: true,
      data: { url: `/#${payload.tab}` },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  let target = new URL('/#today', self.location.origin);
  try {
    const raw = event.notification.data && event.notification.data.url;
    const candidate = new URL(typeof raw === 'string' ? raw : '/#today', self.location.origin);
    if (candidate.origin === self.location.origin) target = candidate;
  } catch {
    /* keep default */
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          if ('navigate' in client) client.navigate(target.href).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target.href);
    }),
  );
});