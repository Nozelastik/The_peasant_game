// Lets pass-and-play work without internet once the game has been opened online.
// Code: the network first, so a new version shows up straight away. Drawings: the copy we have, because a changed drawing has a new address.
const CACHE = 'peasants-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.includes('/audio/')) return;
  const drawing = url.searchParams.has('v') && !/\.(mp3|ogg|wav)$/.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (drawing) { const hit = await cache.match(e.request.url); if (hit) return hit; }
    try { const r = await fetch(e.request); if (r.status === 200) cache.put(e.request, r.clone()); return r; }
    catch (err) { const hit = await cache.match(e.request, { ignoreSearch: true }); if (hit) return hit; throw err; }
  })());
});
