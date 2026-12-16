// Service worker för tidsrapporteringsappen.
//
// VIKTIGT: höj CACHE_NAME varje gång index.html ändras. Filen cachas annars
// kvar och telefonen visar en gammal version av appen.

const CACHE_NAME = 'tidsrapport-v9-vilotid-nedrakning';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => clients.claim())
  );
});

// Nät först, cache som reserv. Då syns alltid senaste versionen när telefonen
// är online, men appen fungerar fortfarande offline.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match('./index.html')))
  );
});

// Hantera meddelanden från appen (när timern startar, stoppas eller byter status)
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'UPDATE_SHIFT_NOTIFICATION') {
    const { title, body, isBreak } = event.data;

    const options = {
      body: body,
      icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="%232563eb"/><text x="50" y="68" font-size="55" text-anchor="middle" fill="white" font-family="sans-serif" font-weight="bold">T</text></svg>',
      tag: 'active-shift-notification',
      renotify: false,
      ongoing: true,
      silent: true,
      actions: [
        {
          action: 'toggle_break',
          title: isBreak ? '▶ Avsluta rast' : '☕ Starta rast'
        }
      ]
    };

    self.registration.showNotification(title, options);
  }

  if (event.data.type === 'CLEAR_NOTIFICATION') {
    self.registration.getNotifications({ tag: 'active-shift-notification' }).then((notifications) => {
      notifications.forEach((notification) => notification.close());
    });
  }
});

// Hantera klick på knappar direkt i notisen
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'toggle_break') {
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'TOGGLE_BREAK_ACTION' });
          return client.focus();
        }
        if (clients.openWindow) {
          return clients.openWindow('./');
        }
      })
    );
  } else {
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) return client.focus();
        }
        if (clients.openWindow) return clients.openWindow('./');
      })
    );
  }
});
