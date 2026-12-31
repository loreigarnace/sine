const C = 'sinehan-v1', BIG = 'sinehan-reader-v1';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'reel.webp', 'fonts/urbanist.woff2', 'js/app.js', 'js/match.js', 'js/tile.js', 'js/reader.js', 'js/intro.js', 'audio/intro.m4a', 'data/titles.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting())));
// other apps share this address, so only Sinehan's own old copies are cleared
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('sinehan-') && x !== C && x !== BIG).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin ) return;
  const range = /^bytes=(\d+)-(\d*)$/.exec(e.request.headers.get('range') || '');
  if (e.request.headers.has('range')) { // iPhones ask for sound in slices
    if (range && u.pathname.endsWith('/audio/intro.m4a')) e.respondWith(caches.open(C).then(c => c.match(u.href)).then(async h => { if (!h) return fetch(e.request); const b = await h.blob(), a = +range[1], z = Math.min(b.size - 1, range[2] ? +range[2] : b.size - 1); if (a > z) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${b.size}` } }); return new Response(b.slice(a, z + 1), { status: 206, headers: { 'Content-Type': 'audio/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(z - a + 1), 'Content-Range': `bytes ${a}-${z}/${b.size}` } }); }));
    return;
  }
  const big = u.pathname.includes('/vendor/');
  e.respondWith(caches.open(big ? BIG : C).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true }); if (big && hit) return hit;
    const net = fetch(e.request, big ? {} : { cache: 'no-cache' }).then(r => { if (r.ok) e.waitUntil(c.put(e.request, r.clone()).catch(() => { })); return r; });
    if (!hit) return net; e.waitUntil(net.catch(() => { }));
    return Promise.race([net.then(r => r.ok ? r : hit, () => hit), new Promise(r => setTimeout(() => r(hit), 2500))]);
  }));
});
