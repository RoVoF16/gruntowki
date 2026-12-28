'use strict';
// Wyszukiwarka miejsc i adresów z plików w folderze d2 (OpenStreetMap). Działa bez zasięgu i niczego nie wysyła.
// miejsca.json: k = rodzaje, d = [rodzaj, nazwa, gdzie, długość, szerokość]; adresy.json: [miejscowość, x, y, ulice, kafelek]; a_X_Y.json: numery domów
const RODZAJE = {
  paliwo: ['Stacja paliw', ['stacja benzynowa', 'stacja paliw', 'stacje benzynowe', 'stacje paliw', 'stacja', 'paliwo', 'benzyna', 'tankowanie', 'cpn', 'lpg', 'diesel']],
  sklep: ['Sklep', ['sklep spozywczy', 'sklepy', 'sklep', 'supermarket', 'market', 'zakupy', 'spozywczy']],
  jedzenie: ['Jedzenie', ['restauracja', 'restauracje', 'jedzenie', 'obiad', 'bar', 'kawa', 'kawiarnia', 'fast food', 'pizzeria']],
  nocleg: ['Nocleg', ['nocleg', 'noclegi', 'hotel', 'kemping', 'camping', 'pole namiotowe', 'schronisko']],
  warsztat: ['Warsztat', ['warsztat', 'mechanik', 'serwis']], myjnia: ['Myjnia', ['myjnia', 'myjnie', 'mycie']], parking: ['Parking', ['parking', 'parkingi']],
  widok: ['Punkt widokowy', ['punkt widokowy', 'punkty widokowe', 'widok']], atrakcja: ['Atrakcja', ['atrakcje', 'atrakcja', 'zwiedzanie', 'zamki', 'ruiny']],
  apteka: ['Apteka', ['apteka', 'apteki']], szpital: ['Szpital', ['szpital', 'sor', 'pogotowie']], bankomat: ['Bankomat', ['bankomat', 'bankomaty', 'gotowka']],
  toaleta: ['Toaleta', ['toaleta', 'toalety', 'wc']], woda: ['Woda', ['woda pitna', 'woda', 'zrodlo']], czesci: ['Części i opony', ['czesci', 'opony', 'motoryzacyjny', 'wulkanizacja']], budowlany: ['Sklep budowlany', ['budowlany', 'narzedzia']],
  szczyt: ['Szczyt', ['szczyt', 'szczyty']], m1: ['Miasto'], m2: ['Miasto'], m3: ['Wieś'], m4: ['Część miejscowości'], m5: ['Okolica']};
const SKROTY = ['paliwo', 'sklep', 'jedzenie', 'nocleg', 'warsztat', 'myjnia', 'parking', 'atrakcja', 'widok', 'woda'];
const WAGA_R = {m1: 0, m2: 1, m3: 2, m4: 3, m5: 5};
const uprosc = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9/]+/g, ' ').trim();
const POMIN = new Set(['ul', 'ulica', 'al', 'pl', 'os', 'nr', 'numer', 'w', 'we', 'na', 'przy']);
const metrow = (a, b) => Math.hypot((a[0] - b[0]) * JX, (a[1] - b[1]) * JY);
let baza_ = null, pytanieNr = 0;
const plikD = n => fetch(DANE + n).then(o => { if (!o.ok) throw 0; return o.json(); });
const wczytajBaze = () => baza_ ||= Promise.all([plikD('miejsca.json'), plikD('adresy.json')]).then(([m, a]) => ({
  miejsca: m.d.map(([k, n, gdzie, x, y]) => ({r: m.k[k], n, gdzie, p: [x / 1e5, y / 1e5], s: uprosc(n).split(' '), g: uprosc(gdzie).split(' ')})),
  adresy: a.map(([n, x, y, ulice, plik], i) => ({i, n, plik, p: [x / 1e5, y / 1e5], x, y, s: uprosc(n).split(' '), ulice, u: ulice.map(q => uprosc(q).split(' '))})),
})).catch(e => { baza_ = null; throw e; });
const skadLicze = () => gdzieJa() || (mapa ? [mapa.getCenter().lng, mapa.getCenter().lat] : [16.75, 50.93]);
const pasuje = (t, slowa) => slowa.some(s => s.startsWith(t));

function rodzajZ(q) {
  let naj = null;
  for (const [r, [, hasla]] of Object.entries(RODZAJE)) for (const h of hasla || []) if ((q === h || q.startsWith(h + ' ')) && (!naj || h.length > naj.h.length)) naj = {r, h, reszta: q.slice(h.length).trim()};
  if (!naj && q.length > 3) for (const [r, [, hasla]] of Object.entries(RODZAJE)) if (hasla?.some(h => h.startsWith(q))) return {r, reszta: ''};
  return naj;
}
// najbliższe z rodzaju; w trakcie prowadzenia najpierw te przy trasie, którą mam jeszcze przed sobą
function najblizsze(baza, r, reszta) {
  const tu = skadLicze(), t = reszta.split(' ').filter(x => x && !POMIN.has(x));
  let l = baza.miejsca.filter(m => m.r === r && t.every(x => pasuje(x, m.s) || pasuje(x, m.g))).map(m => ({...m, d: metrow(m.p, tu)})).sort((a, b) => a.d - b.d);
  const j = jazdaPo?.wTrasie ? jazdaPo : null;
  if (j) {
    l = l.slice(0, 80);
    for (const m of l) { const g = naTrasie(m.p[0], m.p[1], j.gdzie, j.gdzie + 60000); m.przy = g.d < 1500; if (m.przy) m.d = Math.max(0, g.m - j.gdzie); }
    l.sort((a, b) => !!b.przy - !!a.przy || a.d - b.d);
  }
  return l.slice(0, 12);
}
// „dokladnie” to wpisany tekst z polskimi znakami: Ślęża ma wygrać ze Ślęzą
function poNazwie(baza, q, dokladnie = '') {
  const t = q.split(' ').filter(x => !POMIN.has(x)), tu = skadLicze(); if (!t.length) return [];
  const o = [];
  for (const m of baza.miejsca) {
    let wNazwie = 0, ok = true; for (const x of t) { if (pasuje(x, m.s)) wNazwie++; else if (!pasuje(x, m.g)) { ok = false; break; } }
    if (!ok || !wNazwie) continue;
    const cale = m.s.join(' '), d = metrow(m.p, tu);
    o.push({...m, d, w: (WAGA_R[m.r] ?? 3) + Math.min(5, d / 20000) - (cale === t.join(' ') ? 4 : cale.startsWith(t.join(' ')) ? 1.5 : 0) - (m.n.toLowerCase() === dokladnie ? 2 : 0)});
  }
  return o.sort((a, b) => a.w - b.w).slice(0, 12);
}
const nrDomu = x => /^\d+[a-z]{0,2}(\/\d*[a-z]?)?$/.test(x);
async function adresy(baza, q) {
  const w = q.split(' ').filter(x => !POMIN.has(x)), i = w.findLastIndex((x, k) => k && nrDomu(x)), nr = i < 0 ? null : w[i], t = w.filter((x, k) => k !== i), tu = skadLicze();
  if (!t.length || t.join('').length < 3) return [];
  const o = [];
  for (const m of baza.adresy) {
    const d = metrow(m.p, tu), wM = t.map(x => pasuje(x, m.s));
    if (nr && wM.every(Boolean) && m.ulice.includes('')) o.push({m, k: m.ulice.indexOf(''), w: d / 20000 - (m.s.length === t.length ? 2 : 0)});
    m.u.forEach((s, k) => { if (!m.ulice[k]) return; let u = 0; for (let j = 0; j < t.length; j++) { if (pasuje(t[j], s)) u++; else if (!wM[j]) return; } if (u) o.push({m, k, w: Math.min(6, d / 20000) + (s.length - u) * .3}); });
  }
  const naj = o.sort((a, b) => a.w - b.w).slice(0, 8);
  const pliki = new Map(await Promise.all([...new Set(naj.map(x => x.m.plik))].map(async f => [f, await plikD(`a_${f}.json`).catch(() => null)])));
  const wyn = [];
  for (const {m, k} of naj) {
    const z = pliki.get(m.plik)?.[m.i]?.[k]; if (!z) continue;
    const nry = z[0].split('|'), pkt = []; let x = m.x, y = m.y; for (let j = 0; j < z[1].length; j += 2) { x += z[1][j]; y += z[1][j + 1]; pkt.push([x / 1e5, y / 1e5]); }
    const maly = nry.map(n => n.toLowerCase()); let j = nr ? maly.indexOf(nr) : pkt.length >> 1, uwaga = '';
    if (j < 0) { const c = parseInt(nr); j = 0; maly.forEach((n, l) => { if (Math.abs(parseInt(n) - c) < Math.abs(parseInt(maly[j]) - c)) j = l; }); uwaga = `nie mam numeru ${nr.toUpperCase()}, najbliższy to ${nry[j]}`; }
    const ulica = m.ulice[k] || m.n;
    wyn.push({r: 'adres', n: nr ? `${ulica} ${nry[j]}` : ulica, gdzie: (m.ulice[k] ? m.n : '') + (uwaga ? (m.ulice[k] ? ', ' : '') + uwaga : ''), p: pkt[j], d: metrow(pkt[j], tu), dokladny: nr && !uwaga});
  }
  return wyn.sort((a, b) => !!b.dokladny - !!a.dokladny || a.d - b.d);
}

/* ---------- okienko ---------- */
let otwartyWynik = -1, wyniki = [];
function pokazWyniki(l, pusto) {
  wyniki = l; otwartyWynik = -1; const o = $('szukajWyniki'); o.replaceChildren();
  $('szukajInfo').textContent = l.length ? '' : pusto; $('szukajInfo').hidden = !!l.length;
  l.forEach((m, i) => {
    const w = document.createElement('div'), g = document.createElement('button'), b = document.createElement('b'), s = document.createElement('span'), d = document.createElement('i');
    g.type = 'button'; g.className = 'wynik'; g.setAttribute('aria-expanded', false); b.textContent = m.n;
    const rodzaj = RODZAJE[m.r]?.[0]; s.textContent = [rodzaj && uprosc(rodzaj) !== uprosc(m.n) ? rodzaj : '', m.gdzie].filter(Boolean).join(', '); d.textContent = (m.d < 950 ? metryDo(m.d) : pl(m.d / 1000, m.d < 9950 ? 1 : 0) + ' km') + (m.przy ? ', przy trasie' : '');
    g.append(b, d, s); g.onclick = () => rozwin(i); w.append(g); o.append(w);
  });
}
function rozwin(i) {
  const o = $('szukajWyniki'); o.querySelectorAll('.akcje').forEach(x => x.remove()); o.querySelectorAll('.wynik').forEach(x => x.setAttribute('aria-expanded', false));
  if (otwartyWynik === i) { otwartyWynik = -1; return; }
  otwartyWynik = i; const m = wyniki[i], p = [...m.p, m.n], a = document.createElement('div'); a.className = 'akcje';
  const guzik = (t, klasa, f) => { const g = document.createElement('button'); g.type = 'button'; g.textContent = t; if (klasa) g.className = klasa; g.onclick = f; a.append(g); };
  const zamknij = () => $('szukaj').close();
  if (plan.cele.length) { guzik('Dodaj do trasy', 'glowny', () => { zamknij(); dodajPoDrodze(p); }); guzik('Jedź tylko tu', '', () => { zamknij(); jedzDo({n: m.n, p}); }); }
  else guzik('Jedź tu', 'glowny', () => { zamknij(); jedzDo({n: m.n, p}); });
  guzik('Pokaż na mapie', '', () => { zamknij(); pokazMiejsce(m); });
  o.children[i].append(a); o.children[i].firstChild.setAttribute('aria-expanded', true); a.scrollIntoView({block: 'nearest'});
}
async function szukajTeraz() {
  const nr = ++pytanieNr, q = uprosc($('szukajPole').value);
  document.querySelectorAll('#szukajSkroty button').forEach(b => b.setAttribute('aria-pressed', uprosc(b.textContent) === q));
  if (!q) { pokazWyniki([], 'Wpisz adres, nazwę miejsca albo wybierz rodzaj powyżej.'); return; }
  let baza; if (!baza_) pokazWyniki([], 'Wczytuję miejsca…');
  try { baza = await wczytajBaze(); } catch { if (nr === pytanieNr) pokazWyniki([], 'Nie mam jeszcze listy miejsc w telefonie. Otwórz wyszukiwarkę raz z zasięgiem, potem zadziała bez niego.'); return; }
  if (nr !== pytanieNr) return;
  const r = rodzajZ(q), blisko = r ? najblizsze(baza, r.r, r.reszta) : []; let nazwy = blisko.length ? [] : poNazwie(baza, q, $('szukajPole').value.trim().toLowerCase());
  if (blisko.length) { pokazWyniki(blisko, ''); return; }
  if (nazwy.length) pokazWyniki(nazwy, '');
  const a = await adresy(baza, q); if (nr !== pytanieNr) return;
  const zNumerem = q.split(' ').slice(1).some(nrDomu), l = (zNumerem ? [...a, ...nazwy] : [...nazwy.slice(0, 8), ...a]).slice(0, 14);
  if (a.length || !nazwy.length) pokazWyniki(l, 'Nic nie znalazłem. Sprawdź pisownię albo dopisz miejscowość.');
}
let szukajTik = 0;
$('szukajPole').oninput = () => { clearTimeout(szukajTik); szukajTik = setTimeout(szukajTeraz, 220); };
$('szukajFormularz').onsubmit = e => { e.preventDefault(); clearTimeout(szukajTik); szukajTeraz(); $('szukajPole').blur(); };
for (const r of SKROTY) { const b = document.createElement('button'); b.type = 'button'; b.textContent = RODZAJE[r][0]; b.onclick = () => { $('szukajPole').value = b.textContent; $('szukajPole').blur(); szukajTeraz(); }; $('szukajSkroty').append(b); }
function otworzSzukanie() { menu(false); $('szukaj').showModal(); wczytajBaze().catch(() => {}); if ($('szukajPole').value) szukajTeraz(); else pokazWyniki([], 'Wpisz adres, nazwę miejsca albo wybierz rodzaj powyżej.'); }
for (const id of ['lupa', 'szukajMenu', 'szukajPlan']) $(id).onclick = otworzSzukanie;

// podgląd miejsca na mapie, bez zmiany trasy
let podgladZ = null;
function pokazMiejsce(m) {
  schowajPodglad(); if (!mapa) return;
  sledz = false; $('wroc').setAttribute('aria-pressed', false);
  const el = document.createElement('div'); el.className = 'punkt podglad'; el.innerHTML = pinezka('', '#5b2a86', '#fff');
  podgladZ = new maplibregl.Marker({element: el, anchor: 'bottom'}).setLngLat(m.p).addTo(mapa);
  $('podgladNazwa').textContent = m.n; $('podglad').hidden = false; document.body.classList.add('podglada');
  $('podgladJedz').textContent = plan.cele.length ? 'Dodaj' : 'Jedź tu'; $('podgladJedz').onclick = () => { schowajPodglad(); const p = [...m.p, m.n]; if (plan.cele.length) dodajPoDrodze(p); else jedzDo({n: m.n, p}); };
  mapa.easeTo({center: m.p, zoom: Math.max(15, mapa.getZoom()), offset: [0, plan.otwarty ? -$('dol').offsetHeight / 2 : 0], duration: 600});
}
function schowajPodglad() { podgladZ?.remove(); podgladZ = null; $('podglad').hidden = true; document.body.classList.remove('podglada'); }
$('podgladZamknij').onclick = schowajPodglad;

// w trakcie jazdy miejsce staje się następnym przystankiem, a przy planowaniu trafia tam, gdzie najmniej się nadkłada
function dodajPoDrodze(p) {
  const j = jazdaPo;
  if (j?.wTrasie && !plan.otwarty) {
    const m = plan.wynik.punktyM || [], zostaly = plan.uzyte.filter((_, i) => m[i] > j.gdzie + 30); if (plan.powrot) zostaly.push(plan.skad);
    Object.assign(plan, {start: null, zMapy: false, cele: [p, ...zostaly], powrot: ''}); przelicz();
    podpisz('Dodane: ' + p[2]); mow(`Dodane. Najpierw ${p[2]}.`); return;
  }
  const l = [poczatek(), ...plan.cele], n = l.length; if (plan.powrot && l[0]) l.push(l[0]);
  let gdzie = plan.cele.length, naj = Infinity;
  for (let i = 0; i < l.length - 1; i++) if (l[i]) { const d = metrow(l[i], p) + metrow(p, l[i + 1]) - metrow(l[i], l[i + 1]); if (d < naj) { naj = d; gdzie = Math.min(i, n - 1); } }
  zapamietaj(); plan.cele.splice(gdzie, 0, p); plan.nowy = p; otworzPlan(true); przelicz(true); podpisz(`Dodane jako punkt ${gdzie + 1}`);
}
