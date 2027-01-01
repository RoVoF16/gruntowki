'use strict';
// Ekran dzienny: mapa z cieniowaniem, drogi według tego, czy wolno jechać, prędkość, wysokość i nachylenie.
// Próba telefonu z etapu 1 jest w menu.
const CEL_MIN = 20;          // tyle ma trwać próba
const DOPUSZCZALNA = 10;     // dłuższa przerwa GPS (w sekundach) oznacza, że się zatrzymał
const KLUCZ = 'gruntowkiproba-proba';
const WERSJA = 29.9;
const $ = id => document.getElementById(id);
const pl = (x, m = 0) => x.toLocaleString('pl-PL', {minimumFractionDigits: m, maximumFractionDigits: m});
const zegar = s => { s = Math.floor(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/* ---------- mapa ---------- */
// tryb obrotu mapy: 'polnoc' (północ u góry), 'jazda' (kierunek jazdy u góry), 'reczny' (obrócona palcami)
let mapa = null, znacznik = null, sledz = true, tryb = 'polnoc', kurs = null, palce = 0, celZoom = null, zoomDo = 0;
const RZEZBA = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const KOLORY = {wolno: '#1fa04e', niepewna: '#f2a900', zakaz: '#b3200f'};
const obrot = () => tryb === 'polnoc' ? {bearing: 0} : tryb === 'jazda' && kurs != null ? {bearing: kurs} : {};
// pochylenie zmieniają tylko dwa palce kierowcy; w zakręcie mapa kładzie się na chwilę mocniej i wraca do niego
const POCHYL = 'gruntowkiproba-pochylenie', W_ZAKRECIE = 20;
let pochyl = 0, jechalem = 0; try { pochyl = Math.max(0, Math.min(60, Number(localStorage.getItem(POCHYL)) || 0)); } catch {}
const pochylenie = () => Math.min(60, pochyl + (wZakrecie() ? W_ZAKRECIE : 0));
const jade = () => !plan.otwarty && (tryb === 'jazda' || !!jazdaPo?.wTrasie || Date.now() - jechalem < 60000);
// gdzie na ekranie stoi strzałka: w czasie jazdy nisko, w 1/4 odsłoniętej mapy, żeby widać było drogę przed autem; gdy jadę w dół ekranu, odwrotnie
function kotwica_() {
  const p = poziomo(), dol = $('dol').getBoundingClientRect(), okno = $('skret').hidden ? null : $('skret').getBoundingClientRect();
  const k = p ? {gora: 12, dol: innerHeight - 12, lewo: 72, prawo: dol.left} : {gora: Math.max(60, okno?.bottom || 0), dol: dol.top, lewo: 12, prawo: innerWidth - 70};
  const x = p ? (k.lewo + k.prawo) / 2 : innerWidth / 2;
  if (!jade()) return {...k, x, y: innerHeight / 2 - (p ? 0 : 40)};
  const w = kurs == null || tryb === 'jazda' ? 1 : Math.max(-1, Math.min(1, 1 + 2 * Math.cos((kurs - (tryb === 'polnoc' ? 0 : mapa.getBearing())) * Math.PI / 180)));
  return {...k, x, y: (k.gora + k.dol) / 2 + (k.dol - k.gora) * (p ? .32 : .25) * w};
}
const widok = () => { const k = kotwica_(); return {...obrot(), pitch: pochylenie(), offset: [Math.round(k.x - innerWidth / 2), Math.round(k.y - innerHeight / 2)]}; };

// podkład w kolorach ziemi: przemalowuję gotowy styl OpenFreeMap
const USUN = /^(natural_earth|park|poi_|building-3d|landuse_(pitch|track|cemetery|hospital|school))/;
const MALUJ = [
  [/^background$/, {'background-color': '#d9c69c'}],
  [/^landuse_residential$/, {'fill-color': '#c9b48c'}],
  [/^landcover_wood$/, {'fill-color': '#8a965c', 'fill-opacity': .8}],
  [/^landcover_grass$/, {'fill-color': '#b9b77d', 'fill-opacity': .5}],
  [/^waterway_(tunnel|river|other)$/, {'line-color': '#5d8c9c'}],
  [/^water$/, {'fill-color': '#7ba3ae'}],
  [/^building$/, {'fill-color': '#b09a74', 'fill-outline-color': '#94805d'}],
  [/^(road|bridge|tunnel)_(service_track|path_pedestrian)(_casing)?$/, {'line-color': '#a8946b'}],
  [/^(road|bridge|tunnel)_.*_casing$/, {'line-color': '#fff6e2'}],
  [/^(road|bridge|tunnel)_(major_|transit_)?rail/, {'line-color': '#85775f'}],
  [/^(road|bridge|tunnel)_(motorway|trunk_primary)/, {'line-color': '#54504a'}],
  [/^(road|bridge|tunnel)_(minor|street|link|secondary)/, {'line-color': '#6b6862'}],
];
const SCIEZKI = /^road_(service_track|path_pedestrian)/;
async function styl() {
  try {
    const o = await fetch('https://tiles.openfreemap.org/styles/liberty');
    if (!o.ok) throw 0;
    const s = await o.json();
    s.layers = s.layers.filter(w => !USUN.test(w.id));
    for (const w of s.layers) {
      const m = MALUJ.find(([wzor]) => wzor.test(w.id));
      if (m) w.paint = {...w.paint, ...m[1]};
      if (w.type === 'symbol' && w.paint?.['text-color']) Object.assign(w.paint, {'text-color': '#2b2118', 'text-halo-color': '#f4e8cb', 'text-halo-width': 1.6});
    }
    s.sources.rzezba = {type: 'raster-dem', tiles: [RZEZBA], tileSize: 256, maxzoom: 13,
      // wysokości trzy razy większe niż naprawdę, bo inaczej łagodnych wzgórz w ogóle nie widać
      encoding: 'custom', redFactor: 768, greenFactor: 3, blueFactor: 3 / 256, baseShift: 98304,
      attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Rzeźba: Tilezen, EU-DEM, SRTM</a>'};
    const i = s.layers.findIndex(w => /^waterway_/.test(w.id));
    s.layers.splice(i < 0 ? 1 : i, 0, {id: 'cienie', type: 'hillshade', source: 'rzezba',
      paint: {'hillshade-exaggeration': .8, 'hillshade-shadow-color': '#3d2b15', 'hillshade-highlight-color': '#fff1cf', 'hillshade-accent-color': '#6b5230'}});
    // ścieżki pod wszystkie inne drogi, żeby obszary działek mogły je zasłonić, a ulic już nie
    const sciezki = s.layers.filter(w => SCIEZKI.test(w.id)); s.layers = s.layers.filter(w => !SCIEZKI.test(w.id));
    const d = s.layers.findIndex(w => /^road_/.test(w.id)); s.layers.splice(d < 0 ? s.layers.length : d, 0, ...sciezki);
    return s;
  } catch {
    // bez zasięgu: samo tło, a na nim drogi zapisane w telefonie
    $('brakmapy').hidden = false;
    return {version: 8, sources: {}, layers: [{id: 'background', type: 'background', paint: {'background-color': '#d9c69c'}}]};
  }
}
// drogi-klasy.json: linie według statusu i nawierzchni; przyrosty współrzędnych pomnożone przez 100000
const rozpakuj = l => { let x = 0, y = 0; const o = []; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; o.push([x / 1e5, y / 1e5]); } return o; };
// dane dróg: d3/województwo/…: zielone drogi w całości, reszta w kafelkach 0,2° × 0,125°, pobieranych tam, gdzie patrzysz albo jedziesz
// spis7.json: {województwo: [nazwy kafelków]}; kafelek na granicy jest w każdym z województw osobno, a tu składam go w całość
const DANE = '../d3/', KX = .2, KY = .125, NA_MAPIE = 16, WOJE = {ds: 'Dolny Śląsk', op: 'Opolskie', lb: 'Lubuskie', wk: 'Wielkopolska', sl: 'Śląskie', ld: 'Łódzkie', mp: 'Małopolska'};
let spis = null;
const kafelki = new Map();      // nazwa → obietnica z zawartością
const nazwaK = (x, y) => Math.floor(x / KX + 1e-9) + '_' + Math.floor(y / KY + 1e-9);
// drogi wydane drugi raz (doszły zielone) mają w adresie numer wydania, bo raz pobrane pliki telefon trzyma na stałe; to samo w trasa.js
const WYDANIE = {lb: 2, sl: 2, ld: 2, mp: 2}, adresD = n => DANE + n + (/^((lb|sl|ld)\/(siec|granica|wymiary|wolno|\d)|mp\/(siec|granica|wymiary))/.test(n) ? '?w=' + WYDANIE[n.slice(0, 2)] : '');
const wezPlik = n => fetch(adresD(n)).then(o => { if (!o.ok) throw 0; return o.json(); });
// kafelek → województwa, które go mają
const wezSpis = () => spis ||= wezPlik('spis7.json').then(d => { const s = new Map(); for (const [w, l] of Object.entries(d)) for (const n of l) s.set(n, [...(s.get(n) || []), w]); return s; }).catch(e => { spis = null; throw e; });
const plikiK = (s, n) => (s.get(n) || []).map(w => w + '/' + n + '.json');
function zlacz(l) {
  if (l.length === 1) return l[0];
  const o = {}, dodaj = (g, d) => { for (const [k, v] of Object.entries(d)) if (k === 'p' && g === o) dodaj(o.p ||= {}, v); else (g[k] ||= []).push(...v); };
  for (const d of l) dodaj(o, d); return o;
}
function kafelek(n) {
  if (!kafelki.has(n)) {
    if (kafelki.size > 40) kafelki.delete(kafelki.keys().next().value);
    kafelki.set(n, wezSpis().then(s => Promise.allSettled(plikiK(s, n).map(wezPlik))).then(l => {
      const jest = l.filter(o => o.status === 'fulfilled').map(o => o.value); if (jest.length < l.length) kafelki.delete(n);
      if (!jest.length) throw 0; return zlacz(jest);
    }).catch(e => { kafelki.delete(n); throw e; }));
  }
  return kafelki.get(n);
}
// zielone drogi i ogródki działkowe województw, które widać na mapie albo przez które jadę
const wojNaMapie = new Map();   // województwo → {zielone, dzialki}
async function dociagnijWoj(x0, y0, x1, y1) {
  if (!mapa?.getSource?.('wolno')) return;
  const s = await wezSpis(), chce = new Set(); for (const [n, l] of s) { const [i, j] = n.split('_').map(Number); if (i * KX < x1 && (i + 1) * KX > x0 && j * KY < y1 && (j + 1) * KY > y0) l.forEach(w => chce.add(w)); }
  await Promise.all([...chce].filter(w => !wojNaMapie.has(w)).map(async w => {
    wojNaMapie.set(w, null);
    try {
      const klasy = await wezPlik(w + '/wolno.json'); wojNaMapie.set(w, {zielone: cechy(klasy), dzialki: []});
      zieloneLinie = zieloneLinie.concat(Object.values(klasy).flat()); limityZ = '';
      mapa.getSource('wolno').setData({type: 'FeatureCollection', features: [...wojNaMapie.values()].flatMap(q => q?.zielone || [])});
      // ogródki działkowe: alejek nie ma w danych dróg, a te z podkładu zasłaniam jednym kolorem
      wezPlik(w + '/dzialki.json').then(l => { wojNaMapie.get(w).dzialki = l.map(q => q.map(rozpakuj)); mapa.getSource('dzialki').setData({type: 'Feature', properties: {}, geometry: {type: 'MultiPolygon', coordinates: [...wojNaMapie.values()].flatMap(q => q?.dzialki || [])}}); }).catch(() => {});
    } catch { wojNaMapie.delete(w); }
  }));
}
// kafelki w prostokącie, najpierw te najbliżej środka
async function kafelkiW(x0, y0, x1, y1) {
  const s = await wezSpis(), o = [], sx = (x0 + x1) / 2 / KX - .5, sy = (y0 + y1) / 2 / KY - .5;
  for (let i = Math.floor(x0 / KX); i <= Math.floor(x1 / KX); i++) for (let j = Math.floor(y0 / KY); j <= Math.floor(y1 / KY); j++) if (s.has(i + '_' + j)) o.push([Math.hypot(i - sx, j - sy), i + '_' + j]);
  return o.sort((a, b) => a[0] - b[0]).map(q => q[1]);
}
const cechy = klasy => Object.entries(klasy).filter(([k]) => k !== 'p').map(([k, linie]) => ({type: 'Feature', properties: {s: k.split('-')[0], n: k.split('-')[1]}, geometry: {type: 'MultiLineString', coordinates: linie.map(rozpakuj)}}));
const naMapie = new Map();      // nazwa → gotowe linie
let doczytuje = false, jeszczeRaz = false;
async function dociagnij() {
  if (!mapa?.getSource?.('drogi')) return;
  { const g = mapa.getBounds(); dociagnijWoj(g.getWest(), g.getSouth(), g.getEast(), g.getNorth()).catch(() => {}); }
  if (mapa.getZoom() < 10.4) return;
  if (doczytuje) { jeszczeRaz = true; return; }
  doczytuje = true;
  try {
    const g = mapa.getBounds(), chce = (await kafelkiW(g.getWest(), g.getSouth(), g.getEast(), g.getNorth())).slice(0, NA_MAPIE);
    const brak = chce.filter(n => !naMapie.has(n));
    if (brak.length) {
      const w = await Promise.allSettled(brak.map(kafelek)); let nowe = 0;
      w.forEach((o, i) => { if (o.status === 'fulfilled') { naMapie.set(brak[i], cechy(o.value)); nowe++; } });
      // zostawiam trochę kafelków obok, żeby powrót nie migał
      for (const n of naMapie.keys()) if (naMapie.size > NA_MAPIE && !chce.includes(n)) naMapie.delete(n);
      if (nowe) mapa.getSource('drogi').setData({type: 'FeatureCollection', features: [...naMapie.values()].flat()});
    }
  } catch {} finally { doczytuje = false; if (jeszczeRaz) { jeszczeRaz = false; dociagnij(); } }
}
let zieloneLinie = [];          // te same linie co na mapie, do liczenia kilometrów gruntówkami
// drogi i trasa idą nad mosty z mapy: mosty są w niej nad strzałkami jednego kierunku, czyli nad pierwszą warstwą z napisami
function nadMostami() {
  const l = mapa.getStyle().layers, o = l.findLastIndex(w => /^bridge_/.test(w.id));
  return (l.slice(o + 1).find(w => w.source === 'openmaptiles') || l.find(w => w.type === 'symbol'))?.id;
}
async function dodajDrogi() {
  const pusto = {type: 'FeatureCollection', features: []};
  mapa.addSource('wolno', {type: 'geojson', attribution: 'Drogi: BDOT10k (GUGiK), © OpenStreetMap', data: pusto});
  mapa.addSource('drogi', {type: 'geojson', data: pusto}); mapa.addSource('dzialki', {type: 'geojson', data: pusto});
  const przed = nadMostami();
  const jest = s => ['==', ['get', 's'], s];
  // z daleka tylko zielone, bliżej żółte, na końcu zakazy
  const krycie = (zr, k) => zr === 'wolno' ? k : ['step', ['zoom'], 0, 11, ['case', jest('zakaz'), 0, k], 12, k];
  const szer = d => ['interpolate', ['linear'], ['zoom'], 9, 1.2 + d * .4, 12, ['case', jest('wolno'), 3, 1.8] , 14, ['case', jest('wolno'), 5 + d, 3.6 + d], 17, ['case', jest('wolno'), 9 + d, 7 + d]];
  const ZR = ['drogi', 'wolno'], blisko = zr => zr === 'drogi' ? {minzoom: 10.5} : {};
  for (const zr of ZR) mapa.addLayer({id: zr + '-brzeg', type: 'line', source: zr, ...blisko(zr), layout: {'line-join': 'round'}, paint: {'line-color': '#33271a', 'line-opacity': krycie(zr, .75), 'line-width': szer(2.4)}}, przed);
  // krótkie kreski: ziemia, długie: żwir i tłuczeń
  for (const zr of ZR) for (const [n, kreski] of [['g', [1.2, .8]], ['z', [3.4, .9]]])
    mapa.addLayer({id: zr + '-' + n, type: 'line', source: zr, ...blisko(zr), filter: ['==', ['get', 'n'], n], layout: {'line-join': 'round'},
      paint: {'line-color': ['match', ['get', 's'], 'wolno', KOLORY.wolno, 'niepewna', KOLORY.niepewna, KOLORY.zakaz], 'line-opacity': krycie(zr, 1), 'line-width': szer(0), 'line-dasharray': kreski}}, przed);
  mapa.addLayer({id: 'dzialki', type: 'fill', source: 'dzialki', minzoom: 11, paint: {'fill-color': '#bdb77f'}}, mapa.getStyle().layers.find(w => /^road_/.test(w.id) && !SCIEZKI.test(w.id))?.id || 'drogi-brzeg');
  mapa.on('moveend', dociagnij); dociagnij();
}
// obszary wzdłuż trasy pobieram zawczasu, żeby w lesie bez zasięgu drogi i limity już były w telefonie
let pobieramTrase = 0;
async function pobierzWzdluz(czesci) {
  const nr = ++pobieramTrase, n = new Set(); for (const c of czesci) for (const [x, y] of c.p) n.add(nazwaK(x, y));
  try { const s = await wezSpis(); for (const k of n) { if (nr !== pobieramTrase) return; for (const p of plikiK(s, k)) await fetch(adresD(p)).then(o => o.arrayBuffer()).catch(() => {}); } } catch {}
}
// podkład mapy i rzeźba wzdłuż trasy, z zapasem po bokach; zapisuje je sw.js, więc w lesie bez zasięgu mapa nie znika
let pobieramMape = 0;
const kafelM = (x, y, z) => { const n = 2 ** z, r = y * Math.PI / 180; return z + '/' + Math.floor((x + 180) / 360 * n) + '/' + Math.floor((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n); };
function kafelkiTrasy(linia) {
  const w = new Set(), r = new Set();
  for (const [x, y] of linia) for (const [z, m] of [[14, 450], [13, 450], [12, 1500], [11, 3000], [10, 5000], [9, 5000], [8, 5000], [7, 0], [6, 0]]) for (const i of m ? [-1, 1] : [0]) for (const j of m ? [-1, 1] : [0]) {
    const k = kafelM(x + i * m / JX, y + j * m / JY, z); w.add(k); if (z > 8 && z < 14) r.add(k);
  }
  return {w: [...w], r: [...r]};
}
async function pobierzMape(linia) {
  const nr = ++pobieramMape, src = mapa && Object.entries(mapa.getStyle()?.sources || {}).find(([, s]) => s.type === 'vector')?.[0], wzor = src && mapa.getSource(src)?.tiles?.[0];
  if (!wzor || !navigator.serviceWorker?.controller || !linia.length) return;
  const {w, r} = kafelkiTrasy(linia), url = (u, k) => { const [z, x, y] = k.split('/'); return u.replace('{z}', z).replace('{x}', x).replace('{y}', y); };
  const l = [...w.map(k => url(wzor, k)), ...r.map(k => url(RZEZBA, k))]; let zle = 0;
  const robotnik = async () => { while (l.length && nr === pobieramMape && zle < 12) await fetch(l.shift()).then(o => { if (!o.ok) zle++; return o.arrayBuffer(); }).catch(() => { zle++; }); };
  await Promise.all([robotnik(), robotnik(), robotnik(), robotnik()]);
  if (nr === pobieramMape) podpisz(zle ? 'Mapa trasy zapisana tylko częściowo' : 'Mapa trasy zapisana w telefonie');
}
const dodajRadaryGdyGotowe = () => { if (mapa?.getSource?.('drogi')) { dodajRadary(); ustawWarstwy(); } };
async function zrobMape() {
  // adres z końcówką #przybliżenie/szerokość/długość otwiera mapę w tym miejscu
  const h = location.hash.slice(1).split('/').map(Number), miejsce = h.length === 3 && h.every(Number.isFinite) ? h : null;
  try {
    mapa = new maplibregl.Map({container: 'mapa', style: await styl(), center: miejsce ? [miejsce[2], miejsce[1]] : [16.75, 50.93], zoom: miejsce ? miejsce[0] : 10.2, pitch: pochyl, attributionControl: false});
  } catch (e) { mapa = null; $('brakmapy').hidden = false; return; }
  mapa.addControl(new maplibregl.AttributionControl({compact: true}), 'bottom-left');
  // źródła mapy zwijają się po chwili do ikony „i”
  setTimeout(() => { const z = document.querySelector('.maplibregl-ctrl-attrib'); z?.classList.remove('maplibregl-compact-show'); z?.removeAttribute('open'); }, 7000);
  mapa.on('load', () => dodajDrogi().catch(() => podpisz('Drogi się nie wczytały')).then(() => { rysuj(); dodajRadary(); dodajObszary(); ustawWarstwy(); if (plan.dopasuj && plan.wynik?.czesci) pokazCala(); }));
  sluchajPalca(); pokazZnaczniki();
  mapa.on('dragstart', () => { sledz = false; $('wroc').setAttribute('aria-pressed', false); });
  let zPalcow = null;
  mapa.on('zoomstart', e => { zPalcow = e.originalEvent ? mapa.getZoom() : null; });
  mapa.on('zoomend', () => { if (zPalcow != null && sledz) poprawka = Math.max(-4, Math.min(4, poprawka + mapa.getZoom() - zPalcow)); zPalcow = null; });
  mapa.on('zoom', skalaZgl); skalaZgl();
  mapa.on('rotatestart', e => { if (e.originalEvent) ustawTryb('reczny'); });
  // pochylenie ustawione palcami zostaje, także po zamknięciu apki; prostuje je tylko taki sam ruch
  let zReki = false; mapa.on('pitchstart', e => { zReki = !!e.originalEvent; });
  mapa.on('pitchend', e => { if (!zReki && !e.originalEvent) return; zReki = false; const p = mapa.getPitch(); pochyl = p < 4 ? 0 : Math.round(Math.max(0, p - (sledz && wZakrecie() ? W_ZAKRECIE : 0))); try { localStorage.setItem(POCHYL, pochyl); } catch {} });
  // w trakcie gestu nie przesuwam mapy za autem, żeby nie wyrywać jej spod palców
  for (const n of ['touchstart', 'touchend', 'touchcancel']) mapa.getCanvasContainer().addEventListener(n, e => { palce = e.touches.length; if (palce) zoomDo = 0; }, {passive: true});
  // igła kompasu zawsze pokazuje północ
  mapa.on('rotate', () => { $('kierunek').firstElementChild.style.transform = `rotate(${-mapa.getBearing()}deg)`; });
  if (ostatni) pokazMnie(ostatni);
}
/* ---------- płynny ruch ikony ---------- */
// GPS odzywa się mniej więcej co sekundę. Ikona sunie przez ten czas tam, gdzie auto będzie przy następnym odczycie, a mapa razem z nią
let ruch = null, ruchTik = 0, kameraByla = '';      // {od, do, kOd, kDo, t0, ms}
const skretKata = (a, b) => ((b - a + 540) % 360 + 360) % 360 - 180;
const ilePo = (za = 0) => Math.min(1, (performance.now() + za - ruch.t0) / ruch.ms), zostaloRuchu = () => ruch ? Math.max(0, ruch.t0 + ruch.ms - performance.now()) : 0;
const miejsceIkony = (za = 0) => { const t = ilePo(za); return [ruch.od[0] + (ruch.do[0] - ruch.od[0]) * t, ruch.od[1] + (ruch.do[1] - ruch.od[1]) * t]; };
const katIkony = () => ruch.kOd + skretKata(ruch.kOd, ruch.kDo) * ilePo();
function sun(cel, k, ms, skad) {
  ruch = {od: skad || (ruch ? miejsceIkony() : cel), do: cel, kOd: ruch ? katIkony() : k, kDo: k, t0: performance.now(), ms};
  cancelAnimationFrame(ruchTik);
  const krok = () => { znacznik?.setLngLat(miejsceIkony()).setRotation(katIkony()); if (ilePo() < 1) ruchTik = requestAnimationFrame(krok); }; krok();
}
function nowyRuch(p, odstep) {
  const P = [p.coords.longitude, p.coords.latitude], v = ostatniaV, k = kurs ?? 0, ms = Math.max(400, Math.min(1600, odstep || 1000)); let cel = P;
  if (!ruch) { sun(P, k, 1); return; }
  const teraz = miejsceIkony(), skok = metrow(teraz, P);
  if (v > 1.5 && kurs != null) {
    const d = v * ms / 1000, j = jazdaPo;
    if (j?.wTrasie && !j.pytane && !j.tyl) { const a = kawalek(j, j.gdzie, j.gdzie)[0], m = Math.min(j.dl, j.gdzie + d), b = kawalek(j, m, m)[0]; cel = [P[0] + b[0] - a[0], P[1] + b[1] - a[1]]; }
    else cel = [P[0] + Math.sin(k * Math.PI / 180) * d / JX, P[1] + Math.cos(k * Math.PI / 180) * d / JY];
    // przy hamowaniu ikona czeka, zamiast się cofać
    if (skok < 40 && ((cel[0] - teraz[0]) * JX * Math.sin(k * Math.PI / 180) + (cel[1] - teraz[1]) * JY * Math.cos(k * Math.PI / 180)) < 0) cel = teraz;
  } else if (skok < 8) cel = teraz;      // drgania GPS na postoju
  sun(cel, k, ms, skok > Math.max(60, v * 4) ? P : null);
}
// mapa jedzie tym samym tempem co ikona; na postoju, gdy nic się nie zmienia, nie rysuję jej bez potrzeby
function kamera(ms, zawsze) {
  if (!mapa || !sledz || palce || !ruch) return;
  let z = Date.now() < zoomDo ? celZoom : null;
  if (z == null && srednia > 1.5 && (z = zoomJazdy()) != null) { const t = mapa.getZoom(), r = z - t; z = Math.abs(r) < .05 ? null : t + Math.max(-.7, Math.min(.7, r)); }
  const c = miejsceIkony(ms), w = widok(), klucz = [c.map(x => x.toFixed(5)), w.bearing?.toFixed(), w.pitch, w.offset, z].join();
  if (klucz === kameraByla && !zawsze) return; kameraByla = klucz;
  mapa.easeTo({center: c, ...w, ...(z == null ? {} : {zoom: z}), duration: ms, easing: t => t, essential: true});
}
const ZNACZNIKI = {
  strzalka: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="#1b1611" fill-opacity=".22"/><path d="M32 7 52 52 32 42 12 52Z" fill="#ff5a1f" stroke="#fffaf0" stroke-width="4" stroke-linejoin="round"/></svg>',
  auto: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="#1b1611" fill-opacity=".22"/><g fill="#1b1611"><rect x="13" y="13" width="8" height="13" rx="2"/><rect x="43" y="13" width="8" height="13" rx="2"/><rect x="13" y="40" width="8" height="13" rx="2"/><rect x="43" y="40" width="8" height="13" rx="2"/></g><rect x="17" y="6" width="30" height="51" rx="7" fill="#ff5a1f" stroke="#fffaf0" stroke-width="3"/><path d="M21 24q11-6 22 0l-2 6H23Z" fill="#1b1611"/><rect x="22" y="33" width="20" height="16" rx="3" fill="#c93d0d"/><path d="M25 37h14M25 41h14M25 45h14" stroke="#fffaf0" stroke-width="1.500"/><path d="M21 10h5M38 10h5" stroke="#fff6c9" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="60" r="3.500" fill="#1b1611"/></svg>',
  kropka: '<svg viewBox="0 0 64 64"><path d="M32 3 45 23H19Z" fill="#1257e6"/><circle cx="32" cy="32" r="17" fill="#1257e6" stroke="#fffaf0" stroke-width="5"/></svg>'};
const rysujZnacznik = () => { if (znacznik) znacznik.getElement().innerHTML = ZNACZNIKI[ust.znacznik] || ZNACZNIKI.strzalka; };
function pokazMnie(p, odstep) {
  if (!mapa) return;
  const gdzie = [p.coords.longitude, p.coords.latitude];
  $('wroc').hidden = false;
  if (!znacznik) {
    const el = document.createElement('div'); el.className = 'ja';
    znacznik = new maplibregl.Marker({element: el, rotationAlignment: 'map', pitchAlignment: 'map', subpixelPositioning: true}).setLngLat(gdzie).addTo(mapa); rysujZnacznik();
    if (!plan.otwarty) mapa.jumpTo({center: gdzie, zoom: 14.5});
  }
  nowyRuch(p, odstep); kamera(ruch.ms);
}
function przybliz(o) {
  if (!mapa) return;
  const teraz = Date.now();
  celZoom = Math.max(6, Math.min(18, (teraz < zoomDo ? celZoom : mapa.getZoom()) + o)); zoomDo = teraz + 900;
  if (sledz) poprawka = Math.max(-4, Math.min(4, poprawka + o));
  if (sledz && ruch) kamera(Math.max(300, zostaloRuchu()), true); else mapa.easeTo({zoom: celZoom, duration: 300});
}
$('plus').onclick = () => przybliz(1);
$('minus').onclick = () => przybliz(-1);
// zbliżenie podczas jazdy: szybciej = dalej, przed skrętem = bliżej; „poprawka” to to, co kierowca sam przybliżył lub oddalił
let poprawka = 0, srednia = 0, baza = null;
const STOPNIE = [[0, 16.4], [20, 16.1], [40, 15.4], [60, 14.9], [90, 14.3], [130, 13.6]];
function zoomJazdy() {
  if (!ust.zoomSkret && !ust.zoomPredkosc) return null;
  const k = srednia * 3.6, i = Math.max(1, STOPNIE.findIndex(s => k < s[0])), [a, b] = k >= 130 ? [STOPNIE[5], STOPNIE[5]] : [STOPNIE[i - 1], STOPNIE[i]];
  const z = ust.zoomPredkosc ? a[1] + (b[1] - a[1]) * (a === b ? 0 : (k - a[0]) / (b[0] - a[0])) : 15.5;
  if (baza == null || Math.abs(z - baza) > .25) baza = z;      // drobne zmiany prędkości nie ruszają mapy
  const j = jazdaPo?.wTrasie && !jazdaPo.pytane ? jazdaPo : null, s = j?.skrety[j.i];
  const skret = ust.zoomSkret && s && s.t !== 'niepewna' && s.m - j.gdzie < (s.t === 'zjazd' ? Math.max(300, srednia * 14) : Math.max(150, srednia * 9));
  // przed skrętem najbliżej, jak się da, byle na ekranie było widać i mnie, i cały skręt
  return Math.max(10, Math.min(18, skret ? Math.min(Math.max(baza, 16.9) + poprawka, zoomNaSkret(j, s)) : baza + poprawka));
}
function zoomNaSkret(j, s) {
  const k = kotwica_(), b = (tryb === 'polnoc' ? 0 : tryb === 'jazda' ? kurs ?? 0 : mapa.getBearing()) * Math.PI / 180, tu = gdzieJa(), mpx = 78271.5 * Math.cos(tu[1] * Math.PI / 180); let z = 18;
  for (const m of [s.m, (s.do || s.m) + 35]) {
    const q = kawalek(j, m, m)[0], dx = (q[0] - tu[0]) * JX, dy = (q[1] - tu[1]) * JY, x = dx * Math.cos(b) - dy * Math.sin(b), y = dx * Math.sin(b) + dy * Math.cos(b);
    for (const [d, px] of [[x, k.prawo - k.x], [-x, k.x - k.lewo], [y, k.y - k.gora], [-y, k.dol - k.y]]) if (d > 5) z = Math.min(z, Math.log2(Math.max(20, px - 24) * mpx / d));
  }
  return Math.max(13.5, z);
}
// w zakręcie: od kilkudziesięciu metrów przed skrętem do chwili po nim
function wZakrecie() {
  const j = jazdaPo; if (!j?.wTrasie || j.pytane || !ust.zoomSkret || plan.otwarty) return false;
  const s = j.skrety[j.i], skret = q => q && !['niepewna', 'meta', 'punkt'].includes(q.t);
  return skret(s) && s.m - j.gdzie < Math.max(45, srednia * 3.5) || j.poSkrecie != null && j.gdzie - j.poSkrecie < 30;
}
let podpisTik = 0;
function podpisz(t, ms = 1800) { $('podpis').textContent = t; $('podpis').hidden = false; clearTimeout(podpisTik); podpisTik = setTimeout(() => { $('podpis').hidden = true; }, ms); }
// powrót do mojej strzałki od razu w zbliżeniu
$('wroc').onclick = () => {
  sledz = true; $('wroc').setAttribute('aria-pressed', true); poprawka = 0;
  if (ostatni) { celZoom = (srednia > 1.5 ? zoomJazdy() : null) ?? 16.2; zoomDo = Date.now() + 1200; if (ruch && znacznik) kamera(Math.max(500, zostaloRuchu()), true); else pokazMnie(ostatni); }
};
function ustawTryb(t) { tryb = t; $('kierunek').setAttribute('aria-pressed', t === 'jazda'); }
$('kierunek').onclick = () => {
  // z każdego obrotu najpierw wracam na północ, dopiero z północy włączam kierunek jazdy
  const naPolnocy = tryb !== 'jazda' && (!mapa || Math.abs(mapa.getBearing()) < 1);
  ustawTryb(naPolnocy ? 'jazda' : 'polnoc');
  if (tryb === 'jazda') { sledz = true; $('wroc').setAttribute('aria-pressed', true); }
  podpisz(tryb === 'polnoc' ? 'Północ u góry' : kurs == null ? 'Obrócę mapę, gdy ruszysz' : 'Kierunek jazdy u góry');
  if (sledz && ruch) kamera(Math.max(500, zostaloRuchu()), true); else mapa?.easeTo({...(sledz ? widok() : obrot()), duration: 500});
};

/* ---------- głos ---------- */
let polski = null;
const mowa = window.speechSynthesis;
const szukajGlosu = () => { polski = mowa?.getVoices().find(v => /^pl/i.test(v.lang)) || null; };
if (mowa) { szukajGlosu(); mowa.addEventListener?.('voiceschanged', szukajGlosu); }
function powiedz(t) {
  if (!mowa) return;
  const w = new SpeechSynthesisUtterance(t); w.lang = 'pl-PL'; const g = mowa.getVoices().find(v => v.voiceURI === ust.glos) || polski; if (g) w.voice = g;
  // automatyczna głośność: na postoju ciszej, od 60 km/h pełna
  if (ust.glosnosc === 'auto') w.volume = Math.min(1, .5 + srednia * 3.6 / 120);
  w.onstart = () => { if (proba) proba.glos++; };
  mowa.speak(w);
}

// iPhone pozwala mówić dopiero wtedy, gdy pierwsze słowo padnie od dotknięcia, więc odzywam się raz bezgłośnie
addEventListener('click', () => { try { const w = new SpeechSynthesisUtterance(' '); w.volume = 0; mowa?.speak(w); } catch {} }, {once: true, capture: true});

/* ---------- ekran, który nie gaśnie ---------- */
let blokada = null;
async function trzymajEkran() {
  if (!('wakeLock' in navigator)) return false;
  try { blokada = await navigator.wakeLock.request('screen'); return true; } catch { return false; }
}

/* ---------- przejechane kilometry, wysokość, nachylenie ---------- */
let metry = 0, kotwica = null, slad = [];
const LICZNIK = 'gruntowkiproba-licznik';
try { const z = JSON.parse(localStorage.getItem(LICZNIK)); if (z && Date.now() - z.kiedy < 3 * 3600e3) metry = z.metry; } catch {}
// kilometry gruntówkami od pierwszego użycia: liczę kawałek, gdy najbliższa droga w tym kierunku jest gruntowa
const GRUNT = 'gruntowkiproba-grunt';
let grunt = 0, siatkaGruntu = null;
try { grunt = Number(localStorage.getItem(GRUNT)) || 0; } catch {}
function naGruncie(a, b) {
  if (!siatkaGruntu) return false;
  const kier = Math.atan2((b.longitude - a.longitude) * Math.cos(b.latitude * Math.PI / 180), b.latitude - a.latitude), g = najblizszaDroga(siatkaGruntu, b, kier);
  return g.ile <= Math.min(22, 10 + b.accuracy) && g.ile < (siatka ? najblizszaDroga(siatka, b, kier).ile : Infinity);
}
function policzDroge(c) {
  // liczę od ostatniego pewnego punktu, żeby drgania na postoju się nie sumowały
  if (c.accuracy > 30) return;
  if (!kotwica) { kotwica = c; zmierzWysokosc(c); return; }
  const d = odleglosc(kotwica, c);
  if (d <= Math.max(12, c.accuracy)) return;
  if (d < 300 && naGruncie(kotwica, c)) { grunt += d; zachowaj(GRUNT, Math.round(grunt)); }
  metry += d; kotwica = c; zmierzWysokosc(c);
  if (!jazdaPo?.wTrasie) $('przejechane').textContent = pl(metry / 1000, 1) + ' km';
  try { localStorage.setItem(LICZNIK, JSON.stringify({metry, kiedy: Date.now()})); } catch {}
}
// wysokość biorę z modelu terenu, bo GPS w telefonie potrafi zawyżać ją o kilkadziesiąt metrów
const kafle = new Map();
function kafel(x, y) {
  const k = x + '/' + y;
  if (!kafle.has(k)) {
    if (kafle.size > 12) kafle.delete(kafle.keys().next().value);
    kafle.set(k, (async () => {
      const o = await fetch(RZEZBA.replace('{z}', 12).replace('{x}', x).replace('{y}', y)); if (!o.ok) throw 0;
      const b = await createImageBitmap(await o.blob(), {premultiplyAlpha: 'none', colorSpaceConversion: 'none'});
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(b, 0, 0); return g.getImageData(0, 0, 256, 256).data;
    })().catch(e => { kafle.delete(k); throw e; }));
  }
  return kafle.get(k);
}
async function wysokosc(c) {
  const n = 4096, r = c.latitude * Math.PI / 180;
  const X = (c.longitude + 180) / 360 * n, Y = (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n, x = Math.floor(X), y = Math.floor(Y);
  const d = await kafel(x, y), w = (i, j) => { const k = (j * 256 + i) * 4; return d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768; };
  const a = Math.min(254.999, Math.max(0, (X - x) * 256 - .5)), b = Math.min(254.999, Math.max(0, (Y - y) * 256 - .5)), i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j;
  return (w(i, j) * (1 - p) + w(i + 1, j) * p) * (1 - q) + (w(i, j + 1) * (1 - p) + w(i + 1, j + 1) * p) * q;
}
async function zmierzWysokosc(c) {
  const m = metry; let h;
  try { h = await wysokosc(c); } catch { slad = []; $('wysokosc').textContent = '–'; pokazNachylenie(null); return; }
  if (slad.length && slad[slad.length - 1].m > m) return;
  wysokoscJazdy(h); slad.push({m, h}); while (slad.length > 2 && m - slad[1].m >= 80) slad.shift();
  $('wysokosc').textContent = Math.round(h) + ' m';
  const dl = m - slad[0].m;
  pokazNachylenie(dl >= 60 ? (h - slad[0].h) / dl * 100 : null);
}
function pokazNachylenie(p) {
  const r = p == null ? null : Math.round(p), plasko = r != null && Math.abs(r) < 2;
  $('nachylenie').textContent = r == null ? '' : plasko ? 'płasko' : Math.abs(r) + '%';
  $('klin').toggleAttribute('hidden', r == null || plasko); $('klin').style.transform = r < 0 ? 'scaleX(-1)' : '';
  $('nachylenie').setAttribute('aria-label', r == null || plasko ? $('nachylenie').textContent : `${r > 0 ? 'pod górę' : 'w dół'} ${Math.abs(r)} procent`);
}

/* ---------- ograniczenie prędkości ---------- */
// w kafelku „p”: asfalty według ograniczenia z OpenStreetMap; 0 = nieznane, „>” = tylko w kierunku rysowania linii
const OCZKO = .004;           // bok oczka siatki w stopniach, żeby nie przeglądać wszystkich dróg
let siatka = null, limit = 0, nowyLimit = 0, zgodnych = 0;
const oczko = (x, y) => Math.floor(x / OCZKO) + ':' + Math.floor(y / OCZKO);
function dodajLimity(s, klasy) {
  for (const [k, linie] of Object.entries(klasy)) for (const l of linie) {
    const p = rozpakuj(l);
    for (let i = 1; i < p.length; i++) {
      const o = {a: p[i - 1], b: p[i], r: k, v: parseInt(k), wprost: k.endsWith('>')};
      const x0 = Math.floor(Math.min(o.a[0], o.b[0]) / OCZKO), x1 = Math.floor(Math.max(o.a[0], o.b[0]) / OCZKO), y0 = Math.floor(Math.min(o.a[1], o.b[1]) / OCZKO), y1 = Math.floor(Math.max(o.a[1], o.b[1]) / OCZKO);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const n = x + ':' + y; if (s.has(n)) s.get(n).push(o); else s.set(n, [o]); }
    }
  }
}
// limity mam zawsze dla kafelka z autem i sąsiednich w promieniu kilku kilometrów
let limityZ = '', limityCzekaja = 0;
async function wczytajLimity(c) {
  if (Date.now() < limityCzekaja) return;
  await dociagnijWoj(c.longitude - .02, c.latitude - .02, c.longitude + .02, c.latitude + .02).catch(() => {});
  const d = .035, blisko = await kafelkiW(c.longitude - d, c.latitude - d, c.longitude + d, c.latitude + d), klucz = blisko.slice().sort().join();
  if (klucz === limityZ || blisko.every(n => limityZ.split(',').includes(n))) return;
  limityCzekaja = Date.now() + 15000;      // bez zasięgu ponawiam co 15 s
  const w = await Promise.all(blisko.map(kafelek)), s = new Map(); for (const k of w) dodajLimity(s, k.p || {});
  const g = new Map(), daleko = .13; for (const {p, ...reszta} of w) dodajLimity(g, reszta);
  dodajLimity(g, {wolno: zieloneLinie.filter(l => Math.abs(l[0] / 1e5 - c.longitude) < daleko * 1.6 && Math.abs(l[1] / 1e5 - c.latitude) < daleko)});
  siatka = s; siatkaGruntu = g; limityZ = klucz; limityCzekaja = 0;
}
function najblizszaDroga(siatka, c, kier) {
  const kx = 111320 * Math.cos(c.latitude * Math.PI / 180), ky = 111320, jx = Math.sin(kier), jy = Math.cos(kier);
  const blisko = new Set();
  for (const dx of [-3e-4, 3e-4]) for (const dy of [-2e-4, 2e-4]) for (const o of siatka.get(oczko(c.longitude + dx, c.latitude + dy)) || []) blisko.add(o);
  let naj = null, ile = Infinity;
  for (const o of blisko) {
    const ax = (o.a[0] - c.longitude) * kx, ay = (o.a[1] - c.latitude) * ky, dx = (o.b[0] - o.a[0]) * kx, dy = (o.b[1] - o.a[1]) * ky, dl = Math.hypot(dx, dy) || 1;
    const zgoda = (dx * jx + dy * jy) / dl;
    // droga musi iść mniej więcej w stronę jazdy, inaczej łapałbym przecznice
    if ((o.wprost ? zgoda : Math.abs(zgoda)) < .82) continue;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dl * dl))), d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < ile) { ile = d; naj = o; }
  }
  return {naj, ile};
}
function znajdzLimit(c) { const {naj, ile} = najblizszaDroga(siatka, c, kurs * Math.PI / 180); return naj && ile <= Math.min(22, 10 + c.accuracy) ? naj.v : 0; }
function pokazLimit(c, v) {
  // na postoju kierunek jest niepewny, więc zostawiam ostatni znak
  if (!siatka || kurs == null || v < 2.5) return;
  const w = znajdzLimit(c);
  zgodnych = w === nowyLimit ? zgodnych + 1 : 1; nowyLimit = w;
  // znak zmieniam po 2 zgodnych odczytach, a chowam dopiero po 5, żeby nie migał
  if (w === limit || zgodnych < (w ? 2 : 5)) return;
  limit = w; $('limit').textContent = w || ''; $('limit').hidden = !w; $('limit').classList.toggle('trzy', w > 99); $('limit').setAttribute('aria-label', `Ograniczenie ${w} km/h`);
}

/* ---------- GPS ---------- */
let ostatni = null, ostatniCzas = 0, ostatniaV = 0, nasluch = null, pytam = false, zgoda = true;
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
  const odstep = ostatniCzas ? teraz - ostatniCzas : 0; ostatniaV = v; if (brakGps) gpsWrocil();
  srednia = srednia * .6 + v * .4; if (v > 1.5) jechalem = teraz;
  policzDroge(c); wczytajLimity(c).catch(() => {}); pokazLimit(c, v);
  if (proba) zapiszPozycje(p, teraz);
  const pierwszy = !ostatni;
  if (pierwszy || !$('wlacz').hidden) { $('wlacz').hidden = true; $('kafle').hidden = plan.otwarty; $('start').disabled = false; }
  ostatni = p; ostatniCzas = teraz;
  if (pierwszy && plan.otwarty) przelicz();
  $('kmh').textContent = Math.round(v * 3.6);
  jazda(c, v, teraz); if (czekaDalej) dalejStad(c); else prowadz(c, v); pilnujPrzeszkod(c, v); pilnujTerenu(c, v); zapisujJazde(c, v, teraz);
  const d = Math.round(c.accuracy);
  stan(`${d} m`, d <= 25 ? `GPS działa, dokładność ${d} m` : `GPS słaby, dokładność ${d} m`, d <= 25 ? 'dobrze' : 'uwaga');
  pokazMnie(p, odstep);
}
/* ---------- brak sygnału GPS ---------- */
// w tunelu albo wąwozie: mówię o tym wyraźnie, a ikona jedzie dalej po trasie na oko, coraz wolniej, najwyżej półtora kilometra
let brakGps = null, widocznaOd = Date.now();
document.addEventListener('visibilitychange', () => { widocznaOd = Date.now(); });
function pilnujGps() {
  const teraz = Date.now(); if (!ostatni || nasluch == null || document.visibilityState !== 'visible' || teraz - widocznaOd < 5000 || teraz - ostatniCzas < 4500) return;
  const j = jazdaPo?.wTrasie && !jazdaPo.pytane && !plan.otwarty ? jazdaPo : null;
  if (!brakGps) {
    if (ostatniaV < 3) return;
    brakGps = {t: teraz, v: ostatniaV, m: ostatniaV * 4}; $('gpsBrakOpis').textContent = j ? 'pokazuję miejsce na oko' : 'to ostatnie znane miejsce'; $('gpsBrak').hidden = false;
    stan('brak', 'Brak sygnału GPS', 'zle'); $('kmh').textContent = '–'; znacznik?.getElement().classList.add('naOko'); mow('Brak sygnału GPS.');
  }
  if (!j || !ruch) return;
  brakGps.m = Math.min(1500, brakGps.m + brakGps.v * .8 * Math.exp((brakGps.t - teraz) / 45000) * .5);
  const m = Math.min(j.dl, j.gdzie + brakGps.m), k = kawalek(j, m, Math.min(j.dl, m + 12)), a = k[0], b = k[k.length - 1], dx = (b[0] - a[0]) * JX, dy = (b[1] - a[1]) * JY;
  if (dx || dy) kurs = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
  sun(a, kurs ?? 0, 520); kamera(520);
  const s = j.skrety[j.i]; if (s && s.m > m) pokazSkret(s, s.m - m);
}
setInterval(pilnujGps, 500);
function gpsWrocil() { dz('GPS wrócił'); brakGps = null; $('gpsBrak').hidden = true; znacznik?.getElement().classList.remove('naOko'); podpisz('GPS wrócił'); }
function bladGps(e) {
  dz(`GPS: ${['', 'brak zgody', 'brak sygnału', 'za długo'][e.code] || e.code}`);
  if (e.code === 1) { zgoda = false; stan('brak', 'Brak zgody na położenie. Zezwól na nie w ustawieniach tej strony i odśwież ją.', 'zle', true); $('wlacz').hidden = false; $('kafle').hidden = true; $('start').disabled = true; }
  else if (!ostatni) stan('…', 'Szukam satelitów. Wyjdź na otwartą przestrzeń.', 'uwaga', true);
}
const OPCJE = {enableHighAccuracy: true, maximumAge: 0, timeout: 20000};
function wlaczGps() {
  if (nasluch != null) navigator.geolocation.clearWatch(nasluch);
  nasluch = navigator.geolocation.watchPosition(pozycja, bladGps, OPCJE);
}
function ruszGps() {
  if (!navigator.geolocation) { stan('brak', 'Ta przeglądarka nie obsługuje GPS-u.', 'zle', true); return; }
  zgoda = true; stan('…', 'Szukam położenia. Zezwól, gdy telefon zapyta.', 'uwaga', true);
  wlaczGps(); trzymajEkran();
}
$('wlacz').onclick = ruszGps;
$('glos').onclick = () => powiedz(polski || !mowa?.getVoices().length ? 'Cześć. Tak brzmi głos nawigacji.' : 'Test głosu.');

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
  proba = {od: t, metry: 0, pozycji: 0, sumaDokl: 0, max: 0, zatrzyman: 0, ukryta: 0, glos: 0, minuta: 0, zgubiony: false, poprz: t, start: metry, ukrytaTeraz: false, przezUkrycie: 0};
  proba.ekran = await trzymajEkran();
  $('przed').hidden = true; $('jazda').hidden = false; $('pasek').hidden = false; menu(false);
  powiedz('Próba rozpoczęta. Możesz jechać.');
  tik = setInterval(sekunda, 1000); sekunda();
};
function zapiszPozycje(p, teraz) {
  const przerwa = (teraz - proba.poprz) / 1000;
  proba.max = Math.max(proba.max, przerwa);
  if (przerwa > DOPUSZCZALNA) { proba.zatrzyman++; if (proba.ukrytaTeraz) proba.przezUkrycie++; if (proba.zgubiony) powiedz('GPS wrócił.'); }
  proba.zgubiony = false; proba.ukrytaTeraz = document.visibilityState === 'hidden'; proba.poprz = teraz; proba.pozycji++; proba.sumaDokl += p.coords.accuracy;
  proba.metry = metry - proba.start;
}
function sekunda() {
  const teraz = Date.now(), s = (teraz - proba.od) / 1000, cisza = (teraz - proba.poprz) / 1000;
  $('czas').textContent = zegar(s); $('pasek').textContent = 'Próba ' + zegar(s);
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
  if (document.visibilityState === 'hidden') { if (proba) { proba.ukryta++; proba.ukrytaTeraz = true; } }
  else if (nasluch != null) { trzymajEkran(); }
});
$('stop').onclick = () => {
  clearInterval(tik);
  const teraz = Date.now(), s = (teraz - proba.od) / 1000, cisza = (teraz - proba.poprz) / 1000;
  if (cisza > DOPUSZCZALNA) { proba.zatrzyman++; if (proba.ukrytaTeraz) proba.przezUkrycie++; }
  const w = {...proba, sek: s, max: Math.max(proba.max, cisza)};
  proba = null; try { localStorage.removeItem(KLUCZ); } catch {}
  pokazWynik(w);
};

/* ---------- wynik ---------- */
let wynik = null, slychac = 'bez odpowiedzi';
function pokazWynik(w) {
  wynik = w; slychac = 'bez odpowiedzi';
  document.querySelectorAll('#slychac button').forEach(b => b.setAttribute('aria-pressed', 'false'));
  $('jazda').hidden = true; $('pasek').hidden = true; $('wynik').hidden = false; $('tekst').hidden = true; $('kopiuj').textContent = 'Skopiuj wynik';
  const dosc = w.sek >= CEL_MIN * 60, czysto = !w.zatrzyman && w.pozycji > 0;
  $('werdykt').textContent = !czysto ? (w.przezUkrycie === w.zatrzyman ? 'GPS stawał tylko po zasłonięciu strony' : 'GPS się zatrzymywał') : dosc ? 'Telefon zdał próbę' : 'Na razie dobrze, ale za krótko';
  $('opis').textContent = !czysto
    ? (w.przezUkrycie === w.zatrzyman ? 'To normalne: zasłonięta strona zasypia. Przy otwartej GPS działał bez przerw.' : 'Wyślij mi wynik, poszukam przyczyny.')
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
  return [`Gruntówki, próba telefonu (wersja ${WERSJA})`, `Werdykt: ${$('werdykt').textContent}`, `Czas: ${zegar(w.sek)}`, `Droga: ${pl(w.metry / 1000, 1)} km`,
    `Najdłuższa przerwa GPS: ${Math.round(w.max)} s`, `Zatrzymania GPS: ${w.zatrzyman}, w tym po zasłonięciu strony: ${w.przezUkrycie}`, `Odczyty: ${w.pozycji}`,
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

/* ---------- menu wysuwane z dołu ---------- */
// „wysuw” to droga palca w pikselach: najpierw chowa się pasek z prędkością, a na jego miejscu rośnie menu
let wysuw = 0, wysuwMax = 0, pasekH = 0, ruchPanelu = 0;
const bezRuchu = matchMedia('(prefers-reduced-motion:reduce)'), poziomo = () => innerWidth > innerHeight && innerHeight <= 560;
// panel wisi trochę nad dołem ekranu; „zajete” to wszystko od dołu ekranu do jego górnej krawędzi
const podPanelem = () => parseFloat(getComputedStyle($('dol')).bottom) || 0, zajete = () => innerHeight - $('dol').getBoundingClientRect().top;
const najwyzej = () => innerHeight - $('uchwyt').offsetHeight - podPanelem() - (poziomo() ? 8 : 100);
// ile mapy zasłaniają panel i przyciski: pionowo panel jest na dole, poziomo po prawej
const margines = () => poziomo() ? {top: 76, bottom: 30, left: 84, right: innerWidth - $('dol').getBoundingClientRect().left + 24} : {top: 110, bottom: Math.max(30, Math.min(zajete() + 22, innerHeight - 200)), left: 40, right: 90};
function plynnie(ustaw, z, na, potem) {
  cancelAnimationFrame(ruchPanelu);
  if (bezRuchu.matches || Math.abs(na - z) < 2) { ustaw(na); potem?.(); return; }
  const od = performance.now(), ms = 200 + Math.min(160, Math.abs(na - z) * .3);
  const krok = t => { const q = Math.max(0, Math.min(1, (t - od) / ms)); ustaw(z + (na - z) * (1 - (1 - q) ** 3)); if (q < 1) ruchPanelu = requestAnimationFrame(krok); else potem?.(); };
  ruchPanelu = requestAnimationFrame(krok);
}
function zmierzMenu() {
  if (!wysuw) { pasekH = $('wierzch').offsetHeight; $('menu').style.height = '0px'; $('menu').hidden = false; }
  wysuwMax = Math.max(0, Math.min(najwyzej(), $('menu').scrollHeight) - pasekH);
}
function wysun(h) {
  wysuw = Math.max(0, Math.min(wysuwMax, h)); const p = pasekH ? Math.min(1, wysuw / pasekH) : 1, w = $('wierzch').style;
  document.body.classList.toggle('menu', wysuw > 0); $('menu').hidden = !wysuw; $('menu').style.height = wysuw + pasekH * p + 'px';
  w.height = wysuw ? pasekH * (1 - p) + 'px' : ''; w.opacity = wysuw ? 1 - p : ''; w.visibility = p === 1 && wysuw ? 'hidden' : '';
}
function menu(otworz, odRazu) {
  cancelAnimationFrame(ruchPanelu); opiszUchwyt(otworz);
  if (!otworz && !wysuw) { $('menu').hidden = true; return; }
  zmierzMenu(); if (odRazu) wysun(otworz ? wysuwMax : 0); else plynnie(wysun, wysuw, otworz ? wysuwMax : 0);
}
function opiszUchwyt(otwarte) { $('uchwyt').setAttribute('aria-expanded', otwarte); $('uchwyt').setAttribute('aria-label', otwarte ? 'Zsuń menu' : 'Wysuń menu'); }
let dotkniety = 0;
function przelacz() { if (plan.otwarty) przelaczPlan(); else menu(!wysuw); }
// dotknięcie palcem obsługuje już podniesienie palca (niżej), bo zaraz po machnięciu przeglądarka potrafi zgubić kliknięcie
$('uchwyt').onclick = () => { if (Date.now() - dotkniety > 500) przelacz(); };
$('pasek').onclick = () => { if (plan.otwarty) otworzPlan(false); menu(true, true); $('proba').scrollIntoView({block: 'start'}); };
// panel idzie za palcem; to samo dla menu i dla układania trasy
let gest = null;
$('belka').addEventListener('pointerdown', e => {
  if (e.button || gest || e.target.closest('#planTresc,#planGuziki')) return;
  gest = {id: e.pointerId, y: e.clientY, ost: e.clientY, t: e.timeStamp, v: 0};
});
$('belka').addEventListener('pointermove', e => {
  if (e.pointerId !== gest?.id) return;
  if (!gest.ruch) {
    if (Math.abs(e.clientY - gest.y) < 8) return;
    cancelAnimationFrame(ruchPanelu); $('belka').setPointerCapture(e.pointerId);
    Object.assign(gest, {ruch: true, plan: plan.otwarty}); if (gest.plan) gest.h = $('plan').offsetHeight; else { zmierzMenu(); gest.h = wysuw; }
  }
  const dt = e.timeStamp - gest.t; if (dt > 0) { gest.v = gest.v * .5 + (gest.ost - e.clientY) / dt * .5; gest.t = e.timeStamp; gest.ost = e.clientY; }
  (gest.plan ? ustawPlan : wysun)(gest.h + gest.y - e.clientY);
});
for (const n of ['pointerup', 'pointercancel']) $('belka').addEventListener(n, e => {
  if (e.pointerId !== gest?.id) return;
  const g = gest; gest = null;
  if (!g.ruch) { if (n === 'pointerup' && e.target.closest('#uchwyt')) { dotkniety = Date.now(); przelacz(); } return; }
  if (g.plan) return;
  // szybkie machnięcie otwiera albo zamyka do końca, a po wolnym ruchu menu zostaje tam, gdzie puścił je palec
  const v = e.timeStamp - g.t > 90 ? 0 : g.v, na = v > .5 ? wysuwMax : v < -.5 || wysuw < 60 ? 0 : wysuw;
  opiszUchwyt(na > 0); plynnie(wysun, wysuw, na);
});
addEventListener('resize', () => { if (wysuw) { const w = wysuw; wysun(0); zmierzMenu(); wysun(w); } else if (plan.otwarty && planH) ustawPlan(planH); });

/* ---------- start strony ---------- */
try {
  const z = JSON.parse(localStorage.getItem(KLUCZ));
  if (z) { menu(true, true); $('przerwana').hidden = false; $('przerwana').textContent = `Poprzednia próba urwała się po ${z.min} min, bo strona została zamknięta. Napisz mi o tym w czacie.`; localStorage.removeItem(KLUCZ); }
} catch {}
// czeka na radary.js i plan.js, które wczytują się zaraz po tym pliku
addEventListener('DOMContentLoaded', () => {
  $('przejechane').textContent = pl(metry / 1000, 1) + ' km';
  wczytajRadary().then(dodajRadaryGdyGotowe).catch(() => {});
  if (window.maplibregl) zrobMape(); else $('brakmapy').hidden = false;
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
  // kto już raz pozwolił na położenie, nie musi nic naciskać
  navigator.permissions?.query({name: 'geolocation'}).then(z => { if (z.state === 'granted') ruszGps(); }).catch(() => {});
});
