// Service worker: red primero, caché como respaldo (permite abrir la app sin conexión)
// + notificaciones push de reservas nuevas para el panel del dueño.
const CACHE = 'valdiclean-v4'; // subir versión al cambiar íconos/logo para descartar los antiguos
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});

// --- push: "🧼 Nueva reserva VC-…" con pares y punto/horario de recepción ---
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  const title = d.title || '🧼 Nueva reserva · Valdiclean Sneakers';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || 'Entró una reserva nueva. Toca para abrir el panel.',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: d.tag || 'vc-order',
    renotify: true,
    vibrate: [200, 100, 200],
    data: { url: d.url || './#admin', orderId: d.orderId || null },
  }));
});

// al tocar la notificación: abre (o enfoca) el panel del dueño
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './#admin', self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
        await c.focus();
        if ('navigate' in c) { try { await c.navigate(url); } catch (_) { /* sin navegación */ } }
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
