// Service worker: the whole game, offline and installable.
//
// Freshness is not this file's job. The page's ?v= query and Pages' max-age=600
// still decide what an online visit gets, exactly as the README documents them;
// the worker is the layer underneath. It precaches every file the game loads so
// a first visit with no network still boots, and answers from that cache
// whenever the network fails. What it does not do is interfere: responses are
// only stored for query-less URLs, so a ?v= bump always means the network's
// answer, never a stale copy.
//
// VERSION names the cache. Bump it whenever the file list above changes and the
// old cache is dropped with it on activate; nothing else depends on it.
const VERSION = 'v2';
const CACHE = `boing-gardens-${VERSION}`;

// Every file the game loads, in one list, so the precache is the whole app.
// main.js is listed query-less on purpose: the ?v= form is resolved through
// this worker only as an offline fallback (see the fetch handler below).
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './vendor/three.module.js',
  './src/main.js',
  './src/game.js',
  './src/audio.js',
  './src/cards.js',
  './src/character.js',
  './src/daily.js',
  './src/music.js',
  './src/records.js',
  './src/rope.js',
  './src/roster.js',
  './src/toon.js',
  './src/world.js',
];

self.addEventListener('install', (e) => {
  // Precache first, claim the page second: a half-installed worker that has
  // already taken control could serve a cache mid-write.
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network first, the worker's cache only on failure. Storing is likewise
  // limited to query-less URLs: a ?v= query is the page asking for one exact
  // version, so its answer comes from the network and is never what the cache
  // keeps. The offline fallback for a queried URL is the query-less precached
  // copy of the same file, which is the one version the worker can vouch for.
  e.respondWith(
    fetch(req).then(
      (res) => {
        if (res.ok && !url.search) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)));
        }
        return res;
      },
      () =>
        caches.match(req, { ignoreSearch: true }).then(
          (hit) =>
            hit ||
            (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())
        )
    )
  );
});