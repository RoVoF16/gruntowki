// Trzyma w telefonie pliki strony, żeby otworzyła się bez zasięgu.
// Przy każdej zmianie podnieś numer tutaj i w index.html (?v=). Przy nowych danych zmień folder d2 na d3, tutaj, w app.js i trasa.js.
const PAMIEC = 'gruntowki-19', DANE = 'gruntowki-d2';
const PLIKI = ['./', 'styl.css?v=19', 'app.js?v=19', 'radary.js?v=19', 'jedz.js?v=19', 'ustawienia.js?v=19', 'plan.js?v=19', 'trasy.js?v=19', 'szukaj.js?v=19', 'auto.js?v=19', 'zdjecia.js?v=19', 'zgloszenia.js?v=19', 'trasa.js?v=19', 'radary.json', 'ikona.svg', 'manifest.webmanifest'];
const DROGI = ['d2/spis.json', 'd2/wolno.json', 'd2/siec.bin', 'd2/miejsca.json', 'd2/adresy.json', 'd2/dzialki.json', 'd2/wymiary.json'];
const swieze = p => new Request(p, {cache: 'reload'});
self.addEventListener('install', e => {
  e.waitUntil(caches.open(PAMIEC).then(c => c.addAll(PLIKI.map(swieze))).then(() => self.skipWaiting()));
  // drogi są duże, więc ich brak nie blokuje nowej wersji strony
  e.waitUntil(caches.open(DANE).then(c => Promise.all(DROGI.map(async p => { if (!await c.match(p)) await c.add(swieze(p)); }))).catch(() => {}));
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== PAMIEC && x !== DANE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), swoje = u.origin === location.origin;
  if (e.request.method !== 'GET' || (!swoje && !['unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(u.hostname))) return;
  // dane dróg się nie zmieniają, więc raz pobrane biorę zawsze z telefonu
  if (swoje && u.pathname.includes('/d2/')) {
    e.respondWith(caches.open(DANE).then(async c => { const m = await c.match(e.request); if (m) return m; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }));
    return;
  }
  // najpierw sieć (swoje pliki zawsze świeże), a bez zasięgu kopia z telefonu
  e.respondWith(fetch(swoje ? new Request(u.href, {cache: 'no-cache'}) : e.request)
    .then(r => { if (r.ok) { const k = r.clone(); caches.open(PAMIEC).then(c => c.put(e.request, k)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || Response.error())));
});
