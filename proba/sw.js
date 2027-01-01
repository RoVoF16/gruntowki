// Trzyma w telefonie pliki strony i oglądaną mapę, żeby apka działała bez zasięgu.
// Przy każdej zmianie podnieś numer W tutaj, WERSJA w app.js oraz ?v= w index.html i plan.js. Przy zmienionych danych zmień folder d3 na d4, tutaj, w app.js, mapy.js i trasa.js; przy dołożonym województwie wystarczy nowa nazwa pliku spis….json.
const W = 31, PAMIEC = 'gruntowkiproba-' + W, DANE = 'gruntowki-d3', MAPA = 'gruntowki-mapa', NAJWIECEJ = 5000, WOJ = 'gruntowki-woj-';   // WOJ: całe województwa pobrane w mapy.js, tych nie sprzątam
const PLIKI = ['./', ...['styl.css', 'app.js', 'radary.js', 'jedz.js', 'ustawienia.js', 'plan.js', 'trasy.js', 'szukaj.js', 'okolica.js', 'auto.js', 'zdjecia.js', 'dziennik.js', 'qr.js', 'chmura.js', 'kopia.js', 'beta.js', 'czat.js', 'grupy.js', 'zasady.js', 'schnie.js', 'zgloszenia.js', 'zapis.js', 'teren.js', 'pogoda.js', 'mapy.js', 'start.js', 'jeep.js', 'testy.js', 'trasa.js', '../zakazy.json'].map(p => `${p}?v=${W}`), 'prywatnosc.html', 'regulamin.html', 'zrodla.html', '../radary.json', '../obszary.json', '../punkty.json', '../auta.json', '../tla/1.webp', '../tla/2.webp', '../tla/3.webp', '../tla/4.webp', '../ikona.svg', '../ikona-180.png', 'manifest.webmanifest'];
// od razu tylko Dolny Śląsk; pozostałe województwa zapisują się, gdy ktoś tam zajrzy, pojedzie albo je pobierze
const DROGI = ['../d3/spis7.json', ...['wolno.json', 'siec.bin', 'granica.json', 'miejsca.json', 'nazwy.json', 'adresy.json', 'dzialki.json', 'wymiary.json'].map(p => '../d3/ds/' + p)];
// silnik mapy i czcionki (własne pliki), styl mapy i jej opis: potrzebne już po pierwszym otwarciu, a wtedy ten plik jeszcze niczego nie przechwytuje
const SILNIK = ['../silnik/maplibre-gl.js?v=4.7.1', '../silnik/maplibre-gl.css?v=4.7.1', '../czcionki/czcionki.css?v=1', ...['barlow-latin-500', 'barlow-latin-600', 'barlow-latin-700', 'barlow-latin-ext-500', 'barlow-latin-ext-600', 'barlow-latin-ext-700', 'barlow-condensed-latin-700', 'barlow-condensed-latin-ext-700'].map(p => `../czcionki/${p}.woff2?v=1`)], STYL = ['https://tiles.openfreemap.org/styles/liberty', 'https://tiles.openfreemap.org/planet'];
const swieze = p => new Request(p, {cache: 'reload'});
self.addEventListener('install', e => {
  e.waitUntil(caches.open(PAMIEC).then(c => c.addAll(PLIKI.map(swieze))).then(() => self.skipWaiting()));
  const dobierz = (gdzie, l) => caches.open(gdzie).then(c => Promise.all(l.map(p => c.add(p).catch(() => {}))));
  e.waitUntil(Promise.all([dobierz(PAMIEC, SILNIK), dobierz(MAPA, STYL)]));
  // drogi są duże, więc ich brak nie blokuje nowej wersji strony
  e.waitUntil(caches.open(DANE).then(c => Promise.all(DROGI.map(async p => { if (!await c.match(p)) await c.add(swieze(p)); }))).catch(() => {}));
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('gruntowkiproba-') && ![PAMIEC, DANE, MAPA].includes(x) && !x.startsWith(WOJ)).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
// przy słabym zasięgu sieć potrafi milczeć minutami, więc po kilku sekundach biorę to, co jest w telefonie
const zCzasem = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(r, ms, new Error('czas')))]);

/* ---------- mapa ---------- */
// adres kafelka ma w sobie datę wydania mapy; zapamiętuję go bez niej, a datę obok, żeby stary kafelek ratował, gdy nie ma zasięgu
const KAFEL = /^(https:\/\/tiles\.openfreemap\.org\/planet)\/([^/]+)(\/\d+\/\d+\/\d+\.pbf)$/;
let zapisow = 0;
async function zWoj(klucz) { for (const n of await caches.keys()) if (n.startsWith(WOJ)) { const m = await (await caches.open(n)).match(klucz); if (m) return m; } }
async function mapaZPamieci(e) {
  const c = await caches.open(MAPA), q = e.request.url.match(KAFEL), klucz = q ? q[1] + q[3] : e.request.url, wydanie = q ? q[2] : '', m = await c.match(klucz) || await zWoj(klucz);
  if (m && (m.headers.get('x-wydanie') || '') === wydanie) return m;
  const siec = fetch(e.request).then(async r => {
    if (r.ok && r.type !== 'opaque') {
      const kopia = r.clone();
      e.waitUntil(kopia.arrayBuffer().then(b => c.put(klucz, new Response(b, {headers: {'content-type': r.headers.get('content-type') || '', 'x-wydanie': wydanie}}))).then(() => { if (++zapisow % 250 === 0) return przytnij(c); }).catch(() => {}));
    }
    return r;
  });
  if (!m) return siec;
  siec.catch(() => {}); return zCzasem(siec, 3000).then(r => r.ok ? r : m).catch(() => m);
}
async function przytnij(c) { const k = await c.keys(); if (k.length > NAJWIECEJ) await Promise.all(k.slice(0, k.length - NAJWIECEJ + 500).map(x => c.delete(x))); }

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), swoje = u.origin === location.origin;
  // no-store: pobieranie całego województwa, które samo zapisuje kafelki
  if (e.request.method !== 'GET' || e.request.cache === 'no-store') return;
  const stale = u.hostname === 'tiles.openfreemap.org' && /\.(pbf|png)$/.test(u.pathname) || u.hostname === 's3.amazonaws.com' && u.pathname.startsWith('/elevation-tiles-prod/');
  if (stale) { e.respondWith(mapaZPamieci(e)); return; }
  // styl, opis mapy i ikonki: najpierw sieć, potem kopia
  const opis = u.hostname === 'tiles.openfreemap.org';
  if (!swoje && !opis) return;
  // dane dróg się nie zmieniają, więc raz pobrane biorę zawsze z telefonu
  if (swoje && u.pathname.includes('/d3/')) {
    e.respondWith(caches.open(DANE).then(async c => { const m = await c.match(e.request); if (m) return m;
      // nowe wydanie pliku zastępuje stare, a bez zasięgu wystarcza stare
      const r = await fetch(e.request).catch(() => null); if (!r) return await c.match(e.request, {ignoreSearch: true}) || Response.error();
      if (r.ok) { c.put(e.request, r.clone()); if (u.search) c.delete(u.origin + u.pathname); } return r;
    }));
    return;
  }
  // pliki z numerem wersji w adresie się nie zmieniają, więc od razu z telefonu
  const zNumerem = swoje && u.search.startsWith('?v=');
  // reszta: najpierw sieć, a bez zasięgu kopia z telefonu
  // adresu powrotu z logowania (z jednorazowym kodem) nie zapamiętuję
  const pobierz = () => fetch(swoje ? new Request(u.href, {cache: 'no-cache'}) : e.request).then(r => { if (r.ok && !(e.request.mode === 'navigate' && u.search)) { const k = r.clone(); e.waitUntil(caches.open(opis ? MAPA : PAMIEC).then(c => c.put(e.request, k)).catch(() => {})); } return r; });
  // plik z innej wersji (inne ?v=) biorę dopiero, gdy sieci naprawdę nie ma, żeby nie pomieszać wersji
  const inny = () => caches.match(e.request, {ignoreSearch: true}), zSieci = () => pobierz().catch(() => inny().then(r => r || Response.error()));
  if (zNumerem) { e.respondWith(caches.match(e.request).then(m => m || zSieci())); return; }
  e.respondWith((e.request.mode === 'navigate' ? inny() : caches.match(e.request)).then(m => { if (!m) return zSieci(); const siec = pobierz(); siec.catch(() => {}); return zCzasem(siec, 4000).catch(() => m); }));
});
