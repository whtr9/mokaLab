const CACHE_NAME = 'mokalab-cache-v4.5';

// Обязательные локальные файлы модульного проекта
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/aero-theme.css?v=4.5',
  './js/app.js?v=4.5',
  './js/i18n.js?v=4.5',
  './js/data.js?v=4.5',
  './js/state.js?v=4.5',
  './js/ui.js?v=4.5',
  './js/storage.js?v=4.5',
  './js/pwa.js?v=4.5'
];

// Опциональные файлы (иконки и внешние библиотеки)
const OPTIONAL_ASSETS = [
  './icon-192.png',
  './icon-512.png',
  'https://fonts.googleapis.com/css2?family=Didact+Gothic&display=swap'
];

// 1. Установка (Install): сохраняем базовые файлы в кэш телефона в обход HTTP-кэша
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
          console.warn('[SW] Пропущено при первичном кэшировании:', url);
        }
      }
    })
  );
  self.skipWaiting();
});

// 2. Активация (Activate): удаляем старые версии кэша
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

// 3. Перехват запросов (Fetch): стратегия Network First с проверкой актуальности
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
