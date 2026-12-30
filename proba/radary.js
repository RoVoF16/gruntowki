'use strict';
// Czerwony licznik, piknięcia, fotoradary i odcinkowe pomiary prędkości.
// radary.json: radary = [długość, szerokość (×100000), ograniczenie, kierunek jazdy albo null], odcinki = [ograniczenie, przyrosty współrzędnych…]
const PIK = 'gruntowkiproba-pik';
let radary = null, pikaj = true, dzwiek = null;
try { pikaj = localStorage.getItem(PIK) !== '0'; } catch {}
// przeglądarka pozwala na dźwięk dopiero po pierwszym dotknięciu strony
for (const n of ['pointerdown', 'click']) addEventListener(n, () => { try { dzwiek ||= new (window.AudioContext || window.webkitAudioContext)(); if (dzwiek.state !== 'running') dzwiek.resume(); } catch {} }, {passive: true});
function pik(ton, rodzaj) {
  if (!pikaj || rodzaj && !ust[rodzaj] || !dzwiek || dzwiek.state !== 'running') return;
  // łagodny, równy ton o średniej wysokości: słychać go w aucie, ale nie świdruje w uszach
  const t = dzwiek.currentTime, o = dzwiek.createOscillator(), g = dzwiek.createGain();
  o.frequency.value = ton;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9, t + .012); g.gain.setValueAtTime(.9, t + .13); g.gain.linearRampToValueAtTime(0, t + .19);
  o.connect(g).connect(dzwiek.destination); o.start(t); o.stop(t + .2);
}
// kilka tonów jeden po drugim: [wysokość, sekundy]
function melodia(tony, rodzaj) {
  if (!pikaj || rodzaj && !ust[rodzaj] || !dzwiek || dzwiek.state !== 'running') return;
  let t = dzwiek.currentTime;
  for (const [ton, s] of tony) { const o = dzwiek.createOscillator(), g = dzwiek.createGain(); o.frequency.value = ton; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9, t + .012); g.gain.setValueAtTime(.9, t + s - .05); g.gain.linearRampToValueAtTime(0, t + s); o.connect(g).connect(dzwiek.destination); o.start(t); o.stop(t + s + .02); t += s; }
}
const DZWIEKI = {odcinekOd: [[780, .15], [1170, .22]], odcinekDo: [[1170, .15], [780, .22]], fotoradar: [[1320, .09], [1320, .09], [1760, .16]]};
const pokazPik = () => $('pikaj').setAttribute('aria-checked', pikaj);
$('pikaj').onclick = () => { pikaj = !pikaj; try { localStorage.setItem(PIK, pikaj ? '1' : '0'); } catch {} pokazPik(); pik(1400); };
pokazPik();

/* ---------- przekroczenie prędkości ---------- */
let zaSzybko = 0, pikniete = false;
function pilnujPredkosci(kmh) {
  $('kmh').classList.toggle('zaszybko', limit > 0 && kmh > limit);
  // jedno piknięcie po przekroczeniu o ponad 10 km/h; następne dopiero, gdy najpierw zwolnisz
  if (!limit || kmh <= limit + 5) { zaSzybko = 0; pikniete = false; return; }
  zaSzybko = kmh > limit + 10 ? zaSzybko + 1 : 0;
  if (zaSzybko >= 2 && !pikniete) { pikniete = true; pik(1400, 'pikPredkosc'); }
}

/* ---------- fotoradary i odcinki ---------- */
const MX = 111320 * Math.cos(51 * Math.PI / 180) / 1e5, MY = 1.1132;
async function wczytajRadary() {
  const d = await (await fetch('../radary.json')).json();
  const odcinki = d.odcinki.map(([v, ...l]) => {
    const p = []; let x = 0, y = 0, m = 0;
    for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; if (p.length) m += Math.hypot((x - p[p.length - 1].x) * MX, (y - p[p.length - 1].y) * MY); p.push({x, y, m}); }
    return {v, p, dl: m};
  });
  // kamery na światłach i przejazdach kolejowych ostrzegają tak samo jak fotoradary; nie mają limitu, a kierunku nie znam
  const s = await fetch('../punkty.json').then(o => o.json()).catch(() => ({k: [], d: []})), swiatla = s.d.filter(q => s.k[q[0]] === 'swiatla').map(([, n, , x, y]) => ({x, y, v: 0, k: null, n: /przeje/.test(n) ? 'Kamera na przejeździe' : n}));
  radary = {punkty: [...d.radary.map(([x, y, v, k]) => ({x, y, v, k})), ...swiatla], odcinki};
}
const kat = (a, b) => Math.abs((a - b + 540) % 360 - 180);
// radar przede mną i na mojej drodze: w stronę jazdy, blisko osi, pilnuje mojego kierunku
function radarPrzedemna(c, zasieg) {
  const px = c.longitude * 1e5, py = c.latitude * 1e5, r = kurs * Math.PI / 180; let naj = null;
  for (const q of radary.punkty) {
    const dx = (q.x - px) * MX, dy = (q.y - py) * MY, wprzod = dx * Math.sin(r) + dy * Math.cos(r), wbok = Math.abs(dx * Math.cos(r) - dy * Math.sin(r));
    if (wprzod < 5 || wprzod > zasieg || wbok > 25 + wprzod * .3 || (q.k != null && kat(q.k, kurs) > 55)) continue;
    if (!naj || wprzod < naj.d) naj = {q, d: Math.hypot(dx, dy)};
  }
  return naj;
}
// gdzie jestem na odcinku pomiaru: ile metrów od początku, albo null, gdy to nie ta droga
function naOdcinku(o, c) {
  const px = c.longitude * 1e5, py = c.latitude * 1e5; let ile = 40, m = null;
  for (let i = 1; i < o.p.length; i++) {
    const a = o.p[i - 1], b = o.p[i], dx = (b.x - a.x) * MX, dy = (b.y - a.y) * MY, dl = b.m - a.m; if (!dl) continue;
    if (kat(Math.atan2(dx, dy) * 180 / Math.PI, kurs) > 50) continue;
    const ax = (px - a.x) * MX, ay = (py - a.y) * MY, t = (ax * dx + ay * dy) / (dl * dl);
    if (t < -.0001 && i === 1 || t > 1.0001 && i === o.p.length - 1) continue;
    const s = Math.max(0, Math.min(1, t)), d = Math.hypot(ax - s * dx, ay - s * dy);
    if (d < ile) { ile = d; m = a.m + s * dl; }
  }
  return m;
}
// chwilowy komunikat z obrazkiem, sam znika
let komunikatTik = 0;
function komunikat(rys, tytul, opis, klasa = '', ms = 5000) {
  $('ocenaRys').innerHTML = rys; $('ocenaTytul').textContent = tytul; $('ocenaOpis').textContent = opis; $('ocena').className = klasa; $('ocena').hidden = false;
  clearTimeout(komunikatTik); komunikatTik = setTimeout(() => { $('ocena').hidden = true; }, ms);
}
// fotoradary i kamery odcinkowe nie rejestrują przekroczeń do 10 km/h włącznie (art. 129h Prawa o ruchu drogowym); gdy przepisy się zmienią, wystarczy poprawić tę liczbę
const TOLERANCJA = 10, MINKA = zla => `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="${zla ? '#ff8a6b' : '#ffc247'}"/><g fill="#1b1611"><circle cx="16.500" cy="19" r="3"/><circle cx="31.500" cy="19" r="3"/></g><path d="${zla ? 'M14 35q10-9 20 0' : 'M13 28q11 13 22 0'}" fill="none" stroke="#1b1611" stroke-width="3.500" stroke-linecap="round"/></svg>`;
const BRAWO = ['Brawo, wzorowa jazda!', 'Super, bez mandatu!', 'Tak trzymaj!']; let brawoNr = 0;
function ocen(co, kmh, lim) {
  if (!ust.ocenaRadar || !lim) return;
  const ile = Math.round(kmh), ponad = ile - lim, wynik = `${co}: ${ile} przy limicie ${lim}`;
  if (ponad <= 0) komunikat(MINKA(false), BRAWO[brawoNr++ % BRAWO.length], wynik, 'dobra');
  else if (ponad <= TOLERANCJA) komunikat(MINKA(false), 'Udało się!', `Ale trochę za szybko. ${wynik}`, 'dobra');
  else komunikat(MINKA(true), 'Przykro, za szybko', `${wynik}. Uważaj następnym razem`, 'zla', 6000);
}
// fotoradar minięty: przed chwilą był tuż przede mną, a teraz leży za mną
let mijany = null;
function pilnujMijania(a, c, v) {
  if (a && a.d < 170) { mijany = {q: a.q, v, k: kurs}; return; }
  if (!mijany) return;
  const dx = (mijany.q.x - c.longitude * 1e5) * MX, dy = (mijany.q.y - c.latitude * 1e5) * MY, r = mijany.k * Math.PI / 180, wprzod = dx * Math.sin(r) + dy * Math.cos(r), wbok = Math.abs(dx * Math.cos(r) - dy * Math.sin(r));
  if (Math.hypot(dx, dy) > 250) { mijany = null; return; }
  if (wprzod < 5 && wbok < 45) { const m = mijany; mijany = null; melodia(DZWIEKI.fotoradar, 'pikRadar'); ocen('Fotoradar', (m.v + v) / 2 * 3.6, m.q.v); }
}
let pomiar = null, ostrzezony = null, poza = 0;
const metryDo = d => d >= 1000 ? pl(d / 1000, 1) + ' km' : Math.max(10, Math.round(d / 10) * 10) + ' m';
function pokazAlarm(rodzaj, tytul, opis, zle) {
  $('alarm').hidden = !rodzaj; if (!rodzaj) return;
  $('alarmTytul').textContent = tytul; $('alarmOpis').textContent = opis; $('alarm').classList.toggle('zle', !!zle);
}
function pilnujRadarow(c, v, teraz) {
  if (!radary || kurs == null) return;
  // odcinek trwa: średnia od wjazdu, także na postoju
  if (pomiar) {
    const m = v < 1.5 ? pomiar.m : naOdcinku(pomiar.o, c);
    // odczyty są co sekundę, więc koniec odcinka wypada zwykle między nimi
    if (m == null ? pomiar.m > pomiar.o.dl - Math.max(80, v * 3) : m >= pomiar.o.dl - 8) {
      const p = pomiar; pomiar = null; poza = 0; pokazAlarm(''); melodia(DZWIEKI.odcinekDo, 'pikRadar');
      // średnią znam tylko wtedy, gdy widziałem cały odcinek od początku
      const s = m == null ? (p.kiedy - p.od) / 1000 + (p.o.dl - p.m) / Math.max(v, 3) : (teraz - p.od) / 1000; if (p.m0 < 150 && s > 3) ocen('Średnia na odcinku', (p.o.dl - p.m0) / s * 3.6, p.o.v); return;
    }
    if (m == null && ++poza >= 4) { pomiar = null; poza = 0; pokazAlarm(''); return; }
    if (m != null) { poza = 0; pomiar.kiedy = teraz; }
    if (m != null) pomiar.m = Math.max(pomiar.m, m);
    const s = (teraz - pomiar.od) / 1000, sr = s > 3 ? Math.round((pomiar.m - pomiar.m0) / s * 3.6) : Math.round(v * 3.6);
    pokazAlarm('o', `Średnia ${sr} km/h`, `limit ${pomiar.o.v}, zostało ${metryDo(pomiar.o.dl - pomiar.m)}`, sr > pomiar.o.v);
    if (sr > pomiar.o.v && !pomiar.pik) { pomiar.pik = true; pik(1050, 'pikRadar'); } else if (sr <= pomiar.o.v - 2) pomiar.pik = false;
    return;
  }
  if (v < 2.5) return;
  for (const o of radary.odcinki) {
    const m = naOdcinku(o, c);
    if (m != null && m < o.dl - 30) { pomiar = {o, m, m0: m, od: teraz, kiedy: teraz, pik: false}; melodia(DZWIEKI.odcinekOd, 'pikRadar'); ostrzezony = o; mijany = null; return; }
  }
  const zasieg = Math.max(300, v * 14);
  let a = radarPrzedemna(c, zasieg), nazwa = a?.q.n || 'Fotoradar'; pilnujMijania(a, c, v);
  for (const o of radary.odcinki) {
    const p = o.p[0], n = o.p[1], k = Math.atan2((n.x - p.x) * MX, (n.y - p.y) * MY) * 180 / Math.PI, r = kurs * Math.PI / 180;
    const dx = (p.x - c.longitude * 1e5) * MX, dy = (p.y - c.latitude * 1e5) * MY, w = dx * Math.sin(r) + dy * Math.cos(r), b = Math.abs(dx * Math.cos(r) - dy * Math.sin(r));
    if (w > 0 && w < zasieg && b < 25 + w * .3 && kat(k, kurs) < 50 && (!a || w < a.d)) { a = {q: o, d: w}; nazwa = 'Odcinkowy pomiar'; }
  }
  if (!a) { pokazAlarm(''); ostrzezony = null; return; }
  // jedno piknięcie na radar
  if (ostrzezony !== a.q) { ostrzezony = a.q; pik(1050, 'pikRadar'); }
  pokazAlarm('r', nazwa, `za ${metryDo(a.d)}` + (a.q.v ? `, limit ${a.q.v}` : ''), a.q.v && v * 3.6 > a.q.v + 1);
}
function jazda(c, v, teraz) { pilnujPredkosci(Math.round(v * 3.6)); pilnujRadarow(c, v, teraz); }

/* ---------- radary na mapie ---------- */
function obrazek(odc, swiatla) {
  const k = document.createElement('canvas'); k.width = k.height = 60; const g = k.getContext('2d');
  g.beginPath(); g.arc(30, 30, 27, 0, 7); g.fillStyle = '#1b1611'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff6e2'; g.stroke();
  g.fillStyle = g.strokeStyle = '#ffc247';
  if (swiatla) { g.fillRect(20, 11, 20, 38); for (const [y, k] of [[18, '#e5371f'], [30, '#1b1611'], [42, '#1b1611']]) { g.beginPath(); g.arc(30, y, 5, 0, 7); g.fillStyle = k; g.fill(); } }
  else if (odc) { g.font = '700 32px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ø', 30, 31); }
  else { g.fillRect(14, 22, 32, 20); g.fillRect(23, 17, 14, 6); g.beginPath(); g.arc(30, 32, 7, 0, 7); g.fillStyle = '#1b1611'; g.fill(); }
  return g.getImageData(0, 0, 60, 60);
}
function dodajRadary() {
  if (!radary || !mapa || mapa.getSource('radary')) return;
  const f = (r, g) => ({type: 'Feature', properties: {r}, geometry: g}), xy = p => [p.x / 1e5, p.y / 1e5];
  const miejsca = [...new Map(radary.punkty.map(p => [p.x + ',' + p.y, p])).values()];
  mapa.addImage('radar', obrazek(false), {pixelRatio: 2}); mapa.addImage('pomiar', obrazek(true), {pixelRatio: 2}); mapa.addImage('swiatla', obrazek(false, true), {pixelRatio: 2});
  mapa.addSource('radary', {type: 'geojson', data: {type: 'FeatureCollection', features: [...miejsca.map(p => f(p.n ? 'swiatla' : 'radar', {type: 'Point', coordinates: xy(p)})),
    ...radary.odcinki.flatMap(o => [f('pomiar', {type: 'Point', coordinates: xy(o.p[0])}), f('linia', {type: 'LineString', coordinates: o.p.map(xy)})])]}});
  mapa.addLayer({id: 'radary-linie', type: 'line', source: 'radary', filter: ['==', ['get', 'r'], 'linia'], minzoom: 9, paint: {'line-color': '#ffc247', 'line-width': 3, 'line-gap-width': ['interpolate', ['linear'], ['zoom'], 9, 2, 16, 14], 'line-opacity': .9}});
  mapa.addLayer({id: 'radary', type: 'symbol', source: 'radary', filter: ['!=', ['get', 'r'], 'linia'], minzoom: 9, layout: {'icon-image': ['get', 'r'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, .55, 14, 1], 'icon-allow-overlap': true}});
}
