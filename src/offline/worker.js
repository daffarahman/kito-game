// The build supplies version, shell and kits. Keep the previous shell active
// until the player accepts an update or all windows have closed.
const appCache = 'kito-app-' + version;
const kitCache = 'kito-kits-v1';
const routes = /^\/(?:build|hobby-room|my-collections(?:\/[^/]+)?)?\/?$/;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(appCache).then((cache) => cache.addAll(
    // Hashed assets are immutable. Reuse the first page load's responses
    // during installation while still verifying the expected content.
    Object.entries(shell).map(([url, integrity]) => new Request(url, {
      integrity, cache: url.startsWith('/assets/') ? 'force-cache' : 'no-cache',
    }))
  )));
});

self.addEventListener('message', event => {
  if (event.data?.type !== 'APPLY_UPDATE' || !event.source) return;
  event.waitUntil((async () => {
    // Another window may still need lazy chunks from the previous build.
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (tabs.some(tab => tab.id !== event.source.id)) {
      event.source.postMessage({ type: 'OTHER_WINDOWS' });
      return;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const stale = (await caches.keys()).filter((key) => key.startsWith('kito-app-') && key !== appCache);
    await Promise.all(stale.map((key) => caches.delete(key)));
    const cache = await caches.open(kitCache);
    for (const request of await cache.keys()) {
      if (!Object.hasOwn(kits, new URL(request.url).pathname)) await cache.delete(request);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  const path = request.mode === 'navigate' && routes.test(pathname) ? '/index.html' : pathname;
  if (path === '/offline-kits.json') {
    event.respondWith(Response.json({ kits, kitCache }));
    return;
  }
  const cacheName = Object.hasOwn(shell, path) ? appCache : Object.hasOwn(kits, path) ? kitCache : null;
  if (!cacheName) return;
  event.respondWith(caches.match(path, { cacheName }).catch(() => null).then((cached) => cached || fetch(request)));
});
