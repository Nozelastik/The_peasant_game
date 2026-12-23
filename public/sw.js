// Lets pass-and-play work without internet once the game has been opened online.
// Always prefers the network, so new artwork shows up straight away.
const CACHE = 'peasants-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.includes('/audio/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try { const r = await fetch(e.request); if (r.status === 200) cache.put(e.request, r.clone()); return r; }
    catch (err) { const hit = await cache.match(e.request, { ignoreSearch: true }); if (hit) return hit; throw err; }
  })());
});
