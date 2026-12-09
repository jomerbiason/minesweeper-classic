// App-shell cache. Bump CACHE_NAME whenever index.html, css/ or js/ change so
// returning players and installed PWAs get the new assets, not a stale copy.
const CACHE_NAME = 'minesweeper-ultimate-v6';
const APP_SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './js/solver.js',
  './js/game.js',
  './manifest.json',
];
// Cached best-effort: a missing icon must not make the whole install fail.
const OPTIONAL = [
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL).then(() =>
        Promise.all(OPTIONAL.map(url => cache.add(url).catch(() => {})))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Cache-first for the app shell; anything else (same-origin or Google Fonts)
// is fetched, then cached so it also works offline next time.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin && !FONT_HOSTS.includes(url.hostname)) return;

  event.respondWith((async () => {
    // Links like index.html?utm_source=cv must still hit the cached page.
    const cached = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque') && res.status !== 206) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const shell = await caches.match('./index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
