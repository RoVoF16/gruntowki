// Trzyma w telefonie pliki strony, żeby otworzyła się bez zasięgu. Mapa offline dojdzie w etapie 5.
const PAMIEC = 'gruntowki-1';
const PLIKI = ['./', 'index.html', 'styl.css', 'app.js', 'drogi.json', 'ikona.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(PAMIEC).then(c => c.addAll(PLIKI)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== PAMIEC).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && u.hostname !== 'unpkg.com')) return;
  // najpierw sieć, żeby zawsze była najnowsza wersja, a bez zasięgu kopia z telefonu
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(PAMIEC).then(c => c.put(e.request, k)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || Response.error())));
});
