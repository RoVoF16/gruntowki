'use strict';
// Wyszukiwarka miejsc i adresów ze wszystkich województw w folderze d3 (OpenStreetMap). Działa bez zasięgu i niczego nie wysyła.
// nazwy.json: k = rodzaje, g = położenia, d = [rodzaj, nazwa, nr położenia, przyrost długości, przyrost szerokości, inne nazwy]
// miejsca.json: k = rodzaje, d = [rodzaj, nazwa, gdzie, długość, szerokość]; adresy.json: [miejscowość, x, y, ulice, kafelek]; a_X_Y.json: numery domów
const RODZAJE = {
  paliwo: ['Stacja paliw', ['stacja benzynowa', 'stacja paliw', 'stacje benzynowe', 'stacje paliw', 'stacja', 'paliwo', 'benzyna', 'tankowanie', 'cpn', 'lpg', 'diesel']],
  sklep: ['Sklep', ['sklep spozywczy', 'sklepy', 'sklep', 'supermarket', 'market', 'zakupy', 'spozywczy']],
  jedzenie: ['Jedzenie', ['restauracja', 'restauracje', 'jedzenie', 'obiad', 'bar', 'kawa', 'kawiarnia', 'fast food', 'pizzeria']],
  nocleg: ['Nocleg', ['nocleg', 'noclegi', 'hotel', 'pensjonat', 'schronisko']], kemping: ['Kemping', ['kemping', 'kempingi', 'camping', 'pole namiotowe', 'biwak']],
  warsztat: ['Warsztat', ['warsztat', 'mechanik', 'serwis']], myjnia: ['Myjnia', ['myjnia', 'myjnie', 'mycie']], parking: ['Parking', ['parking', 'parkingi']],
  ognisko: ['Miejsce na ognisko', ['ognisko', 'ogniska', 'miejsce na ognisko', 'palenisko', 'grill']],
  widok: ['Punkt widokowy', ['punkt widokowy', 'punkty widokowe', 'widok']], atrakcja: ['Atrakcja', ['atrakcje', 'atrakcja', 'zwiedzanie', 'zamki', 'ruiny']],
  apteka: ['Apteka', ['apteka', 'apteki']], szpital: ['Szpital', ['szpital', 'sor', 'pogotowie']], bankomat: ['Bankomat', ['bankomat', 'bankomaty', 'gotowka']],
  toaleta: ['Toaleta', ['toaleta', 'toalety', 'wc']], woda: ['Woda', ['woda pitna', 'woda', 'zrodlo']], czesci: ['Części i opony', ['czesci', 'opony', 'motoryzacyjny', 'wulkanizacja']], budowlany: ['Sklep budowlany', ['budowlany', 'narzedzia']],
  szczyt: ['Szczyt', ['szczyt', 'szczyty']], m1: ['Miasto'], m2: ['Miasto'], m3: ['Wieś'], m4: ['Część miejscowości'], m5: ['Okolica'],
  firma: ['Firma'], sklepy: ['Sklep'], salon: ['Salon samochodowy'], szkola: ['Szkoła'], przedszkole: ['Przedszkole'], uczelnia: ['Uczelnia'], urzad: ['Urząd'], policja: ['Policja'], straz: ['Straż pożarna'], poczta: ['Poczta'], bank: ['Bank'],
  zdrowie: ['Przychodnia lub gabinet'], weterynarz: ['Weterynarz'], kosciol: ['Kościół'], swiatynia: ['Świątynia'], cmentarz: ['Cmentarz'], park: ['Park'], sport: ['Obiekt sportowy'], dworzec: ['Dworzec lub stacja'], przystanek: ['Przystanek'], budynek: ['Budynek']};
const SKROTY = ['paliwo', 'sklep', 'jedzenie', 'nocleg', 'kemping', 'ognisko', 'warsztat', 'myjnia', 'parking', 'atrakcja', 'widok', 'woda'];
const WAGA_R = {m1: 0, m2: 1, m3: 2, m4: 3, m5: 5, dworzec: 2.5, firma: 3.3, sklepy: 3.5, budynek: 4.5, park: 5, sport: 5, przystanek: 5};
const uprosc = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9/]+/g, ' ').trim();
const POMIN = new Set(['ul', 'ulica', 'al', 'pl', 'os', 'nr', 'numer', 'w', 'we', 'na', 'przy']);
const metrow = (a, b) => Math.hypot((a[0] - b[0]) * JX, (a[1] - b[1]) * JY);
let baza_ = null, pierwsza_ = null, pytanieNr = 0;
// województwa od najbliższego: szukać można, gdy tylko wczyta się pierwsze, a reszta dochodzi w tle, z oddechem dla ekranu
// którego nie ma w telefonie i nie da się pobrać, to pomijam i próbuję znowu przy następnym szukaniu
async function odNajblizszego() {
  const [x, y] = skadLicze(), s = await wezSpis().catch(() => new Map()), d = {};
  for (const [n, l] of s) { const [i, j] = n.split('_').map(Number), m = Math.hypot((i + .5) * KX - x, ((j + .5) * KY - y) * 1.6); for (const w of l) d[w] = Math.min(d[w] ?? Infinity, m); }
  return Object.keys(WOJE).sort((a, b) => (d[a] ?? 99) - (d[b] ?? 99));
}
// nazwy.json: firmy, sklepy, szkoły, urzędy, przystanki; jest ich dużo, więc trzymam same napisy, bez rozbijania na słowa
async function wczytajNazwy(b, w) {
  const o = await wezPlik(w + '/nazwy.json').catch(() => null); if (!o) { b.brakNazw = true; return; }
  let x = 0, y = 0; const g = o.g.map(q => ' ' + uprosc(q));
  for (const [i, [k, n, gd, dx, dy, inne]] of o.d.entries()) {
    x += dx; y += dy; b.nazwy.push({r: o.k[k], n, gdzie: o.g[gd], p: [x / 1e5, y / 1e5], t: ' ' + uprosc(n), g: g[gd], inne: inne?.split('|')});
    if (i % 4000 === 3999) await new Promise(r => setTimeout(r));
  }
}
const wczytajBaze = () => baza_ ||= (async () => {
  const b = {miejsca: [], adresy: [], nazwy: [], miasta: new Set(), brak: [], cala: false}; let mam; pierwsza_ = new Promise(r => { mam = r; });
  try {
    for (const w of await odNajblizszego()) {
      try {
        const [m, a] = await Promise.all([wezPlik(w + '/miejsca.json'), wezPlik(w + '/adresy.json')]);
        for (const [k, n, gdzie, x, y] of m.d) b.miejsca.push({r: m.k[k], n, gdzie, p: [x / 1e5, y / 1e5], s: uprosc(n).split(' '), g: uprosc(gdzie).split(' ')});
        for (const m of b.miejsca) if (m.r === 'm1' || m.r === 'm2') b.miasta.add(m.s.join(' '));
        a.forEach(([n, x, y, ulice, plik], i) => b.adresy.push({i, n, plik: `${w}/a_${plik}.json`, p: [x / 1e5, y / 1e5], x, y, s: uprosc(n).split(' '), ulice, u: ulice.map(q => uprosc(q).split(' '))}));
      } catch { b.brak.push(w); continue; }
      await new Promise(r => setTimeout(r));
      if (mam) { await wczytajNazwy(b, w); b.zNazwami = w; mam(b); mam = null; }
    }
    // ogniska dla wszystkich województw są w jednym pliku; kamery na światłach z tego samego pliku bierze radary.js
    const o = await fetch('../punkty.json').then(o => o.json()).catch(() => null); if (o) { for (const [k, n, gdzie, x, y] of o.d) if (o.k[k] === 'ognisko') b.miejsca.push({r: o.k[k], n, gdzie, p: [x / 1e5, y / 1e5], s: uprosc(n).split(' '), g: uprosc(gdzie).split(' ')}); } else b.brak.push('ogniska');
  } finally { mam?.(null); }
  if (!b.miejsca.length) throw 0;
  resztaNazw(b); return b;
})().catch(e => { baza_ = pierwsza_ = null; throw e; });
// na końcu nazwy z pozostałych województw; otwarte szukanie odświeżam, bo mogło coś dojść
async function resztaNazw(b) {
  for (const w of Object.keys(WOJE)) if (w !== b.zNazwami && !b.brak.includes(w)) await wczytajNazwy(b, w);
  b.cala = true; if (b.brak.length || b.brakNazw) setTimeout(() => { baza_ = pierwsza_ = null; }, 30000);
  if ($('szukaj').open && $('szukajPole').value && !$('szukajWyniki').querySelector('.akcje')) szukajTeraz();
}
// to, co już mam: pierwsze województwo wystarcza, żeby zacząć szukać
const bazaNaJuz = async () => { const cala = wczytajBaze(); return await pierwsza_ || cala; };
const skadLicze = () => gdzieJa() || (mapa ? [mapa.getCenter().lng, mapa.getCenter().lat] : [16.75, 50.93]);
const pasuje = (t, slowa) => slowa.some(s => s.startsWith(t));
// Wpisane miasto ma pierwszeństwo przed podobnymi: „Tarnów” przed „Tarnowskie Góry”, „Łódź” przed „Aleksandrów Łódzki”.
// Zwraca, jak daleko miejsce jest od wpisanego miasta: 0 w nim (albo żadnego nie wpisano), 1 to samo słowo w dłuższej nazwie, 2 tylko podobny początek
function przyMiescie(baza, t) {
  let miasto = ''; for (let i = 0; i < t.length; i++) for (let j = i + 1; j <= t.length; j++) { const x = t.slice(i, j).join(' '); if (x.length > miasto.length && baza.miasta.has(x)) miasto = x; }
  return !miasto ? () => 0 : (n, gdzie) => { const c = [n, ...gdzie.split(',')].map(uprosc); return c.includes(miasto) ? 0 : c.some(x => ` ${x} `.includes(` ${miasto} `)) ? 1 : 2; };
}

function rodzajZ(q) {
  let naj = null;
  for (const [r, [, hasla]] of Object.entries(RODZAJE)) for (const h of hasla || []) if ((q === h || q.startsWith(h + ' ')) && (!naj || h.length > naj.h.length)) naj = {r, h, reszta: q.slice(h.length).trim()};
  if (!naj && q.length > 3) for (const [r, [, hasla]] of Object.entries(RODZAJE)) if (hasla?.some(h => h.startsWith(q))) return {r, reszta: ''};
  return naj;
}
// najbliższe z rodzaju; w trakcie prowadzenia najpierw te przy trasie, którą mam jeszcze przed sobą
function najblizsze(baza, r, reszta) {
  const tu = skadLicze(), t = reszta.split(' ').filter(x => x && !POMIN.has(x)), miasto = przyMiescie(baza, t);
  let l = baza.miejsca.filter(m => m.r === r && t.every(x => pasuje(x, m.s) || pasuje(x, m.g))).map(m => ({...m, d: metrow(m.p, tu), obok: miasto(m.n, m.gdzie)})).sort((a, b) => a.obok - b.obok || a.d - b.d);
  const j = jazdaPo?.wTrasie ? jazdaPo : null;
  if (j) {
    l = l.slice(0, 80);
    for (const m of l) { const g = naTrasie(m.p[0], m.p[1], j.gdzie, j.gdzie + 60000); m.przy = g.d < 1500; if (m.przy) m.d = Math.max(0, g.m - j.gdzie); }
    l.sort((a, b) => a.obok - b.obok || !!b.przy - !!a.przy || a.d - b.d);
  }
  return l.slice(0, 12);
}
// „dokladnie” to wpisany tekst z polskimi znakami: Ślęża ma wygrać ze Ślęzą
function poNazwie(baza, q, dokladnie = '') {
  const t = q.split(' ').filter(x => !POMIN.has(x)), tu = skadLicze(), miasto = przyMiescie(baza, t); if (!t.length) return [];
  const o = [];
  for (const m of baza.miejsca) {
    let wNazwie = 0, ok = true; for (const x of t) { if (pasuje(x, m.s)) wNazwie++; else if (!pasuje(x, m.g)) { ok = false; break; } }
    if (!ok || !wNazwie) continue;
    const cale = m.s.join(' '), d = metrow(m.p, tu);
    o.push({...m, d, w: miasto(m.n, m.gdzie) * 20 + (WAGA_R[m.r] ?? 3) + Math.min(5, d / 20000) - (cale === t.join(' ') ? 4 : cale.startsWith(t.join(' ')) ? 1.5 : 0) - (m.n.toLowerCase() === dokladnie ? 2 : 0)});
  }
  // nazwy: liczy się też druga nazwa, a wtedy dopisuję ją, żeby było wiadomo, skąd wynik
  const st = t.map(x => ' ' + x), caleT = ' ' + t.join(' ');
  for (const m of baza.nazwy) {
    let j = '', s = m.t, wNazwie = st.filter(x => s.includes(x)).length;
    if (wNazwie < st.length && m.inne) for (const q of m.inne) { const i = ' ' + uprosc(q), ile = st.filter(x => i.includes(x)).length; if (ile > wNazwie) { wNazwie = ile; s = i; j = q; } }
    if (!wNazwie || wNazwie < st.length && !st.every(x => s.includes(x) || m.g.includes(x))) continue;
    const d = metrow(m.p, tu); o.push({r: m.r, n: m.n, gdzie: m.gdzie, p: m.p, tez: j, d, w: miasto(m.n, m.gdzie) * 20 + (WAGA_R[m.r] ?? 3) + Math.min(5, d / 20000) - (s === caleT ? 4 : s.startsWith(caleT) ? 1.5 : 0) - (m.n.toLowerCase() === dokladnie ? 2 : 0)});
  }
  // to samo miejsce z obu list albo kilka słupków przystanku to jeden wynik
  const l = [];
  for (const m of o.sort((a, b) => a.w - b.w)) { const prz = m.r === 'przystanek'; if (!l.some(x => (x.r === 'przystanek') === prz && metrow(x.p, m.p) < (prz ? 600 : 300) && uprosc(x.n) === uprosc(m.n))) l.push(m); if (l.length > 15) break; }
  return l;
}
const nrDomu = x => /^\d+[a-z]{0,2}(\/\d*[a-z]?)?$/.test(x);
async function adresy(baza, q) {
  const w = q.split(' ').filter(x => !POMIN.has(x)), i = w.findLastIndex((x, k) => k && nrDomu(x)), nr = i < 0 ? null : w[i], t = w.filter((x, k) => k !== i), tu = skadLicze(), miasto = przyMiescie(baza, t);
  if (!t.length || t.join('').length < 3) return [];
  const o = [];
  for (const m of baza.adresy) {
    const d = metrow(m.p, tu), wM = t.map(x => pasuje(x, m.s)), obok = miasto(wM.some(Boolean) ? m.n : '', '');
    if (nr && wM.every(Boolean) && m.ulice.includes('')) o.push({m, obok, k: m.ulice.indexOf(''), w: obok * 20 + d / 20000 - (m.s.length === t.length ? 2 : 0)});
    m.u.forEach((s, k) => { if (!m.ulice[k]) return; let u = 0; for (let j = 0; j < t.length; j++) { if (pasuje(t[j], s)) u++; else if (!wM[j]) return; } if (u) o.push({m, obok, k, w: obok * 20 + Math.min(6, d / 20000) + (s.length - u) * .3}); });
  }
  const naj = o.sort((a, b) => a.w - b.w).slice(0, 8);
  const pliki = new Map(await Promise.all([...new Set(naj.map(x => x.m.plik))].map(async f => [f, await wezPlik(f).catch(() => null)])));
  const wyn = [];
  for (const {m, k, obok} of naj) {
    const z = pliki.get(m.plik)?.[m.i]?.[k]; if (!z) continue;
    const nry = z[0].split('|'), pkt = []; let x = m.x, y = m.y; for (let j = 0; j < z[1].length; j += 2) { x += z[1][j]; y += z[1][j + 1]; pkt.push([x / 1e5, y / 1e5]); }
    const maly = nry.map(n => n.toLowerCase()); let j = nr ? maly.indexOf(nr) : pkt.length >> 1, uwaga = '';
    if (j < 0) j = maly.findIndex(n => n.split(/[/-]/).includes(nr));      // „80” to też „80/82”
    if (j < 0) { const c = parseInt(nr); j = 0; maly.forEach((n, l) => { if (Math.abs(parseInt(n) - c) < Math.abs(parseInt(maly[j]) - c)) j = l; }); uwaga = `nie mam numeru ${nr.toUpperCase()}, najbliższy to ${nry[j]}`; }
    const ulica = m.ulice[k] || m.n;
    wyn.push({r: 'adres', n: nr ? `${ulica} ${nry[j]}` : ulica, gdzie: (m.ulice[k] ? m.n : '') + (uwaga ? (m.ulice[k] ? ', ' : '') + uwaga : ''), p: pkt[j], d: metrow(pkt[j], tu), dokladny: nr && !uwaga, obok});
  }
  return wyn.sort((a, b) => a.obok - b.obok || !!b.dokladny - !!a.dokladny || a.d - b.d);
}

/* ---------- warto zobaczyć ---------- */
// OpenStreetMap nie mówi, co jest sławne, więc sortuję po rodzaju miejsca z nazwy i po odległości
const ZNANE = /^zamek ksiaz$|chojnik|czocha|grodziec|zamek bolkow|zamek grodno|osowka$|wlodarz|szczeliniec wielki|bledne skaly|kopalnia zlota w|jaskinia niedzwiedzia|twierdza (srebrna|klodzko)|wodospad (kamienczyka|szklarki)|hala stulecia|panorama raclawicka|kosciol pokoju|cystersow w lubiazu|^stara kopalnia$|palmiarnia|afrykarium|hydropolis|kolejkowo|kolorowe jeziorka|zapora pilchowice|projekt arado|gross rosen/;
const WARTE = [[ZNANE, 9], [/ruin|fort\b/, 4.5], [/zamek|zamku|zameczek|twierdza/, 7], [/wodospad|kaskada|jaskinia|skaln|wawoz|przelom/, 6], [/palac|kopalni|sztoln|podziemn|wieza|wiadukt|zapora|osowka|riese|klasztor/, 5], [/muzeum|skala|skaly|arboretum|zoo|ogrod|panorama|schron|bunkier/, 4], [/\bpark|rynek|ratusz|wapiennik|kamieniolom|browar|teznia|stadnina/, 2]];
const NIEWARTE = /nie istnieje|archiwum|zestaw kolowy|pozostalosci|krzyz pokutny|tablica|wybieg|fundament|pomnik|kapliczka/;
const ocena = m => { const s = m.s.join(' '); return NIEWARTE.test(s) ? -4 : (WARTE.find(([w]) => w.test(s))?.[1] || 1) + (m.r === 'widok' && s !== 'punkt widokowy' ? 3 : 0); };
function wartoZobaczyc(baza, miasto, r) {
  const promien = miasto.r === 'm3' ? 6000 : 12000, o = [];
  // w parku miniatur stoją „Zamek Książ” i „Wieża Eiffla”, a to tylko modele
  const modele = baza.modele ||= baza.miejsca.filter(m => /miniatur|minieuro/.test(m.s.join(' '))).map(m => m.p), model = m => modele.some(p => metrow(p, m.p) < 250) && !/miniatur/.test(m.s.join(' '));
  for (const m of baza.miejsca) if (m.r === r) { const c = metrow(m.p, miasto.p); if (c <= promien && !model(m)) o.push({...m, d: c, w: ocena(m) - c / (promien / 2)}); }
  const l = []; for (const m of o.sort((a, b) => b.w - a.w)) if (!l.some(x => x.n === m.n && metrow(x.p, m.p) < 400)) l.push(m);
  return l;
}
const miejscowosc = m => /^m[123]$/.test(m?.r || '');
function kafelekWarto(baza, miasto) {
  const l = {atrakcja: wartoZobaczyc(baza, miasto, 'atrakcja'), widok: wartoZobaczyc(baza, miasto, 'widok')}; if (!l.atrakcja.length && !l.widok.length) return null;
  const k = document.createElement('section'), h = document.createElement('h3'), w = document.createElement('div'), lista = document.createElement('div'); k.className = 'warto'; w.className = 'wybor'; lista.className = 'wartoLista'; h.textContent = 'Warto zobaczyć: ' + miasto.n;
  let r = l.atrakcja.length ? 'atrakcja' : 'widok', ile = 4;
  const rysuj = () => {
    w.replaceChildren(...[['atrakcja', 'Atrakcje'], ['widok', 'Punkty widokowe']].filter(([x]) => l[x].length).map(([x, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${t} (${l[x].length})`; b.setAttribute('aria-pressed', x === r); b.onclick = () => { r = x; ile = 4; rysuj(); }; return b; }));
    lista.replaceChildren(...l[r].slice(0, ile).map(m => wierszW(m, 'od centrum')));
    if (l[r].length > ile) { const b = document.createElement('button'); b.type = 'button'; b.className = 'wiecej'; b.textContent = 'Pokaż więcej'; b.onclick = () => { ile += 12; rysuj(); }; lista.append(b); }
  };
  rysuj(); k.append(h, w, lista); return k;
}

/* ---------- okienko ---------- */
function pokazWyniki(l, pusto, warto) {
  const o = $('szukajWyniki'); o.replaceChildren();
  $('szukajInfo').textContent = l.length ? '' : pusto; $('szukajInfo').hidden = !!l.length;
  // kafelek z atrakcjami stoi zaraz pod miejscowością, której dotyczy
  l.forEach((m, i) => { o.append(wierszW(m)); if (!i && warto) o.append(warto); });
}
function wierszW(m, dopisek = '') {
  const w = document.createElement('div'), g = document.createElement('button'), b = document.createElement('b'), s = document.createElement('span'), d = document.createElement('i');
  g.type = 'button'; g.className = 'wynik'; g.setAttribute('aria-expanded', false); b.textContent = m.n;
  const rodzaj = RODZAJE[m.r]?.[0]; s.textContent = [!dopisek && rodzaj && uprosc(rodzaj) !== uprosc(m.n) ? rodzaj : '', m.tez && 'inaczej: ' + m.tez, m.gdzie, dopisek && `${metryDo(m.d)} ${dopisek}`].filter(Boolean).join(', ');
  if (!dopisek) d.textContent = (m.d < 950 ? metryDo(m.d) : pl(m.d / 1000, m.d < 9950 ? 1 : 0) + ' km') + (m.przy ? ', przy trasie' : '');
  g.append(b, d, s); g.onclick = () => rozwin(m, w); w.append(g); return w;
}
function rozwin(m, w) {
  const byl = w.querySelector('.akcje'), o = $('szukajWyniki'); o.querySelectorAll('.akcje').forEach(x => x.remove()); o.querySelectorAll('.wynik').forEach(x => x.setAttribute('aria-expanded', false));
  if (byl) return;
  const p = [...m.p, m.n], a = document.createElement('div'); a.className = 'akcje';
  const guzik = (t, klasa, f) => { const g = document.createElement('button'); g.type = 'button'; g.textContent = t; if (klasa) g.className = klasa; g.onclick = f; a.append(g); };
  const zamknij = () => $('szukaj').close();
  if (plan.cele.length) { guzik('Dodaj do trasy', 'glowny', () => { zamknij(); dodajPoDrodze(p); }); guzik('Jedź tylko tu', '', () => { zamknij(); jedzDo({n: m.n, p}); }); }
  else guzik('Jedź tu', 'glowny', () => { zamknij(); jedzDo({n: m.n, p}); });
  guzik('Pokaż na mapie', '', () => { zamknij(); pokazMiejsce(m); });
  w.append(a); w.firstChild.setAttribute('aria-expanded', true); a.scrollIntoView({block: 'nearest'});
}
async function szukajTeraz() {
  const nr = ++pytanieNr, q = uprosc($('szukajPole').value);
  document.querySelectorAll('#szukajSkroty button').forEach(b => b.setAttribute('aria-pressed', uprosc(b.textContent) === q));
  if (!q) { pokazWyniki([], 'Wpisz adres, nazwę miejsca albo wybierz rodzaj powyżej.'); return; }
  let baza; if (!baza_) pokazWyniki([], 'Wczytuję miejsca…');
  try { baza = await bazaNaJuz(); } catch { if (nr === pytanieNr) pokazWyniki([], 'Nie mam jeszcze listy miejsc w telefonie. Otwórz wyszukiwarkę raz z zasięgiem, potem zadziała bez niego.'); return; }
  if (nr !== pytanieNr) return;
  const r = rodzajZ(q), blisko = r ? najblizsze(baza, r.r, r.reszta) : []; let nazwy = blisko.length ? [] : poNazwie(baza, q, $('szukajPole').value.trim().toLowerCase());
  if (blisko.length) { pokazWyniki(blisko, ''); return; }
  const warto = miejscowosc(nazwy[0]) ? kafelekWarto(baza, nazwy[0]) : null;
  if (nazwy.length) pokazWyniki(nazwy, '', warto);
  const a = await adresy(baza, q); if (nr !== pytanieNr) return;
  const zNumerem = q.split(' ').slice(1).some(nrDomu), prz = nazwy.filter(m => m.r === 'przystanek'), inne = nazwy.filter(m => m.r !== 'przystanek');
  // ulica o tej nazwie w okolicy wygrywa z miejscami, które tylko ją przypominają albo są daleko; przystanek nazwany od ulicy zawsze po niej
  const qq = q.split(' ').filter(x => !POMIN.has(x)).join(' '), naj = inne[0], mocne = naj && (miejscowosc(naj) || naj.r === 'szczyt' || naj.d < 10000 && uprosc(naj.tez || naj.n) === qq), ul = mocne ? -1 : a.findIndex(m => m.d < 30000 && uprosc(m.n) === qq);
  if (ul >= 0) inne.unshift(...a.splice(ul, 1));
  const l = (zNumerem ? [...a, ...inne, ...prz] : [...inne.slice(0, 8), ...a, ...prz]).slice(0, 14);
  if (a.length || !nazwy.length || prz.length) pokazWyniki(l, baza.cala ? 'Nic nie znalazłem. Sprawdź pisownię albo dopisz miejscowość.' : 'Szukam jeszcze w dalszych województwach…', l[0] === nazwy[0] ? warto : null);
}
let szukajTik = 0;
$('szukajPole').oninput = () => { clearTimeout(szukajTik); szukajTik = setTimeout(szukajTeraz, 220); };
$('szukajFormularz').onsubmit = e => { e.preventDefault(); clearTimeout(szukajTik); szukajTeraz(); $('szukajPole').blur(); };
for (const r of SKROTY) { const b = document.createElement('button'); b.type = 'button'; b.textContent = RODZAJE[r][0]; b.onclick = () => { $('szukajPole').value = b.textContent; $('szukajPole').blur(); szukajTeraz(); }; $('szukajSkroty').append(b); }
function otworzSzukanie() { menu(false); $('szukaj').showModal(); $('szukajPole').focus(); wczytajBaze().catch(() => {}); if ($('szukajPole').value) szukajTeraz(); else pokazWyniki([], 'Wpisz adres, nazwę miejsca albo wybierz rodzaj powyżej.'); }
for (const id of ['lupa', 'szukajMenu']) $(id).onclick = otworzSzukanie;
// biały pasek w planowaniu: od razu puste pole i klawiatura
$('szukajPlan').onclick = () => { $('szukajPole').value = ''; otworzSzukanie(); };

// podgląd miejsca na mapie, bez zmiany trasy
let podgladZ = null;
function pokazMiejsce(m, stoj) {
  schowajPodglad(); if (!mapa) return;
  sledz = false; $('wroc').setAttribute('aria-pressed', false);
  const el = document.createElement('div'); el.className = 'punkt podglad'; el.innerHTML = pinezka('', '#5b2a86', '#fff');
  podgladZ = new maplibregl.Marker({element: el, anchor: 'bottom'}).setLngLat(m.p).addTo(mapa);
  $('podgladNazwa').textContent = m.n; $('podglad').hidden = $('podgladJedz').hidden = false; document.body.classList.add('podglada');
  $('podgladJedz').textContent = plan.cele.length ? 'Dodaj' : 'Jedź tu'; $('podgladJedz').onclick = () => { schowajPodglad(); const p = [...m.p, m.n]; if (plan.cele.length) dodajPoDrodze(p); else jedzDo({n: m.n, p}); };
  if (!stoj) mapa.easeTo({center: m.p, zoom: Math.max(15, mapa.getZoom()), offset: poziomo() ? [Math.round(($('dol').getBoundingClientRect().left - innerWidth) / 2 + 36), 20] : [0, plan.otwarty ? -zajete() / 2 : 0], duration: 600});
}
function schowajPodglad() { podgladZ?.remove(); podgladZ = null; mapa?.getSource?.('slad')?.setData({type: 'FeatureCollection', features: []}); $('podglad').hidden = true; document.body.classList.remove('podglada'); }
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
