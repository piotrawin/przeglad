// Service worker – aplikacja działa offline po pierwszym otwarciu.
const VER = 'przeglad-v11';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.json', 'vendor/jszip.min.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'tryby.js', 'raport.js', 'html.js', 'vendor/pdf-lib.min.js', 'vendor/fontkit.umd.min.js', 'fonts/Carlito-Regular.ttf', 'fonts/Carlito-Bold.ttf',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VER).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('przeglad-v') && k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // odświeżenie z sieci w tle – waitUntil, żeby przeglądarka nie uśpiła SW przed zapisem do pamięci
  const net = fetch(r, { cache: 'no-cache' }).then(async res => {
    if (res && res.ok) { const c = await caches.open(VER); await c.put(r, res.clone()); }
    return res;
  }).catch(() => null);
  e.waitUntil(net.then(() => undefined));
  // najpierw pamięć podręczna (działa bez sieci)
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || net.then(res => res || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
