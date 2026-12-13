// Service worker: caches the app shell so insplit works offline.
// Bump VERSION whenever any file of the app changes.
const VERSION = 'insplit-v3';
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

// Every file is fetched fresh (bypassing the HTTP cache) and must be non-empty. If any file is
// missing or empty (e.g. a broken deployment), installation fails and the previous version stays.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const responses = await Promise.all(ASSETS.map(async (url) => {
      const res = await fetch(url, { cache: 'reload' });
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      if (!(await res.clone().arrayBuffer()).byteLength) throw new Error(`${url}: empty file`);
      return [url, res];
    }));
    const cache = await caches.open(VERSION);
    await Promise.all(responses.map(([url, res]) => cache.put(url, res)));
  })());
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
