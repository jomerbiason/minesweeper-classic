// App-shell cache. Bump CACHE_NAME whenever index.html, css/ or js/ change so
// returning players and installed PWAs get the new assets, not a stale copy.
const CACHE_NAME = 'minesweeper-classic-v12';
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
  './assets/fonts/rajdhani-latin-600-normal.woff2',
  './assets/fonts/rajdhani-latin-700-normal.woff2',
  './assets/fonts/inter-latin-400-normal.woff2',
  './assets/fonts/inter-latin-500-normal.woff2',
  './assets/fonts/inter-latin-600-normal.woff2',
  './assets/fonts/jetbrains-mono-latin-500-normal.woff2',
  './assets/fonts/jetbrains-mono-latin-700-normal.woff2',
];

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

// Stale-while-revalidate: answer from cache instantly (works offline), and
// refresh the cached copy in the background so the next load is up to date.
// A forgotten CACHE_NAME bump can no longer strand players on old files.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    // Links like index.html?utm_source=cv must still hit the cached page.
    const cached = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
    const refresh = fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque') && res.status !== 206) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => null);
    if (cached) { event.waitUntil(refresh); return cached; }
    const res = await refresh;
    if (res) return res;
    if (req.mode === 'navigate') {
      const shell = await caches.match('./index.html');
      if (shell) return shell;
    }
    return Response.error();
  })());
});
