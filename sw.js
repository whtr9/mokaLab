const CACHE_NAME = 'mokalab-cache-v5.0';

// Core local assets for offline PWA support
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/aero-theme.css?v=5.0',
  './js/app.js?v=5.0',
  './js/data.js?v=5.0',
  './js/state.js?v=5.0',
  './js/ui.js?v=5.0',
  './js/storage.js?v=5.0',
  './js/pwa.js?v=5.0'
];

// Optional assets (icons and external font)
const OPTIONAL_ASSETS = [
  './icon-192.png',
  './icon-512.png',
  'https://fonts.googleapis.com/css2?family=Didact+Gothic&display=swap'
];

// 1. Install: populate cache bypassing HTTP cache
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        CORE_ASSETS.map(async (url) => {
          const response = await fetch(new Request(url, { cache: 'reload' }));
          if (!response.ok) {
            throw new Error(`[SW] Failed to cache ${url}: ${response.status}`);
          }
          await cache.put(url, response);
        })
      );

      for (const url of OPTIONAL_ASSETS) {
        try {
          await cache.add(url);
        } catch (err) {
          console.warn('[SW] Skipped during initial cache:', url);
        }
      }
    })
  );
  self.skipWaiting();
});

// 2. Activate: clean up outdated caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// 3. Fetch: Network-first strategy with offline cache fallback
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const isSameOrigin = new URL(event.request.url).origin === self.location.origin;
  const networkRequest = isSameOrigin
    ? new Request(event.request, { cache: 'no-cache' })
    : event.request;

  event.respondWith(
    fetch(networkRequest)
      .then((networkResponse) => {
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request, { ignoreSearch: true }).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
        });
      })
  );
});
