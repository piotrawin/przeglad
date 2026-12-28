// Service worker V8 – atomowe cachowanie wersji (brak rozjazdu wersji plików przy słabym zasięgu)
const VER = 'przeglad-v27';
const FILES = [
  './',
  'index.html',
  'styles.css',
  'utils.js',
  'db.js',
  'app.js',
  'tryby.js',
  'checklista.js',
  'dok.js',
  'raport.js',
  'html.js',
  'sync.js',
  'manifest.json',
  'vendor/jszip.min.js',
  'vendor/pdf.min.js',
  'vendor/pdf.worker.min.js',
  'vendor/pdf-lib.min.js',
  'vendor/fontkit.umd.min.js',
  'fonts/Carlito-Regular.ttf',
  'fonts/Carlito-Bold.ttf',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/sampel-light.png',
  'icons/sampel-dark.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VER)
      .then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith('przeglad-v') && k !== VER).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // serwujemy spójną, atomowo zapisaną wersję VER (bez mieszania plików w trakcie słabego zasięgu)
  e.respondWith(
    caches.open(VER).then(c =>
      c.match(r, { ignoreSearch: true }).then(hit => {
        if (hit) return hit;
        return fetch(r).catch(() => (r.mode === 'navigate' ? c.match('index.html') : Response.error()));
      })
    )
  );
});
