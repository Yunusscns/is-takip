/* Uygulamayı internetsiz açar.
   ÖNEMLİ: Herhangi bir dosyayı değiştirince SURUM'u artır, yoksa telefonlar eskisini gösterir. */
const SURUM = 'is-takip-2';
const DOSYALAR = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest',
  'ikonlar/ikon-180.png', 'ikonlar/ikon-192.png', 'ikonlar/ikon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SURUM)
    .then((c) => c.addAll(DOSYALAR.map((d) => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((l) => Promise.all(l.filter((k) => k.startsWith('is-takip-') && k !== SURUM).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(SURUM).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
