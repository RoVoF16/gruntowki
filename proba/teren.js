'use strict';
// Ostrzeżenia z terenu: stromizny na gruntówkach przed autem, pytanie przed niepewną drogą, rezerwaty i tereny wojskowe, przechył auta.
const STROMO = 20, KROK_H = 20;      // procent, od którego ostrzegam, i co ile metrów sprawdzam wysokość
const ZNAK = {gora: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M4 40 40 14v26Z" fill="#ffc247" stroke="#1b1611" stroke-width="2" stroke-linejoin="round"/></svg>', dol: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M44 40 8 14v26Z" fill="#ffc247" stroke="#1b1611" stroke-width="2" stroke-linejoin="round"/></svg>',
  rezerwat: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4 38 24h-7l9 13H8l9-13h-7ZM21 37h6v8h-6Z" fill="#4fc46a"/></svg>', wojsko: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4 46 43H2Z" fill="#ff5a3c" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M24 17v13M24 35.500v.5" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>'};

/* ---------- stromizny ---------- */
// wysokości z modelu terenu (oczko ok. 25 m), więc procenty są przybliżone; asfalt pomijam, bo mosty i wykopy udają w modelu strome zbocza
const rodzajNa = (j, m) => { const i = j.konce.findIndex(k => m <= k); return j.w.czesci[i < 0 ? j.konce.length - 1 : i]?.r; };
let stromizny = null, stromoLiczy = false;      // {j, dok: sprawdzone do metra, l: [{m, p}]}
async function szukajStromizn(j) {
  const s = stromizny, od = Math.max(s.dok, j.gdzie), dok = Math.min(j.dl, od + 500); if (stromoLiczy || dok - od < 60 || od > j.gdzie + 400) return;
  stromoLiczy = true;
  try {
    const h = []; for (let m = od; m <= dok; m += KROK_H) { const [x, y] = kawalek(j, m, m)[0]; h.push(await wysokosc({longitude: x, latitude: y})); }
    for (let i = 3; i < h.length; i++) {
      const m = od + (i - 3) * KROK_H, p = (h[i] - h[i - 3]) / (3 * KROK_H) * 100, ost = s.l[s.l.length - 1];
      if (Math.abs(p) < STROMO || rodzajNa(j, m + 1) === 'asfalt' || rodzajNa(j, m + 60) === 'asfalt') continue;
      if (ost && Math.sign(ost.p) === Math.sign(p) && m - ost.do < 150) { ost.do = m + 60; if (Math.abs(p) > Math.abs(ost.p)) ost.p = p; } else s.l.push({m, do: m + 60, p});
    }
    s.dok = dok - 60;
  } catch { s.dok = dok; } finally { stromoLiczy = false; }
}
function pilnujStromizn(j, v) {
  if (!ust.stromo) return; if (stromizny?.j !== j) stromizny = {j, dok: 0, l: []};
  szukajStromizn(j);
  const s = stromizny.l.find(q => !q.bylo && q.m > j.gdzie - 10); if (!s || v < 1 || s.m - j.gdzie > Math.max(80, v * 8)) return;
  s.bylo = true; const ile = Math.abs(s.p) > 50 ? 'ponad 50' : 'ok. ' + Math.round(Math.abs(s.p)), d = Math.max(0, s.m - j.gdzie), co = s.p > 0 ? 'Stromy podjazd' : 'Stromy zjazd';
  komunikat(ZNAK[s.p > 0 ? 'gora' : 'dol'], `${co}, ${ile}%`, d > 25 ? `za ${metryDo(d)}` : 'tuż przed Tobą', '', 7000); pik(1050, 'pikPrzeszkoda');
  mow(`${d > 25 ? `Za ${Math.max(30, Math.round(d / 10) * 10)} metrów s` : 'S'}${co.slice(1).toLowerCase()}, ${ile.replace('ok.', 'około')} procent.`);
}

/* ---------- „Jadę” czy „Omiń” ---------- */
// niepewne kawałki, między którymi jest mniej niż pół kilometra, to dla kierowcy jedna droga
let niepewneNa = null, zgodNaNiepewne = 0;
function kawalkiNiepewne(j) {
  const l = []; j.w.czesci.forEach((c, i) => { if (c.r !== 'niepewna') return; const od = i ? j.konce[i - 1] : 0, dok = j.konce[i], o = l[l.length - 1]; if (o && od - o.do < 500) { o.do = dok; o.ile += dok - od; o.cz.push([od, dok]); } else l.push({od, do: dok, ile: dok - od, cz: [[od, dok]]}); });
  return l.filter(q => q.ile > 200);
}
function pilnujNiepewnych(j, v) {
  if (!ust.pytajNiepewne || zgodNaNiepewne >= 3) return; if (niepewneNa?.j !== j) niepewneNa = {j, l: kawalkiNiepewne(j)};
  const s = niepewneNa.l.find(q => !q.bylo && q.od > j.gdzie); if (!s || v < 1 || s.od - j.gdzie > Math.max(150, v * 14) || s.od - j.gdzie < 20 || !$('karta').hidden || !$('zglos').hidden) return;
  s.bylo = true; const km = s.ile < 950 ? metryDo(s.ile) : pl(s.ile / 1000, 1) + ' km';
  mow('Przed Tobą niepewna droga. Jedziesz czy omijasz?');
  karta(`Niepewna droga za ${metryDo(s.od - j.gdzie)}, razem ${km}`, 'Jadę', () => { if (++zgodNaNiepewne === 3) podpisz('Nie pytam już w tej jeździe', 4000); }, 'Omiń', () => ominNiepewna(s), 15);
}
function ominNiepewna(s) {
  const j = jazdaPo; if (!j?.wTrasie || !ostatni) return;
  plan.omijane = []; for (const [a, b] of s.cz) for (let m = a + 15; m < b; m += 90) if (plan.omijane.length < 40) plan.omijane.push(kawalek(j, m, m)[0]);
  j.tu = gdzieJa(); mow('Szukam innej drogi.'); podpisz('Szukam innej drogi…', 4000); nowaStad(true);
}
// innej drogi nie ma: zostaje stara trasa
function brakObjazduNiepewnej() { plan.omijane = []; jazdaPo.odNowa = false; mow('Innej drogi nie ma. Zostaje ta.'); podpisz('Innej drogi nie ma, zostaje ta', 5000); }

/* ---------- rezerwaty i tereny wojskowe ---------- */
// obszary.json: [rodzaj: r rezerwat, n park narodowy, w wojsko, nazwa, [pierścienie jako przyrosty ×100000]]; parzystość przecięć rozstrzyga dziury
let obszary = null, wObszarze = null, pozaObszarem = 0;
const wPierscieniach = (p, l) => { let w = false; for (const r of l) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if ((r[i][1] > p[1]) !== (r[k][1] > p[1]) && p[0] < (r[k][0] - r[i][0]) * (p[1] - r[i][1]) / (r[k][1] - r[i][1]) + r[i][0]) w = !w; return w; };
const OBSZAR = {r: 'Rezerwat przyrody', n: 'Park narodowy', w: 'Teren wojskowy'};
async function wczytajObszary() {
  const d = await (await fetch('../obszary.json')).json();
  obszary = d.map(([r, n, l]) => { const p = l.map(rozpakuj), x = p[0].map(q => q[0]), y = p[0].map(q => q[1]); return {r, n, p, x0: Math.min(...p.flatMap(a => a.map(q => q[0]))), x1: Math.max(...p.flatMap(a => a.map(q => q[0]))), y0: Math.min(...p.flatMap(a => a.map(q => q[1]))), y1: Math.max(...p.flatMap(a => a.map(q => q[1])))}; });
  dodajObszary();
}
function dodajObszary() {
  if (!obszary || !mapa?.getSource?.('drogi') || mapa.getSource('obszary')) return;
  mapa.addSource('obszary', {type: 'geojson', attribution: 'Obszary chronione i wojskowe: © OpenStreetMap', data: {type: 'FeatureCollection', features: obszary.map(o => ({type: 'Feature', properties: {r: o.r === 'n' ? 'r' : o.r, n: o.n || OBSZAR[o.r]}, geometry: {type: 'Polygon', coordinates: o.p}}))}});
  const przed = mapa.getStyle().layers.find(w => /^road_/.test(w.id) && !SCIEZKI.test(w.id))?.id || 'drogi-brzeg', kolor = ['match', ['get', 'r'], 'w', '#c0392b', '#2f9e4f'];
  mapa.addLayer({id: 'obszary', type: 'fill', source: 'obszary', minzoom: 8, paint: {'fill-color': kolor, 'fill-opacity': ['match', ['get', 'r'], 'w', .2, .26]}}, przed);
  mapa.addLayer({id: 'obszary-brzeg', type: 'line', source: 'obszary', minzoom: 9, paint: {'line-color': kolor, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1, 15, 3], 'line-dasharray': [3, 2]}}, przed);
  const zNapisem = mapa.getStyle().layers.find(w => w.type === 'symbol' && w.layout?.['text-font']);
  if (zNapisem) mapa.addLayer({id: 'obszary-nazwy', type: 'symbol', source: 'obszary', minzoom: 11.5, layout: {'text-field': ['get', 'n'], 'text-font': zNapisem.layout['text-font'], 'text-size': 13, 'text-max-width': 8}, paint: {'text-color': ['match', ['get', 'r'], 'w', '#7d1f12', '#14532a'], 'text-halo-color': '#f4e8cb', 'text-halo-width': 1.6}});
  ustawObszary();
}
function ustawObszary() { for (const id of ['obszary', 'obszary-brzeg', 'obszary-nazwy']) if (mapa?.getLayer?.(id)) mapa.setLayoutProperty(id, 'visibility', ust.obszary ? 'visible' : 'none'); }
// po publicznym asfalcie przez rezerwat wolno jechać, więc odzywam się dopiero na gruntówce
function pilnujObszarow(c, v) {
  if (!obszary || !ust.obszary) return; const p = [c.longitude, c.latitude];
  const o = obszary.find(q => p[0] > q.x0 && p[0] < q.x1 && p[1] > q.y0 && p[1] < q.y1 && wPierscieniach(p, q.p));
  if (!o) { if (wObszarze && ++pozaObszarem >= 5) wObszarze = null; return; } pozaObszarem = 0;
  if (o === wObszarze || v < 1 || !kotwica || !naGruncieTu(c)) return;
  wObszarze = o; const wojsko = o.r === 'w', n = o.n ? `: ${o.n.replace(/^(rezerwat( przyrody)?|park narodowy) /i, '')}` : '';
  pik(1050, 'pikPrzeszkoda'); mow(wojsko ? 'Uwaga, teren wojskowy. Zawróć.' : `Wjechałeś ${o.r === 'n' ? 'do parku narodowego' : 'do rezerwatu'}. Autem wolno tylko po drodze publicznej.`);
  karta(wojsko ? `Teren wojskowy${n}. Wstęp wzbroniony` : `${OBSZAR[o.r]}${n}. Autem tylko po drodze publicznej`, 'Wyprowadź mnie', () => wyjazdZ(o, p), 'Wiem', null, 20);
}
const naGruncieTu = c => siatkaGruntu && kurs != null && (() => { const k = kurs * Math.PI / 180, g = najblizszaDroga(siatkaGruntu, c, k); return g.ile <= 25 && g.ile < (siatka ? najblizszaDroga(siatka, c, k).ile : Infinity); })();
// najbliższe miejsce za granicą obszaru staje się następnym punktem trasy
function wyjazdZ(o, p) {
  let naj = null, ile = Infinity;
  for (const r of o.p) for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], dx = (b[0] - a[0]) * JX, dy = (b[1] - a[1]) * JY, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * JX * dx + (p[1] - a[1]) * JY * dy) / (dx * dx + dy * dy || 1))), q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], d = metrow(q, p); if (d < ile) { ile = d; naj = q; } }
  // najchętniej na najbliższy asfalt poza obszarem, a gdy go w okolicy nie znam, tuż za granicę
  let as = null, dA = Infinity; const byly = new Set(); for (const l of siatka?.values() || []) for (const q of l) { if (byly.has(q)) continue; byly.add(q); const d = metrow(q.a, p); if (d < dA && !wPierscieniach(q.a, o.p)) { dA = d; as = q.a; } }
  const k = 150 / Math.max(ile, 1), cel = as ? [...as, 'Wyjazd'] : [naj[0] + (naj[0] - p[0]) * k, naj[1] + (naj[1] - p[1]) * k, 'Wyjazd'];
  // z dala od znanych dróg trasa zaczynałaby się poza obszarem, więc mówię tylko, w którą stronę
  const c = {longitude: p[0], latitude: p[1]}, tu = Math.min(...[siatka, siatkaGruntu].flatMap(s => s ? [0, 1, 2, 3, 4, 5, 6, 7].map(k => najblizszaDroga(s, c, k * Math.PI / 4)).map(d => d.naj?.r.startsWith('zakaz') ? Infinity : d.ile) : []));
  if (siatka && !(tu < 60)) {
    const m = metrow(cel, p), kat = Math.atan2((cel[0] - p[0]) * JX, (cel[1] - p[1]) * JY) * 180 / Math.PI, t = `Do drogi poza obszarem masz ${m < 950 ? Math.round(m / 50) * 50 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'} na ${['północ', 'północny wschód', 'wschód', 'południowy wschód', 'południe', 'południowy zachód', 'zachód', 'północny zachód'][Math.round((kat + 360) / 45) % 8]}`;
    komunikat('', 'Wróć tą samą drogą', t, '', 9000); mow('Nie ma tu drogi dla aut, wróć tą samą. ' + t.replace(/ m na/, ' metrów na').replace(/ km na/, ' kilometra na') + '.'); return;
  }
  mow('Kieruję do najbliższej drogi poza obszarem.');
  if (jazdaPo?.wTrasie) dodajPoDrodze(cel); else { Object.assign(plan, {zapis: null, start: null, zMapy: false, cele: [cel], powrot: ''}); plan.jedzPo = true; przelicz(); }
}

/* ---------- przechył auta ---------- */
// czujniki telefonu w uchwycie: na płaskim zapamiętuję, jak telefon wisi, i liczę odchylenie od tego ułożenia
const PRZECHYL = 'gruntowkiproba-przechyl';
let grawitacja = null, zeroP = wczytaj(PRZECHYL, null), czujnikP = false;
const iloczynW = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], iloczynS = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], jednostka = a => { const d = Math.hypot(...a) || 1; return a.map(x => x / d); };
if (!Array.isArray(zeroP?.g) || zeroP.g.length !== 3 || !zeroP.g.every(Number.isFinite)) zeroP = null;
function odczytP(e) { const g = e.accelerationIncludingGravity; if (g?.x == null) return; const a = [g.x, g.y, g.z]; grawitacja = grawitacja ? grawitacja.map((x, i) => x * .92 + a[i] * .08) : a; }
// ekran telefonu patrzy do tyłu auta: oś w górę to grawitacja z płaskiego, w prawo to poprzek ekranu
function przechyl() {
  if (!grawitacja || !zeroP) return null;
  const gora = jednostka(zeroP.g), obr = (screen.orientation?.angle || 0) * Math.PI / 180, ekran = [Math.cos(obr), -Math.sin(obr), 0], prawo = jednostka(ekran.map((x, i) => x - gora[i] * iloczynS(ekran, gora))), tyl = iloczynW(prawo, gora), g = jednostka(grawitacja);
  return {bok: Math.atan2(iloczynS(g, prawo), iloczynS(g, gora)) * -180 / Math.PI, przod: Math.atan2(iloczynS(g, tyl), iloczynS(g, gora)) * -180 / Math.PI};
}
async function wlaczPrzechyl() {
  if (czujnikP) return true;
  // iPhone pyta o zgodę i tylko po dotknięciu; bez niej czujnik po prostu milczy
  try { await window.DeviceMotionEvent?.requestPermission?.(); } catch { return false; }
  if (!('ondevicemotion' in window)) return false; addEventListener('devicemotion', odczytP); return czujnikP = true;
}
function pokazPrzechyl() {
  $('przechyl').hidden = !ust.przechyl || plan.otwarty; if (!ust.przechyl) return;
  const p = przechyl(), s = $('przechylStan');
  if (!p) { s.textContent = grawitacja ? 'Stań na płaskim i dotknij' : czujnikP ? 'Czekam na czujnik' : 'Dotknij, żeby włączyć'; return; }
  const bok = Math.round(p.bok), przod = Math.round(p.przod); $('przechylBok').style.transform = `rotate(${bok}deg)`; $('przechylPrzod').style.transform = `rotate(${-przod}deg)`;
  s.textContent = `${Math.abs(bok)}° bok, ${Math.abs(przod)}° ${przod < 0 ? 'w dół' : 'w górę'}`; $('przechyl').classList.toggle('zle', Math.abs(bok) >= 25 || Math.abs(przod) >= 30);
}
$('przechyl').onclick = async () => {
  if (!await wlaczPrzechyl()) { podpisz('Telefon nie daje dostępu do czujnika', 4000); return; }
  if (!grawitacja) { podpisz('Czekam na czujnik'); return; } if (srednia > 1) { podpisz('Zeruj na postoju, na płaskim'); return; }
  zeroP = {g: grawitacja}; zachowaj(PRZECHYL, zeroP); podpisz('Przechył wyzerowany'); pokazPrzechyl();
};
function przechylZmiana() { if (ust.przechyl) wlaczPrzechyl().then(ok => { if (!ok) podpisz('Telefon nie daje dostępu do czujnika', 4000); }); pokazPrzechyl(); }
setInterval(() => { if (ust.przechyl && document.visibilityState === 'visible') pokazPrzechyl(); }, 250);
if (ust.przechyl) wlaczPrzechyl(); pokazPrzechyl();

function pilnujTerenu(c, v) {
  pilnujObszarow(c, v); const j = jazdaPo; if (!j?.wTrasie || j.pytane || plan.otwarty) return;
  pilnujStromizn(j, v); pilnujNiepewnych(j, v);
}
wczytajObszary().catch(() => {});
