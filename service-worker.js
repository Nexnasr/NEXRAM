/* ==========================================================================
   NEXRAM — service worker
   Shell caching so the app opens offline; Supabase traffic is never cached.
   Bump VERSION when you change any file in SHELL to ship the update.
   ========================================================================== */

const VERSION = 'nexram-v2';
const SHELL_CACHE = `${VERSION}-shell`;
const RUNTIME_CACHE = `${VERSION}-runtime`;
const INDEX = './index.html';

const SHELL = [
  './',
  INDEX,
  './styles.css',
  './app.js',
  './config.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/favicon-32.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

/* ---------------------------------------------------------------- install */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Cache entries individually so one 404 cannot break the whole install.
      await Promise.all(
        SHELL.map(async (url) => {
          try {
            const response = await fetch(new Request(url, { cache: 'reload' }));
            if (response && (response.ok || response.type === 'opaque')) {
              await cache.put(url, response);
            }
          } catch (error) {
            /* offline or missing file — skip */
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

/* --------------------------------------------------------------- activate */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

/* ------------------------------------------------------------------ fetch */
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (error) {
    return;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept Supabase API / storage / realtime traffic.
  if (/(^|\.)supabase\.(co|in)$/.test(url.hostname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigationHandler(request));
    return;
  }

  if (url.origin === self.location.origin) {
    // config.js stays editable: prefer the network so credential changes apply.
    if (url.pathname.endsWith('/config.js')) {
      event.respondWith(networkFirst(request, SHELL_CACHE));
      return;
    }
    event.respondWith(cacheFirst(request, SHELL_CACHE));
    return;
  }

  // CDN assets (Supabase JS) are served instantly from cache and refreshed.
  event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
});

/* --------------------------------------------------------------- handlers */
async function navigationHandler(request) {
  try {
    const response = await fetch(request);
    const cache = await caches.open(SHELL_CACHE);
    // Always store the app shell under one key, ignoring ?room= variants.
    cache.put(INDEX, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    const cached = (await caches.match(INDEX)) || (await caches.match('./'));
    return (
      cached ||
      new Response('<h1>Offline</h1><p>NEXRAM needs a connection the first time it opens.</p>', {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
        status: 200
      })
    );
  }
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (response && response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    return (await caches.match(request)) || new Response('', { status: 504, statusText: 'Offline' });
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const network = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  const response = cached || (await network);
  return response || new Response('', { status: 504, statusText: 'Offline' });
}

/* --------------------------------------------------------------- messages */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
