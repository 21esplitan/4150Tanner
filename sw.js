// Service worker: caches the app's own files so it installs and works offline.
// It never sees the workbook (files are read in the page, not fetched) and never contacts any other site.
const VERSION = 'cleancar-v1.0.0';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './vendor/xlsx.full.min.js',
  './js/app.js', './js/ui/views.js', './js/ui/format.js', './js/ui/chart.js',
  './js/engine/index.js', './js/engine/parse.js', './js/engine/statements.js', './js/engine/forecast.js',
  './js/engine/wacc.js', './js/engine/working-capital.js', './js/engine/market-data.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './samples/next-year-sample.xlsx',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Same-origin GET only. Cache first, then network (and refresh the cache).
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
