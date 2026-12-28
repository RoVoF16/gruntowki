// Trzyma w telefonie pliki strony, żeby otworzyła się bez zasięgu. Mapa offline dojdzie w etapie 5.
// Przy każdej zmianie podnieś numer tutaj i w index.html (?v=).
const PAMIEC = 'gruntowki-10';
const PLIKI = ['./', 'styl.css?v=10', 'app.js?v=10', 'radary.js?v=10', 'jedz.js?v=10', 'ustawienia.js?v=10', 'plan.js?v=10', 'trasa.js?v=10', 'siec.bin', 'drogi-klasy.json', 'predkosc.json', 'radary.json', 'ikona.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(PAMIEC).then(c => c.addAll(PLIKI.map(p => new Request(p, {cache: 'reload'})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== PAMIEC).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), swoje = u.origin === location.origin;
  if (e.request.method !== 'GET' || (!swoje && !['unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(u.hostname))) return;
  // najpierw sieć (swoje pliki zawsze świeże), a bez zasięgu kopia z telefonu
  e.respondWith(fetch(swoje ? new Request(u.href, {cache: 'no-cache'}) : e.request)
    .then(r => { if (r.ok) { const k = r.clone(); caches.open(PAMIEC).then(c => c.put(e.request, k)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || Response.error())));
});
