// Offline cache: network-first for app code, cache-first for everything else.
const CACHE = 'geodrill-v2';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([
    './', 'index.html', 'style.css', 'app.js', 'map.js', 'data/countries.js', 'data/world.js',
    'vendor/d3.min.js', 'vendor/topojson-client.min.js', 'icon.svg', 'manifest.webmanifest',
  ])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const code = /\.(html|js|css)$|\/$/.test(new URL(req.url).pathname);
  e.respondWith(code
    ? fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); return r; }).catch(() => caches.match(req))
    : caches.match(req).then(m => m || fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); return r; })));
});
