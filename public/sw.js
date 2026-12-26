/* CUTWISE service worker — hand-written, no build step.
 * Navigations: network-first, falling back to the cached app shell.
 * Other same-origin GETs: stale-while-revalidate. */
const VERSION = 'v3';
const CACHE = `cutwise-${VERSION}`;
const SHELL = ['./', './index.html', './theme-boot.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cutwise-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Only complete, same-origin, non-opaque 200 responses are ever stored. */
function cacheable(request, response) {
  return (
    !!response &&
    response.status === 200 &&
    response.type === 'basic' &&
    !request.headers.has('range') &&
    !response.headers.has('content-range')
  );
}

function isHtml(response) {
  return !!response && (response.headers.get('content-type') || '').toLowerCase().includes('text/html');
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (cacheable(request, response) && isHtml(response)) cache.put('./index.html', response.clone());
    return response;
  } catch {
    const fallback = (await cache.match('./index.html')) || (await cache.match('./'));
    return isHtml(fallback) ? fallback : Response.error();
  }
}

async function staleWhileRevalidate(event) {
  const { request } = event;
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (cacheable(request, response)) cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  return (await network) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(staleWhileRevalidate(event));
});
