// Clean Take's offline worker. Hand-written, no build step: every path here is relative, so the same file works at a
// domain root (Vercel) and under a subpath (GitHub Pages /guitar/).
//
// Strategy:
// - Navigations and index.html are network-first, so a fresh deploy is never hidden behind an old cached shell.
// - Hashed build output, the piano samples and the local CREPE model are cache-first: those URLs never change.
// - Only same-origin GET requests are touched, so the optional AI reader's cross-origin requests pass straight through.

const CACHE_PREFIX = 'clean-take-';
const CACHE_NAME = 'clean-take-v1';

const SHELL_ASSETS = ['./', './index.html', './favicon.svg', './manifest.webmanifest'];

// The pitch ear's whole model (model.json plus its 13 weight shards). Cached on install so typing or singing works
// offline even if the first take happens after the install.
const CREPE_ASSETS = [
  './models/crepe-tiny/model.json',
  './models/crepe-tiny/group1-shard1of1',
  './models/crepe-tiny/group2-shard1of1',
  './models/crepe-tiny/group3-shard1of1',
  './models/crepe-tiny/group4-shard1of1',
  './models/crepe-tiny/group5-shard1of1',
  './models/crepe-tiny/group6-shard1of1',
  './models/crepe-tiny/group7-shard1of1',
  './models/crepe-tiny/group8-shard1of1',
  './models/crepe-tiny/group9-shard1of1',
  './models/crepe-tiny/group10-shard1of1',
  './models/crepe-tiny/group11-shard1of1',
  './models/crepe-tiny/group12-shard1of1',
  './models/crepe-tiny/group13-shard1of1',
];

const CACHE_FIRST_PREFIXES = ['/assets/', '/piano/', '/models/crepe-tiny/'];

const absolute = (path) => new URL(path, self.location.href).toString();

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Each file on its own: one unreachable asset must not block the whole install. Anything missed is picked up by
      // the fetch handler later.
      await Promise.all(
        [...SHELL_ASSETS, ...CREPE_ASSETS].map(async (path) => {
          try {
            const request = new Request(absolute(path), { cache: 'reload' });
            const response = await fetch(request);
            if (response.ok) await cache.put(request, response);
          } catch {
            // Offline on the first visit, or a file not deployed: try again on demand.
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

const networkFirst = async (request) => {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    // Whatever shell was cached on install keeps a deep link opening offline.
    return (await cache.match(absolute('./'))) || (await cache.match(absolute('./index.html'))) || Response.error();
  }
};

const cacheFirst = async (request) => {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    return Response.error();
  }
};

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' || url.pathname.endsWith('/index.html')) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (CACHE_FIRST_PREFIXES.some((prefix) => url.pathname.includes(prefix))) {
    event.respondWith(cacheFirst(request));
  }
});
