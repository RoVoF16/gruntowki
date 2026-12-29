'use strict';
// Miejsca w okolicy przy układaniu trasy: wybierasz rodzaje i promień, wszystkie widać na mapie, a dotknięte można dodać do trasy.
// Dane są te same co w wyszukiwarce (miejsca.json z OpenStreetMap), więc działa bez zasięgu.
const OKOLICA_ZAPIS = 'gruntowki-okolica', PROMIENIE = [10, 25, 50, 100];
const ZAMKI = /\b(zamek|zamku|zameczek|zamczysk|palac|dwor\b|dworek|ruin|twierdz|fort\b|grodzisk|warowni|baszt)/;
// nazwa, kolor znaczka, rysunek 48 × 48 (samo wypełnienie), które miejsca z bazy
const OKOLICE = {
  kemping: ['Kempingi', '#1f7a4d', 'M24 8 42 39H29l-5-10-5 10H6Z', m => m.r === 'kemping'],
  ognisko: ['Miejsca na ognisko', '#c26a00', 'M24 5q3 7 8 12t5 12a13 13 0 0 1-26 0q0-6 5-11 1 5 4 6 1-10 4-19Zm0 21q-5 5-5 9a5 5 0 0 0 10 0q0-4-5-9Z', m => m.r === 'ognisko'],
  widok: ['Punkty widokowe', '#1266a8', 'M24 11C13 11 6 24 6 24s7 13 18 13 18-13 18-13S35 11 24 11Zm0 5.500a7.500 7.500 0 1 1 0 15 7.500 7.500 0 0 1 0-15Zm0 4a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z', m => m.r === 'widok'],
  zamek: ['Zamki i pałace', '#8a3b12', 'M8 9h6v5h5V9h10v5h5V9h6v30H29V30a5 5 0 0 0-10 0v9H8Z', m => m.r === 'atrakcja' && ZAMKI.test(m.s.join(' '))],
  atrakcja: ['Inne atrakcje', '#6a3fa0', 'm24 6 5.300 11.500L42 19l-9.400 8.500L35.200 40 24 33.700 12.800 40l2.600-12.500L6 19l12.700-1.500Z', m => m.r === 'atrakcja' && !ZAMKI.test(m.s.join(' '))],
  jedzenie: ['Restauracje', '#c03a1e', 'M12 7h3v11h2V7h3v11h2V7h3v13q0 4-4 5v16h-5V25q-4-1-4-5ZM31 7q7 3 7 14v6h-3v14h-4Z', m => m.r === 'jedzenie'],
  paliwo: ['Stacje paliw', '#3a3a3a', 'M9 8h20v31H9Zm4 4v9h12v-9Zm18 4 7 6v13a4 4 0 0 1-8 0v-7h2.500v7a1.500 1.500 0 0 0 3 0V24l-6-5Z', m => m.r === 'paliwo'],
  swiatla: ['Kamery na światłach', '#b3200f', 'M16 5h16q3 0 3 3v32q0 3-3 3H16q-3 0-3-3V8q0-3 3-3Zm8 4a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9Zm0 11a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9Zm0 11a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9Z', m => m.r === 'swiatla']};
const okol = {r: [], km: 50, skad: 'ja', srodek: null, jest: [], ...wczytaj(OKOLICA_ZAPIS, {})};
okol.r = Array.isArray(okol.r) ? okol.r.filter(r => Object.hasOwn(OKOLICE, r)) : []; if (!PROMIENIE.includes(okol.km)) okol.km = 50;
okol.widac = false; okol.srodek = null; okol.jest = [];
const srodekMapy = () => mapa ? [mapa.getCenter().lng, mapa.getCenter().lat] : null;
// od miejsca, w którym stoję; gdy go nie znam, od startu trasy, a na końcu od środka mapy
const srodekOkolicy = () => okol.skad === 'mapa' && srodekMapy() || gdzieJa() || plan.start || srodekMapy();
// to samo miejsce bywa w OpenStreetMap i punktem, i obrysem; miejsca opisane jako nieistniejące pomijam
function wOkolicy(baza, r, o, km) {
  const l = [], byly = new Map();
  for (const m of baza.miejsca) {
    if (!OKOLICE[r][3](m)) continue; const d = metrow(m.p, o); if (d > km * 1000 || m.r === 'atrakcja' && ocena(m) < 0) continue;
    const te = byly.get(m.n) || []; if (te.some(p => metrow(p, m.p) < 150)) continue; te.push(m.p); byly.set(m.n, te); l.push({...m, d, o: r});
  }
  return l;
}

/* ---------- okienko wyboru ---------- */
let okolicaNr = 0;
async function odswiezOkolice() {
  const nr = ++okolicaNr;
  for (const b of $('okolicaRodzaje').children) b.setAttribute('aria-pressed', okol.r.includes(b.value));
  for (const b of $('okolicaKm').children) b.setAttribute('aria-pressed', +b.value === okol.km);
  for (const b of $('okolicaSkad').children) b.setAttribute('aria-pressed', b.value === okol.skad);
  $('okolicaSkad').firstElementChild.textContent = gdzieJa() ? 'Wokół mnie' : plan.start ? 'Wokół startu' : 'Wokół mnie'; $('okolicaSkad').firstElementChild.disabled = !gdzieJa() && !plan.start;
  let baza; $('okolicaInfo').textContent = baza_ ? '' : 'Wczytuję miejsca…';
  try { baza = await wczytajBaze(); } catch { if (nr === okolicaNr) $('okolicaInfo').textContent = 'Nie mam jeszcze listy miejsc w telefonie. Otwórz to okienko raz z zasięgiem, potem zadziała bez niego.'; return; }
  if (nr !== okolicaNr) return;
  const o = srodekOkolicy(); let razem = 0;
  for (const b of $('okolicaRodzaje').children) { const ile = o ? wOkolicy(baza, b.value, o, okol.km).length : 0; b.lastChild.textContent = pl(ile); if (okol.r.includes(b.value)) razem += ile; }
  $('okolicaInfo').textContent = baza.brak.length ? `Bez zasięgu brakuje: ${baza.brak.map(w => WOJE[w] || w).join(', ')}.` : '';
  $('okolicaPokaz').disabled = !razem; $('okolicaPokaz').textContent = !okol.r.length ? 'Wybierz rodzaj miejsc' : razem ? `Pokaż na mapie (${pl(razem)})` : 'Nic tu nie ma, zwiększ promień';
}
for (const [r, [n, kolor, rys]] of Object.entries(OKOLICE)) {
  const b = document.createElement('button'), s = document.createElement('span'), i = document.createElement('i'); b.type = 'button'; b.value = r;
  b.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="${kolor}" stroke="#fff" stroke-width="2"/><path transform="translate(9 9) scale(.625)" d="${rys}" fill="#fff" fill-rule="evenodd"/></svg>`;
  s.textContent = n; b.append(s, i); b.onclick = () => { okol.r = okol.r.includes(r) ? okol.r.filter(x => x !== r) : [...okol.r, r]; zapiszOkolice(); }; $('okolicaRodzaje').append(b);
}
for (const km of PROMIENIE) { const b = document.createElement('button'); b.type = 'button'; b.value = km; b.textContent = km + ' km'; b.onclick = () => { okol.km = km; zapiszOkolice(); }; $('okolicaKm').append(b); }
for (const b of $('okolicaSkad').children) b.onclick = () => { okol.skad = b.value; zapiszOkolice(); };
function zapiszOkolice() { zachowaj(OKOLICA_ZAPIS, {r: okol.r, km: okol.km}); odswiezOkolice(); }
function otworzOkolice() { if (!gdzieJa() && !plan.start) okol.skad = 'mapa'; $('okolica').showModal(); odswiezOkolice(); }
$('okolicaPlan').onclick = $('okolicaZmien').onclick = otworzOkolice;
$('okolicaZamknij').onclick = () => $('okolica').close();
$('okolicaPokaz').onclick = async () => {
  const baza = await wczytajBaze().catch(() => null), o = srodekOkolicy(); if (!baza || !o) return;
  $('okolica').close(); schowajPodglad(); okol.srodek = o; okol.jest = okol.r.flatMap(r => wOkolicy(baza, r, o, okol.km)); okol.widac = true;
  ustawPlan(1);        // zwijam panel do nagłówka, żeby było widać mapę
  rysujOkolice(); if (!mapa) return;
  const dx = okol.km * 1000 / JX, dy = okol.km * 1000 / JY; sledz = false; $('wroc').setAttribute('aria-pressed', false);
  mapa.fitBounds([[o[0] - dx, o[1] - dy], [o[0] + dx, o[1] + dy]], {padding: poziomo() ? margines() : {top: 120, bottom: zajete() + 20, left: 16, right: 16}, duration: 700, pitch: 0, bearing: 0});
};
$('okolicaUkryj').onclick = () => { okol.widac = false; okol.jest = []; schowajPodglad(); rysujOkolice(); ustawPlan(null); };

/* ---------- na mapie ---------- */
function znaczekOkolicy(r) {
  const c = document.createElement('canvas'), k = c.getContext('2d'); c.width = c.height = 68; k.scale(68 / 34, 68 / 34);
  k.beginPath(); k.arc(17, 17, 15, 0, 7); k.fillStyle = OKOLICE[r][1]; k.fill(); k.lineWidth = 2.5; k.strokeStyle = '#fff'; k.stroke();
  k.translate(7.4, 7.4); k.scale(.4, .4); k.fillStyle = '#fff'; k.fill(new Path2D(OKOLICE[r][2]), 'evenodd'); return k.getImageData(0, 0, 68, 68);
}
// liczbę w grupie rysuję sam, bo napisy mapy wymagają czcionek z sieci
function znaczekGrupy(ile) {
  const n = 40 + 6 * Math.min(4, String(ile).length), c = document.createElement('canvas'), k = c.getContext('2d'); c.width = c.height = n * 2; k.scale(2, 2);
  k.beginPath(); k.arc(n / 2, n / 2, n / 2 - 2, 0, 7); k.fillStyle = '#1b1611'; k.fill(); k.lineWidth = 3; k.strokeStyle = '#ffc247'; k.stroke();
  k.fillStyle = '#fff'; k.font = `700 ${ile > 999 ? 15 : 18}px system-ui,sans-serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(ile, n / 2, n / 2 + 1); return k.getImageData(0, 0, n * 2, n * 2);
}
function rysujOkolice() {
  const widac = okol.widac && plan.otwarty; $('okolicaPasek').hidden = !widac; document.body.classList.toggle('okolicuje', widac);
  if (widac) $('okolicaTekst').textContent = `${pl(okol.jest.length)} ${okol.jest.length === 1 ? 'miejsce' : /[2-4]$/.test(okol.jest.length) && !/1[2-4]$/.test(okol.jest.length) ? 'miejsca' : 'miejsc'} do ${okol.km} km`;
  $('okolicaPlanTekst').textContent = okol.widac ? 'Miejsca na mapie: ' + okol.r.map(r => OKOLICE[r][0].toLowerCase()).join(', ') : 'Pokaż miejsca w okolicy';
  if (!mapa?.getSource?.('drogi')) return;
  const f = features => ({type: 'FeatureCollection', features}), dane = f(widac ? okol.jest.map((m, i) => ({type: 'Feature', properties: {i, o: 'ok-' + m.o}, geometry: {type: 'Point', coordinates: m.p}})) : []);
  const krag = f(widac ? [{type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: Array.from({length: 73}, (_, i) => { const a = i / 36 * Math.PI, m = okol.km * 1000; return [okol.srodek[0] + Math.sin(a) * m / JX, okol.srodek[1] + Math.cos(a) * m / JY]; })}}] : []);
  if (mapa.getSource('okolica')) { mapa.getSource('okolica').setData(dane); mapa.getSource('okolica-krag').setData(krag); return; }
  if (!widac) return;
  for (const r of Object.keys(OKOLICE)) mapa.addImage('ok-' + r, znaczekOkolicy(r), {pixelRatio: 2});
  mapa.on('styleimagemissing', e => { const n = /^ile-(\d+)$/.exec(e.id); if (n && !mapa.hasImage(e.id)) mapa.addImage(e.id, znaczekGrupy(+n[1]), {pixelRatio: 2}); });
  mapa.addSource('okolica-krag', {type: 'geojson', data: krag}); mapa.addSource('okolica', {type: 'geojson', data: dane, cluster: true, clusterRadius: 46, clusterMaxZoom: 12});
  mapa.addLayer({id: 'okolica-krag', type: 'line', source: 'okolica-krag', paint: {'line-color': '#ffc247', 'line-width': 3, 'line-dasharray': [3, 2]}});
  mapa.addLayer({id: 'okolica-grupy', type: 'symbol', source: 'okolica', filter: ['has', 'point_count'], layout: {'icon-image': ['concat', 'ile-', ['to-string', ['get', 'point_count']]], 'icon-allow-overlap': true}});
  mapa.addLayer({id: 'okolica', type: 'symbol', source: 'okolica', filter: ['!', ['has', 'point_count']], layout: {'icon-image': ['get', 'o'], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, .85, 13, 1.1]}});
}
// dotknięcie: grupa się rozwija, a pojedyncze miejsce pokazuje nazwę i przyciski; true, gdy palec w coś trafił
function dotknijOkolicy({x, y}) {
  if (!okol.widac || !mapa?.getLayer?.('okolica')) return false;
  const t = mapa.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], {layers: ['okolica', 'okolica-grupy']}); if (!t.length) return false;
  const d = q => { const p = mapa.project(q.geometry.coordinates); return Math.hypot(p.x - x, p.y - y); }, f = t.sort((a, b) => d(a) - d(b))[0];
  if (f.properties.point_count) { mapa.getSource('okolica').getClusterExpansionZoom(f.properties.cluster_id).then(z => mapa.easeTo({center: f.geometry.coordinates, zoom: Math.max(z, mapa.getZoom() + 1) + .2, duration: 500})).catch(() => {}); return true; }
  const m = okol.jest[f.properties.i], tu = skadLicze(); if (!m) return false;
  pokazMiejsce(m, true); const s = document.createElement('span'), rodzaj = RODZAJE[m.r][0], km = metrow(m.p, tu);
  s.textContent = [m.r !== 'swiatla' && uprosc(rodzaj) !== uprosc(m.n) && rodzaj, m.gdzie, `${metryDo(km)} w linii prostej`, m.r === 'ognisko' && 'w suszę sprawdź zakaz wstępu do lasu'].filter(Boolean).join(', '); $('podgladNazwa').append(s); return true;
}
