'use strict';
// Etap 1: próba telefonu. Mierzy, czy GPS, głos i ekran wytrzymają jazdę.
const CEL_MIN = 20;          // tyle ma trwać próba
const DOPUSZCZALNA = 10;     // dłuższa przerwa GPS (w sekundach) oznacza, że się zatrzymał
const KLUCZ = 'gruntowki-proba';
const $ = id => document.getElementById(id);
const pl = (x, m = 0) => x.toLocaleString('pl-PL', {minimumFractionDigits: m, maximumFractionDigits: m});
const zegar = s => { s = Math.floor(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/* ---------- mapa ---------- */
// tryb obrotu mapy: 'polnoc' (północ u góry), 'jazda' (kierunek jazdy u góry), 'reczny' (obrócona palcami)
let mapa = null, znacznik = null, sledz = true, tryb = 'polnoc', kurs = null, palce = 0;
const obrot = () => tryb === 'polnoc' ? {bearing: 0} : tryb === 'jazda' && kurs != null ? {bearing: kurs} : {};
function zrobMape() {
  try {
    mapa = new maplibregl.Map({container: 'mapa', style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [16.72, 50.9], zoom: 10.2, attributionControl: {compact: true}});
  } catch (e) { $('brakmapy').hidden = false; return; }
  mapa.on('load', async () => {
    const linie = await (await fetch('drogi.json')).json();
    // drogi.json: przyrosty współrzędnych pomnożone przez 100000
    const wsp = linie.map(l => { let x = 0, y = 0; const o = []; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; o.push([x / 1e5, y / 1e5]); } return o; });
    mapa.addSource('drogi', {type: 'geojson', attribution: 'Drogi: BDOT10k, GUGiK', data: {type: 'Feature', properties: {}, geometry: {type: 'MultiLineString', coordinates: wsp}}});
    mapa.addLayer({id: 'drogi', type: 'line', source: 'drogi', layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': '#e0260b', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.2, 13, 3.5, 16, 7]}});
  });
  mapa.on('dragstart', () => { sledz = false; $('wroc').setAttribute('aria-pressed', false); });
  mapa.on('rotatestart', e => { if (e.originalEvent) ustawTryb('reczny'); });
  // w trakcie gestu nie przesuwam mapy za autem, żeby nie wyrywać jej spod palców
  for (const n of ['touchstart', 'touchend', 'touchcancel']) mapa.getCanvasContainer().addEventListener(n, e => { palce = e.touches.length; }, {passive: true});
  // igła kompasu zawsze pokazuje północ
  mapa.on('rotate', () => { $('kierunek').firstElementChild.style.transform = `rotate(${-mapa.getBearing()}deg)`; });
}
function pokazMnie(p) {
  if (!mapa) return;
  const gdzie = [p.coords.longitude, p.coords.latitude];
  $('wroc').hidden = false;
  if (!znacznik) {
    const el = document.createElement('div'); el.className = 'ja';
    el.innerHTML = '<svg viewBox="0 0 44 44"><path d="M22 3 37 39 22 31 7 39Z" fill="#1257e6" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
    znacznik = new maplibregl.Marker({element: el, rotationAlignment: 'map', pitchAlignment: 'map'}).setLngLat(gdzie).addTo(mapa);
    mapa.jumpTo({center: gdzie, zoom: 14.5});
  }
  znacznik.setLngLat(gdzie).setRotation(kurs ?? 0);
  if (sledz && !palce) mapa.easeTo({center: gdzie, ...obrot(), duration: 700});
}
let podpisTik = 0;
function podpisz(t) { $('podpis').textContent = t; $('podpis').hidden = false; clearTimeout(podpisTik); podpisTik = setTimeout(() => { $('podpis').hidden = true; }, 1800); }
$('wroc').onclick = () => { sledz = true; $('wroc').setAttribute('aria-pressed', true); if (ostatni) pokazMnie(ostatni); };
function ustawTryb(t) { tryb = t; $('kierunek').setAttribute('aria-pressed', t === 'jazda'); }
$('kierunek').onclick = () => {
  // z każdego obrotu najpierw wracam na północ, dopiero z północy włączam kierunek jazdy
  const naPolnocy = tryb !== 'jazda' && (!mapa || Math.abs(mapa.getBearing()) < 1);
  ustawTryb(naPolnocy ? 'jazda' : 'polnoc');
  if (tryb === 'jazda') { sledz = true; $('wroc').setAttribute('aria-pressed', true); }
  podpisz(tryb === 'polnoc' ? 'Północ u góry' : kurs == null ? 'Obrócę mapę, gdy ruszysz' : 'Kierunek jazdy u góry');
  mapa?.easeTo({...(sledz && ostatni ? {center: [ostatni.coords.longitude, ostatni.coords.latitude]} : {}), ...obrot(), ...(tryb === 'polnoc' ? {pitch: 0} : {}), duration: 500});
};

/* ---------- głos ---------- */
let polski = null;
const mowa = window.speechSynthesis;
const szukajGlosu = () => { polski = mowa?.getVoices().find(v => /^pl/i.test(v.lang)) || null; };
if (mowa) { szukajGlosu(); mowa.addEventListener?.('voiceschanged', szukajGlosu); }
function powiedz(t) {
  if (!mowa) return;
  const w = new SpeechSynthesisUtterance(t); w.lang = 'pl-PL'; if (polski) w.voice = polski;
  w.onstart = () => { if (proba) proba.glos++; };
  mowa.speak(w);
}

/* ---------- ekran, który nie gaśnie ---------- */
let blokada = null;
async function trzymajEkran() {
  if (!('wakeLock' in navigator)) return false;
  try { blokada = await navigator.wakeLock.request('screen'); return true; } catch { return false; }
}

/* ---------- GPS ---------- */
let ostatni = null, ostatniCzas = 0, nasluch = null, pytam = false, zgoda = true;
// ikona GPS: metry i kolor widać zawsze, pełny opis po naciśnięciu albo gdy trzeba coś zrobić
let opisDo = 0;
function stan(krotko, opis, k = '', pokaz = false) {
  $('metry').textContent = krotko; $('stan').className = k; $('stan').setAttribute('aria-label', opis);
  $('stanopis').textContent = opis; $('stanopis').hidden = !pokaz && Date.now() > opisDo;
}
$('stan').onclick = () => {
  const widac = !$('stanopis').hidden; opisDo = widac ? 0 : Date.now() + 4000;
  $('stanopis').textContent = $('stan').getAttribute('aria-label'); $('stanopis').hidden = widac;
  if (!widac) setTimeout(() => { if (Date.now() >= opisDo) $('stanopis').hidden = true; }, 4100);
};
function odleglosc(a, b) {
  const r = Math.PI / 180, dy = (b.latitude - a.latitude) * r, dx = (b.longitude - a.longitude) * r;
  const h = Math.sin(dy / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(dx / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
function pozycja(p) {
  const teraz = Date.now(), c = p.coords;
  let v = c.speed;
  if (v == null && ostatni && teraz > ostatniCzas) v = odleglosc(ostatni.coords, c) / ((teraz - ostatniCzas) / 1000);
  v = v || 0;
  if (v > 1.5 && c.heading != null && !Number.isNaN(c.heading)) kurs = c.heading;
  if (proba) zapiszPozycje(p, teraz);
  ostatni = p; ostatniCzas = teraz;
  $('kmh').textContent = Math.round(v * 3.6);
  const d = Math.round(c.accuracy);
  stan(`${d} m`, d <= 25 ? `GPS działa, dokładność ${d} m` : `GPS słaby, dokładność ${d} m`, d <= 25 ? 'dobrze' : 'uwaga');
  pokazMnie(p);
}
function bladGps(e) {
  if (e.code === 1) { zgoda = false; stan('brak', 'Brak zgody na położenie. Zezwól na nie w ustawieniach tej strony i odśwież ją.', 'zle', true); $('start').hidden = true; $('sprawdz').hidden = false; }
  else if (!ostatni) stan('…', 'Szukam satelitów. Wyjdź na otwartą przestrzeń.', 'uwaga', true);
}
const OPCJE = {enableHighAccuracy: true, maximumAge: 0, timeout: 20000};
function wlaczGps() {
  if (nasluch != null) navigator.geolocation.clearWatch(nasluch);
  nasluch = navigator.geolocation.watchPosition(p => { pozycja(p); if (!proba && !$('przed').hidden) { $('start').hidden = false; $('sprawdz').hidden = true; } }, bladGps, OPCJE);
}
$('sprawdz').onclick = async () => {
  if (!navigator.geolocation) { stan('brak', 'Ta przeglądarka nie obsługuje GPS-u.', 'zle', true); return; }
  zgoda = true; stan('…', 'Szukam położenia. Zezwól, gdy telefon zapyta.', 'uwaga', true);
  wlaczGps(); trzymajEkran();
  powiedz(polski || !mowa?.getVoices().length ? 'Cześć. Tak brzmi głos nawigacji.' : 'Test głosu.');
};

// pilnuje połączenia przez cały czas, nie tylko w trakcie próby
setInterval(() => {
  if (nasluch == null || !ostatni || !zgoda) return;
  const cisza = (Date.now() - ostatniCzas) / 1000;
  // na postoju telefon może milczeć, więc przed uznaniem przerwy dopytuję o położenie
  if (cisza > 5 && !pytam) {
    pytam = true;
    navigator.geolocation.getCurrentPosition(p => { pytam = false; pozycja(p); }, () => { pytam = false; }, {enableHighAccuracy: true, maximumAge: 0, timeout: 4000});
  }
  if (cisza > DOPUSZCZALNA) stan('brak', `Brak GPS od ${Math.round(cisza)} s`, 'zle');
}, 1000);

/* ---------- próba ---------- */
let proba = null, tik = null;
$('start').onclick = async () => {
  const t = Date.now();
  proba = {od: t, metry: 0, pozycji: 0, sumaDokl: 0, max: 0, zatrzyman: 0, ukryta: 0, glos: 0, minuta: 0, zgubiony: false, poprz: t, kotwica: ostatni?.coords || null};
  proba.ekran = await trzymajEkran();
  $('przed').hidden = true; $('jazda').hidden = false;
  powiedz('Próba rozpoczęta. Możesz jechać.');
  tik = setInterval(sekunda, 1000); sekunda();
};
function zapiszPozycje(p, teraz) {
  const przerwa = (teraz - proba.poprz) / 1000;
  proba.max = Math.max(proba.max, przerwa);
  if (przerwa > DOPUSZCZALNA) { proba.zatrzyman++; if (proba.zgubiony) powiedz('GPS wrócił.'); }
  proba.zgubiony = false; proba.poprz = teraz; proba.pozycji++; proba.sumaDokl += p.coords.accuracy;
  // kilometry liczę od ostatniego pewnego punktu, żeby drgania na postoju się nie sumowały
  if (p.coords.accuracy <= 30) {
    if (!proba.kotwica) proba.kotwica = p.coords;
    const d = odleglosc(proba.kotwica, p.coords);
    if (d > Math.max(12, p.coords.accuracy)) { proba.metry += d; proba.kotwica = p.coords; }
  }
}
function sekunda() {
  const teraz = Date.now(), s = (teraz - proba.od) / 1000, cisza = (teraz - proba.poprz) / 1000;
  $('czas').textContent = zegar(s);
  $('droga').textContent = pl(proba.metry / 1000, 1) + ' km';
  $('przerwa').textContent = Math.round(Math.max(proba.max, cisza)) + ' s';
  $('postep').firstElementChild.style.width = Math.min(100, s / CEL_MIN / 0.6) + '%';
  if (cisza > DOPUSZCZALNA && !proba.zgubiony) { proba.zgubiony = true; powiedz('Uwaga, zgubiłem GPS.'); wlaczGps(); }
  const m = Math.floor(s / 60);
  if (m > proba.minuta) {
    if (m >= CEL_MIN && proba.minuta < CEL_MIN) powiedz('Minęło dwadzieścia minut. Możesz się zatrzymać i zakończyć próbę.');
    else if (Math.floor(m / 5) > Math.floor(proba.minuta / 5)) powiedz(`Minęło ${m} minut.`);
    proba.minuta = m;
  }
  try { localStorage.setItem(KLUCZ, JSON.stringify({min: Math.floor(s / 60)})); } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { if (proba) proba.ukryta++; }
  else if (nasluch != null) { trzymajEkran(); }
});
$('stop').onclick = () => {
  clearInterval(tik);
  const teraz = Date.now(), s = (teraz - proba.od) / 1000, cisza = (teraz - proba.poprz) / 1000;
  if (cisza > DOPUSZCZALNA) proba.zatrzyman++;
  const w = {...proba, sek: s, max: Math.max(proba.max, cisza)};
  proba = null; try { localStorage.removeItem(KLUCZ); } catch {}
  pokazWynik(w);
};

/* ---------- wynik ---------- */
let wynik = null, slychac = 'bez odpowiedzi';
function pokazWynik(w) {
  wynik = w; slychac = 'bez odpowiedzi';
  document.querySelectorAll('#slychac button').forEach(b => b.setAttribute('aria-pressed', 'false'));
  $('jazda').hidden = true; $('wynik').hidden = false; $('tekst').hidden = true; $('kopiuj').textContent = 'Skopiuj wynik';
  const dosc = w.sek >= CEL_MIN * 60, czysto = !w.zatrzyman && w.pozycji > 0;
  $('werdykt').textContent = !czysto ? 'GPS się zatrzymywał' : dosc ? 'Telefon zdał próbę' : 'Na razie dobrze, ale za krótko';
  $('opis').textContent = !czysto
    ? (w.ukryta ? 'Strona była zasłonięta lub ekran zgasł. Powtórz próbę bez wychodzenia z niej.' : 'Wyślij mi wynik, poszukam przyczyny.')
    : dosc ? 'GPS nie zatrzymał się ani razu. Możemy budować dalej.' : `Do pełnej próby brakuje ${Math.ceil(CEL_MIN - w.sek / 60)} min.`;
  const poz = [['Czas', zegar(w.sek)], ['Droga', pl(w.metry / 1000, 1) + ' km'], ['Najdłuższa przerwa', Math.round(w.max) + ' s'],
    ['Zatrzymania GPS', w.zatrzyman], ['Dokładność', w.pozycji ? '±' + Math.round(w.sumaDokl / w.pozycji) + ' m' : 'brak'], ['Strona zasłonięta', w.ukryta + ' razy']];
  $('liczby').innerHTML = poz.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
document.querySelectorAll('#slychac button').forEach(b => b.onclick = () => {
  slychac = b.dataset.v; document.querySelectorAll('#slychac button').forEach(x => x.setAttribute('aria-pressed', x === b));
});
function raport() {
  const w = wynik;
  return ['Gruntówki, etap 1: próba telefonu', `Werdykt: ${$('werdykt').textContent}`, `Czas: ${zegar(w.sek)}`, `Droga: ${pl(w.metry / 1000, 1)} km`,
    `Najdłuższa przerwa GPS: ${Math.round(w.max)} s`, `Zatrzymania GPS: ${w.zatrzyman}`, `Odczyty: ${w.pozycji}`,
    `Średnia dokładność: ${w.pozycji ? Math.round(w.sumaDokl / w.pozycji) + ' m' : 'brak'}`, `Strona zasłonięta: ${w.ukryta}`,
    `Ekran podtrzymany: ${w.ekran ? 'tak' : 'nie'}`, `Głos: słychać ${slychac}, komunikaty ${w.glos}, polski głos ${polski ? 'tak' : 'nie'}`,
    `Telefon: ${navigator.userAgent}`].join('\n');
}
$('kopiuj').onclick = async () => {
  const t = raport(); $('tekst').value = t;
  try { await navigator.clipboard.writeText(t); $('kopiuj').textContent = 'Skopiowane, wklej w czacie'; }
  catch { $('tekst').hidden = false; $('tekst').select(); $('kopiuj').textContent = 'Zaznacz i skopiuj tekst poniżej'; }
};
$('nowa').onclick = () => { $('wynik').hidden = true; $('przed').hidden = false; $('przerwana').hidden = true; };

/* ---------- start strony ---------- */
try {
  const z = JSON.parse(localStorage.getItem(KLUCZ));
  if (z) { $('przerwana').hidden = false; $('przerwana').textContent = `Poprzednia próba urwała się po ${z.min} min, bo strona została zamknięta. Napisz mi o tym w czacie.`; localStorage.removeItem(KLUCZ); }
} catch {}
if (window.maplibregl) zrobMape(); else $('brakmapy').hidden = false;
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
