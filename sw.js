// Service worker: caches the app shell so insplit works offline.
// Bump VERSION whenever any file of the app changes.
const VERSION = 'insplit-v2';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/attachments.js',
  'js/backup.js',
  'js/db.js',
  'js/i18n.js',
  'js/money.js',
  'js/nav.js',
  'js/report.js',
  'js/ui.js',
  'js/views/common.js',
  'js/views/event.js',
  'js/views/home.js',
  'js/views/invoice.js',
  'js/vendor/pdf-lib.esm.min.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

// Cache first for the app shell; the app has no server data, so there is nothing to fetch fresh.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(request, { ignoreSearch: true })
      || (request.mode === 'navigate' ? await cache.match('index.html') : undefined);
    if (cached) return cached;
    return fetch(request);
  })());
});
