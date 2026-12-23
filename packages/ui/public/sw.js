/*
 * Delica service worker.
 * - Built files (their names change with every release) come from the device first.
 * - Brand pictures come from the device and are renewed in the background.
 * - Pages always come from the network. Without a network, the offline page is shown.
 * - API answers are never stored: they can be private.
 */
const CACHE = 'delica-v1';
const OFFLINE = '/offline';
const MAX_ENTRIES = 250;

/** Stores the offline page together with the styles, fonts and scripts it links to. */
async function storeOfflinePage() {
  const cache = await caches.open(CACHE);
  const page = await fetch(OFFLINE, { cache: 'reload' });
  if (!page.ok) throw new Error('The offline page is missing');
  const html = await page.clone().text();
  await cache.put(OFFLINE, page);
  const files = new Set(html.match(/\/(?:_next\/static|brand)\/[^"'\\\s)?]+/g));
  await Promise.allSettled([...files].map((file) => cache.add(file)));
}
async function trim(cache) {
  const keys = (await cache.keys()).filter((request) => new URL(request.url).pathname.startsWith('/_next/static/'));
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).map((request) => cache.delete(request)));
}
async function load(request, cache) {
  const response = await fetch(request);
  if (response.status === 200) await cache.put(request, response.clone());
  return response;
}

self.addEventListener('install', (event) => event.waitUntil(storeOfflinePage().then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('delica-') && name !== CACHE) await caches.delete(name);
  await trim(await caches.open(CACHE));
  await self.clients.claim();
})()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || request.headers.has('range')) return;

  if (request.mode === 'navigate' && !url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE)) ?? Response.error()));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(request)) ?? load(request, cache);
    })());
  } else if (/^\/(brand|icons|seed)\//.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const stored = await cache.match(request);
      const fresh = load(request, cache);
      if (!stored) return fresh;
      event.waitUntil(fresh.catch(() => undefined));
      return stored;
    })());
  }
});
