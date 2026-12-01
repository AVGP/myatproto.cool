/**
 * Service Worker for myatproto.cool
 * Caching strategies per modern-web-guidance:
 * - HTML navigations: NetworkFirst (with cached index.html fallback for offline deep links)
 * - Same-origin static shell assets: CacheFirst (versioned precache)
 * - Public ATProto API GET responses: StaleWhileRevalidate (or NetworkFirst on reload) with bounded entries
 * - Avatar thumbnails (cdn.bsky.app): StaleWhileRevalidate with strict entry cap (safe for opaque responses)
 */

const CACHE_VERSION = 'v10';
const SHELL_CACHE = `myatproto-shell-${CACHE_VERSION}`;
const API_CACHE = `myatproto-api-${CACHE_VERSION}`;
const IMG_CACHE = `myatproto-img-${CACHE_VERSION}`;
const ACTIVE_CACHES = new Set([SHELL_CACHE, API_CACHE, IMG_CACHE]);

const MAX_API_ENTRIES = 60;
const MAX_IMG_ENTRIES = 30;

const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './client-metadata.json',
  './lexicons/cool/myatproto/actor.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './js/app.js',
  './js/api.js',
  './js/scoring.js',
  './js/levels.js',
  './js/pds-store.js',
  './js/ui.js',
  './js/storage.js',
  './js/format.js',
  './js/atproto-apps.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => !ACTIVE_CACHES.has(key)).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/**
 * Prunes oldest entries in a cache to prevent exhausting device storage quota.
 * @param {string} cacheName
 * @param {number} maxEntries
 */
async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.slice(0, keys.length - maxEntries);
  await Promise.all(excess.map((req) => cache.delete(req)));
}

/**
 * NetworkFirst for HTML document navigations (supports ?actor=... offline!).
 * @param {Request} request
 */
async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh.ok && fresh.type === 'basic') {
      cache.put('./index.html', fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch {
    return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
  }
}

/**
 * CacheFirst for versioned static shell assets.
 * @param {Request} request
 */
async function cacheFirstStatic(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request, { ignoreSearch: false });
  if (cached) return cached;

  const fresh = await fetch(request);
  if (fresh.ok && fresh.type === 'basic') {
    cache.put(request, fresh.clone()).catch(() => {});
  }
  return fresh;
}

/**
 * StaleWhileRevalidate (or NetworkFirst on explicit reload) for public ATProto JSON APIs.
 * Never caches error responses or opaque responses.
 * @param {Request} request
 * @param {ExtendableEvent} event
 */
async function handleApiRequest(request, event) {
  const cache = await caches.open(API_CACHE);
  const forceNetwork = request.cache === 'reload' || request.cache === 'no-cache';

  const fetchAndCache = async () => {
    const fresh = await fetch(request);
    if (fresh.ok && fresh.type !== 'opaque') {
      await cache.put(request, fresh.clone());
      await trimCache(API_CACHE, MAX_API_ENTRIES);
    }
    return fresh;
  };

  if (forceNetwork) {
    try {
      return await fetchAndCache();
    } catch {
      const fallback = await cache.match(request);
      if (fallback) return fallback;
      throw new Error('Offline and no cached API response available');
    }
  }

  const cached = await cache.match(request);
  const networkPromise = fetchAndCache().catch(() => null);

  if (cached) {
    event.waitUntil(networkPromise);
    return cached;
  }

  const fresh = await networkPromise;
  if (fresh) return fresh;
  return new Response(JSON.stringify({ error: 'Offline' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * StaleWhileRevalidate for Bluesky CDN avatar thumbnails with strict entry cap.
 * @param {Request} request
 * @param {ExtendableEvent} event
 */
async function handleAvatarImage(request, event) {
  const cache = await caches.open(IMG_CACHE);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then(async (fresh) => {
      if (fresh.ok || fresh.type === 'opaque') {
        await cache.put(request, fresh.clone());
        await trimCache(IMG_CACHE, MAX_IMG_ENTRIES);
      }
      return fresh;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(networkPromise);
    return cached;
  }

  const fresh = await networkPromise;
  return fresh || Response.error();
}

function isAtprotoApiUrl(url) {
  return (
    url.hostname === 'public.api.bsky.app' ||
    url.hostname === 'plc.directory' ||
    url.pathname.startsWith('/xrpc/com.atproto.') ||
    url.pathname === '/.well-known/did.json'
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET requests (POST/PUT/DELETE)
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 1. HTML document navigations: NetworkFirst
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // 2. Same-origin static assets: CacheFirst
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirstStatic(request));
    return;
  }

  // 3. Public ATProto / Bluesky / PLC / PDS APIs: StaleWhileRevalidate
  if (isAtprotoApiUrl(url)) {
    event.respondWith(handleApiRequest(request, event));
    return;
  }

  // 4. Bluesky CDN avatar thumbnails: StaleWhileRevalidate (bounded)
  if (url.hostname === 'cdn.bsky.app' && request.destination === 'image') {
    event.respondWith(handleAvatarImage(request, event));
  }
});
