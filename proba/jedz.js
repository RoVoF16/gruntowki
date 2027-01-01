'use strict';
// Prowadzenie po ułożonej trasie: okienko ze skrętem, strzałka na mapie, głos z wyłącznikiem, pytanie po zjechaniu z trasy.
const GLOS = 'gruntowkiproba-glos';
let mowi = true, jazdaPo = null;
try { mowi = localStorage.getItem(GLOS) !== '0'; } catch {}
const pokazGlos = () => { $('glosNaw').setAttribute('aria-checked', mowi); $('cisza').setAttribute('aria-pressed', !mowi); };
$('cisza').onclick = () => { $('glosNaw').onclick(); podpisz(mowi ? 'Głos włączony' : 'Głos wyciszony'); };
$('glosNaw').onclick = () => { mowi = !mowi; try { localStorage.setItem(GLOS, mowi ? '1' : '0'); } catch {} window.kopiaZmiana?.(USTAW); pokazGlos(); if (mowi) powiedz('Głos włączony.'); else mowa?.cancel(); };
pokazGlos();
const mow = t => { if (mowi) powiedz(t); };

const OPIS = {prosto: 'prosto', lekkoP: 'lekko w prawo', lekkoL: 'lekko w lewo', prawo: 'w prawo', lewo: 'w lewo', ostroP: 'ostro w prawo', ostroL: 'ostro w lewo',
  zjazd: 'zjazd w prawo', trzymajP: 'trzymaj się prawej', trzymajL: 'trzymaj się lewej', zawroc: 'zawróć', niepewna: 'niepewna droga', meta: 'meta', punkt: 'Twój punkt'};
const opisz = s => s.t === 'rondo' ? `rondo, ${s.zjazd}. zjazd` : OPIS[s.t];
const PORZADKOWE = ['', 'pierwszy', 'drugi', 'trzeci', 'czwarty', 'piąty', 'szósty', 'siódmy', 'ósmy'];
const wypowiedz = s => s.t === 'rondo' ? `na rondzie ${PORZADKOWE[s.zjazd] || s.zjazd + '.'} zjazd` : s.t === 'niepewna' ? 'niepewna droga, sprawdź znaki' : s.t === 'punkt' ? 'dojedziesz do swojego punktu' : s.t === 'zjazd' ? 'zjedź w prawo zjazdem' : s.t === 'zawroc' ? 'zawróć tam, gdzie wolno' : OPIS[s.t];
const NAW = {asfalt: 'asfalt', wolno: 'gruntowa', niepewna: 'niepewna'};
// strzałki okienka, w układzie 48×48
const STRZALKA = {prosto: 'M24 43V9M14 18 24 8l10 10', lekkoP: 'M18 43V28L33 13M20 11h14v14', prawo: 'M14 43V26a8 8 0 0 1 8-8h17M30 8l10 10-10 10', ostroP: 'M14 43V12l19 19M34 17v15H19', trzymajP: 'M16 43V30L32 14V7M23 14l9-9 9 9',
  zjazd: 'M16 43V7M16 27 35 12M22 10h14v14', zawroc: 'M34 43V20a10 10 0 0 0-20 0v14M5 26l9 9 9-9', niepewna: 'M24 8 43 41H5ZM24 20v9M24 34.500v.5', meta: 'M12 43V7h24l-6 8 6 8H12', punkt: 'M24 42S10 28 10 19a14 14 0 0 1 28 0c0 9-14 23-14 23ZM24 19v.5'};
const LUSTRO = {lekkoL: 'lekkoP', lewo: 'prawo', ostroL: 'ostroP', trzymajL: 'trzymajP'};
// rondo objeżdżam w prawo, czyli przeciwnie do zegara; strzałka wychodzi tam, gdzie naprawdę jest zjazd (kąt: 0 prosto, 90 w prawo, -90 w lewo)
function rysujRondo(kat = 0) {
  const r = Math.max(-140, Math.min(140, kat)) * Math.PI / 180, p = (o, k) => `${(24 + o * Math.sin(k)).toFixed(1)} ${(23 - o * Math.cos(k)).toFixed(1)}`, x = 24 + 20 * Math.sin(r), y = 23 - 20 * Math.cos(r);
  const ramie = o => `${(x - 8 * Math.sin(r + o)).toFixed(1)} ${(y + 8 * Math.cos(r + o)).toFixed(1)}`;
  return `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="23" r="9.500" stroke-width="3" opacity=".4"/><path stroke-width="5" d="M24 45V32.500A9.500 9.500 0 ${kat < 0 ? 1 : 0} 0 ${p(9.5, r)}L${p(20, r)}M${ramie(.75)}L${p(20, r)}L${ramie(-.75)}"/></svg>`;
}
const rysunek = (t, kat) => t === 'rondo' ? rysujRondo(kat) : `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round"${LUSTRO[t] ? ' style="transform:scaleX(-1)"' : ''}><path d="${STRZALKA[LUSTRO[t] || t]}"/></svg>`;

// nowa trasa z trasa.js: spłaszczam do jednej linii z metrami od startu
// JX: metry na stopień długości; w Wielkopolsce stopień jest krótszy niż pod Kłodzkiem, więc trasa.js podaje szerokość, dla której liczył
let JX = 111320 * Math.cos(51 * Math.PI / 180); const JY = 111320;
function nowaTrasa(w) {
  if (!w?.blad) dojechane = false; if (w?.szer) JX = 111320 * Math.cos(w.szer * Math.PI / 180);
  // nowej trasy nie ma: w trakcie jazdy zostaje stara
  // innej drogi nie ma: kończę prowadzenie, zamiast prowadzić przez miejsce nie do przejechania
  if (w?.blad && jazdaPo?.odNowa && plan.omijane?.length) { brakObjazduNiepewnej(); return false; }
  if (w?.blad === 'blokada' && jazdaPo?.odNowa) { mow('Nie ma objazdu. Dalej tą trasą nie przejedziesz.'); karta(`Nie ma objazdu. Dalej jest: ${coBlokuje(w)}`, 'Zmień trasę', () => otworzPlan(true), 'Zamknij'); }
  else if (w?.blad && jazdaPo?.odNowa) { jazdaPo.odNowa = false; mow('Stąd nie znalazłem nowej trasy.'); return false; }
  if (!w?.czesci) { jazdaPo = null; minione = []; $('pytanie').hidden = true; pokazSkret(null); rysujSkret(null); pokazCel(); return true; }
  const p = [], m = [0], konce = [];
  for (const c of w.czesci) { for (const q of c.p) { const o = p[p.length - 1]; if (o) { const d = Math.hypot((q[0] - o[0]) * JX, (q[1] - o[1]) * JY); if (d < .05) continue; m.push(m[m.length - 1] + d); } p.push(q); } konce.push(m[m.length - 1]); }
  // po przeliczeniu w trakcie jazdy prowadzę dalej, bez czekania na dojazd
  const tu = jazdaPo?.odNowa ? jazdaPo.tu : null, cicho = jazdaPo?.cicho;
  if (tu) { if (jazdaPo.gdzie > 1) minione.push(kawalek(jazdaPo, 0, jazdaPo.gdzie)); } else minione = [];
  jazdaPo = {konce, szaro: 0, p, m, dl: m[m.length - 1], w, skrety: w.zakrety, i: 0, gdzie: 0, wTrasie: false, poza: 0, powiedziane: new Set(), pytane: false, tu, szukam: !!tu, odM: metry, odNowa: false};
  if (tu) { jazdaPo.wTrasie = naTrasie(tu[0], tu[1], 0, 200).d < 50; pokazSkret(null); }
  $('pytanie').hidden = true;
  if (tu && !cicho) { mow('Mam nową trasę.'); podpisz(`Nowa trasa, ${pl(jazdaPo.dl / 1000, 1)} km`, 4000); }
  pokazCel(); return true;
}
const NOWA_PO = 150;         // metry od zjechania z trasy, po których sama liczy się nowa; w mieście od razu, czyli po ok. 50 m
const wMiescie = j => !!j.w.miasto?.some(([a, b]) => j.gdzie >= a - 50 && j.gdzie <= b + 50);
// ulice trasy, z której kierowca zjechał: najbliższe 3 km bez okolicy mety; przy kilku zjazdach pod rząd zbieram je razem
let stareUlice = null;
function zjechane(j) {
  const s = stareUlice?.siec === j.w.siec && metry - stareUlice.odM < 3000 ? stareUlice.odc : [], do_ = Math.min(j.gdzie + 3000, j.dl - 400);
  return stareUlice = {siec: j.w.siec, odM: metry, odc: [...new Set([...s, ...(j.w.odc || []).filter(([, m]) => m > j.gdzie + 1 && m <= do_).map(([e]) => e)])]};
}
function naTrasie(px, py, od, dok) {
  const {p, m} = jazdaPo; let naj = {d: Infinity, m: 0, k: 0};
  for (let i = 1; i < p.length; i++) {
    if (m[i] < od || m[i - 1] > dok) continue;
    const ax = (p[i - 1][0] - px) * JX, ay = (p[i - 1][1] - py) * JY, dx = (p[i][0] - p[i - 1][0]) * JX, dy = (p[i][1] - p[i - 1][1]) * JY, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy);
    // na pętli ten sam kawałek może być dwa razy: przy remisie wygrywa bliższy początku i zgodny z kierunkiem jazdy
    const zle = kurs != null && l2 && kat(Math.atan2(dx, dy) * 180 / Math.PI, kurs) > 100 ? 15 : 0;
    if (d + zle < naj.d - .5) naj = {d: d + zle, m: m[i - 1] + t * Math.sqrt(l2)};
  }
  return naj;
}
function prowadz(c, v) {
  const j = jazdaPo; if (!j || plan.otwarty) return;
  const px = c.longitude, py = c.latitude, tol = 25 + Math.min(25, c.accuracy);
  let g = j.wTrasie ? naTrasie(px, py, j.gdzie - 60, j.gdzie + 400) : naTrasie(px, py, 0, Infinity);
  if (j.wTrasie && g.d > tol) { const h = naTrasie(px, py, j.gdzie - 60, Infinity); if (h.d < 15) g = h; }
  if (!j.wTrasie) {
    if (g.d > 50) {
      // po przeliczeniu dalej jadę drogą, której nie mam na mapie: co 500 m po cichu próbuję od nowa
      if (j.szukam && metry - j.odM > 500) { j.tu = [px, py]; nowaStad(true); return; }
      // jeszcze nie na trasie: kierunek w linii prostej do najbliższego miejsca trasy
      const s = j.p[0], doS = Math.hypot((s[0] - px) * JX, (s[1] - py) * JY);
      pokazSkret({t: 'punkt'}, j.szukam ? g.d : doS, `do ${j.szukam ? '' : 'startu '}trasy, w linii prostej`); return;
    }
    j.wTrasie = true; j.gdzie = g.m; mow('Prowadzę po trasie.'); if (j.w === plan.wynik) zapiszPrzejazd();
  }
  if (j.odNowa && j.pytane) { pokazSkret({t: 'prosto'}, 0, 'liczę nową trasę'); $('skretM').textContent = 'Jedź dalej'; return; }
  if (g.d > tol + 10) {
    // w mieście nie pytam, bo skrzyżowania są gęsto: dwa odczyty poza trasą i liczę nową
    // poza miastem pytam, co dalej; bez odpowiedzi po 150 m od zjechania liczę nową trasę (ale daję co najmniej 4 sekundy), a po powrocie na trasę pytanie samo znika
    if (!j.pytane && v > 1.5 && ++j.poza === 1) j.odM = metry - g.d, j.miasto = wMiescie(j);   // zjechałem wcześniej, mniej więcej o tyle, ile mam już do trasy
    if (!j.pytane && j.miasto && j.poza >= 2) { j.pytane = true; j.tu = [px, py]; rysujSkret(null); pik(1050, 'pikTrasa'); nowaStad(); return; }
    if (!j.pytane && j.poza >= 4) { j.pytane = true; j.pytaneOd = Date.now(); $('pytanie').hidden = false; rysujSkret(null); pik(1050, 'pikTrasa'); mow('Zjechałeś z trasy.'); }
    // nie znalazł stąd drogi: w mieście co 200 m próbuję jeszcze raz
    if (j.pytane && j.miasto && metry - j.probaM > 200) { j.tu = [px, py]; nowaStad(true); return; }
    if (j.pytane) {
      j.tu = [px, py]; pokazSkret({t: 'punkt'}, naTrasie(px, py, 0, Infinity).d, 'do trasy, w linii prostej');
      if (!$('pytanie').hidden) { const zost = NOWA_PO - (metry - j.odM); $('pytanieIle').textContent = zost > 5 ? `Nowa za ${metryDo(zost)}` : 'Zaraz nowa'; if (zost <= 0 && Date.now() - j.pytaneOd >= 4000) nowaStad(); }
    }
    return;
  }
  if (j.pytane) { j.pytane = false; $('pytanie').hidden = true; mow('Wróciłeś na trasę.'); }
  j.poza = 0; j.gdzie = g.m; zapiszPostep(j);
  if (Math.abs(j.gdzie - j.szaro) >= 20) { j.szaro = j.gdzie; rysuj(); }
  while (j.i < j.skrety.length && j.skrety[j.i].m < j.gdzie - 12) { const s = j.skrety[j.i++]; if (!['niepewna', 'punkt'].includes(s.t)) j.poSkrecie = s.do || s.m; }
  // trasa prowadzi w drugą stronę niż stoi auto: zaraz po objeździe mówię od razu, w trakcie jazdy po trzech pomiarach
  const kaw = kurs == null || j.dl - j.gdzie < 40 ? [] : kawalek(j, j.gdzie, j.gdzie + 15), k0 = kaw[0], k1 = kaw[kaw.length - 1];
  const tylem = kaw.length > 1 && kat(Math.atan2((k1[0] - k0[0]) * JX, (k1[1] - k0[1]) * JY) * 180 / Math.PI, kurs) > 135;
  j.tyl = tylem ? (j.tyl || (j.szukam && j.gdzie < 30 ? 2 : 0)) + (j.gdzie < 30 && j.szukam || v > 1.5 ? 1 : 0) : 0;
  // w mieście i na trasie samym asfaltem nie każę zawracać: liczę nową trasę w tę stronę, w którą jedzie auto
  // zawracanie zostaje, gdy świeżo policzona trasa od niego się zaczyna (ślepa droga, blokada), i na wycieczce gruntówkami; miejsca nie wskazuję, bo znaku mogę nie znać
  if (j.tyl >= 3 && v > 1.5 && !(j.szukam && j.gdzie < 30) && (wMiescie(j) || plan.cel <= 5) && !(metry - j.probaM < 200)) { j.pytane = j.miasto = true; j.tu = [px, py]; rysujSkret(null); nowaStad(); return; }
  if (j.tyl >= 3) { if (!j.zawrocone) { j.zawrocone = true; mow('Zawróć, gdy będzie to możliwe.'); } pokazSkret({t: 'zawroc'}, 0, 'gdy będzie to możliwe'); $('skretM').textContent = 'Zawróć'; rysujSkret(null); pokazCel(); return; }
  if (!tylem) j.zawrocone = false;
  const s = j.skrety[j.i]; pokazCel();
  if (!s) return;
  const d = Math.max(0, s.m - j.gdzie), n = j.skrety[j.i + 1], potem = n && n.m - s.m < 70 && n.t !== 'niepewna' && n.t !== 'meta' ? n : null;
  if (s.t === 'meta' && d < 20) { mow('Jesteś na mecie.'); minione.push(j.p); jazdaPo = null; dojechane = true; koniecPostepu(); koniecJazdy(); rysuj(); pokazSkret(null); rysujSkret(null); pokazCel(); podpisz('Jesteś na mecie'); return; }
  pokazSkret(s, d, null, potem); rysujSkret(s);
  // głos: 500 m, 100 m i tuż przed; przy większej prędkości trochę wcześniej
  const raz = (k, t) => { const q = j.i + k; if (!j.powiedziane.has(q)) { j.powiedziane.add(q); mow(t); } };
  const blisko = 18 + v * 2.2, setka = Math.max(120, 60 + v * 6), do_ = wypowiedz(s), dalej = potem ? `, potem ${wypowiedz(potem)}` : '';
  const zaokr = x => x > 750 ? 'Za kilometr ' : `Za ${x > 150 ? Math.round(x / 50) * 50 : Math.max(50, Math.round(x / 10) * 10)} metrów `;
  if (s.t === 'meta') { if (d < 300) raz('m', `${zaokr(d)}meta.`); return; }
  if (d <= blisko) { if (s.t === 'punkt') raz('t', 'To Twój punkt.'); else if (s.t !== 'niepewna') raz('t', do_[0].toUpperCase() + do_.slice(1) + dalej + '.'); j.powiedziane.add(j.i + 's'); j.powiedziane.add(j.i + 'p'); }
  else if (d <= setka) { raz('s', zaokr(d) + do_ + dalej + '.'); j.powiedziane.add(j.i + 'p'); }
  else if (d <= (v > 22 ? 1100 : 520) && d > 330 && ust.zapowiedz) raz('p', zaokr(d) + do_ + '.');
}
$('wracam').onclick = () => { $('pytanie').hidden = true; };
function nowaStad(cicho) {
  $('pytanie').hidden = true; if (!jazdaPo || jazdaPo.odNowa) return;
  jazdaPo.odNowa = true; jazdaPo.probaM = metry; jazdaPo.cicho = !!cicho; if (!cicho) mow('Liczę nową trasę.'); trasaStad(jazdaPo.tu, jazdaPo.gdzie, jazdaPo.pytane || !jazdaPo.wTrasie ? zjechane(jazdaPo) : null);
}
$('zmienTrase').onclick = () => nowaStad();
function pokazSkret(s, d, opis, potem) {
  window.jeepSkret?.(s, d, opis, potem);
  $('skret').hidden = !s; if (!s) return;
  $('skret').classList.toggle('blisko', d < 200 && !opis); $('skret').classList.toggle('uwaga', s.t === 'niepewna');
  const rys = s.t + (s.kat ?? ''); if ($('skretRys').dataset.t !== rys) { $('skretRys').dataset.t = rys; $('skretRys').innerHTML = rysunek(s.t, s.kat); }
  $('skretM').textContent = metryDo(d);
  $('skretOpis').textContent = opis || (s.t === 'niepewna' ? 'niepewna droga, sprawdź znaki' : opisz(s) + (s.n && s.t !== 'meta' && s.t !== 'punkt' ? ', ' + NAW[s.n] : ''));
  $('skretPotem').hidden = !potem; if (potem) $('skretPotem').textContent = 'potem ' + opisz(potem);
}
// trzeci kafelek: bez trasy przejechane kilometry, na trasie ile zostało
function pokazCel() {
  const j = jazdaPo?.wTrasie ? jazdaPo : null, z = j ? j.dl - j.gdzie : 0;
  $('przejechane').textContent = pl((j ? z : metry) / 1000, 1) + ' km';
  $('trasaPaliwo').textContent = j ? opisPaliwa(z) && 'Do celu. ' + opisPaliwa(z) : plan.wynik?.metry ? opisPaliwa(plan.wynik.metry) : '';
  $('przejechaneOpis').textContent = j ? 'do celu, ' + godz(j.w.sekundy * z / j.dl) : 'przejechane';
}
// kawałek trasy od m1 do m2 metra
function kawalek(j, m1, m2) {
  const o = [], w = x => { let i = 1; while (i < j.m.length - 1 && j.m[i] < x) i++; const t = Math.max(0, Math.min(1, (x - j.m[i - 1]) / (j.m[i] - j.m[i - 1] || 1))); return [j.p[i - 1][0] + t * (j.p[i][0] - j.p[i - 1][0]), j.p[i - 1][1] + t * (j.p[i][1] - j.p[i - 1][1])]; };
  o.push(w(Math.max(0, m1))); for (let i = 0; i < j.m.length; i++) if (j.m[i] > m1 && j.m[i] < m2) o.push(j.p[i]); o.push(w(Math.min(j.dl, m2))); return o;
}
// co zostało do przejechania (z rodzajem drogi) i co już za mną
let minione = [], dojechane = false;
function doNarysowania() {
  if (dojechane) return {reszta: [], minione};
  const c = plan.wynik?.czesci || [], j = jazdaPo;
  if (!j?.wTrasie || j.w !== plan.wynik) return {reszta: c, minione};
  const reszta = []; j.konce.forEach((k, i) => { const od = i ? j.konce[i - 1] : 0; if (k > j.gdzie) reszta.push(od >= j.gdzie ? c[i] : {r: c[i].r, p: kawalek(j, j.gdzie, k)}); });
  return {reszta, minione: j.gdzie > 1 ? [...minione, kawalek(j, 0, j.gdzie)] : minione};
}
let narysowany = null;
function rysujSkret(s) {
  if (narysowany === s || !mapa || !mapa.getSource?.('trasa')) return;
  narysowany = s;
  if (!mapa.getSource('skret')) {
    const k = document.createElement('canvas'); k.width = k.height = 72; const g = k.getContext('2d');
    g.beginPath(); g.moveTo(36, 6); g.lineTo(64, 60); g.lineTo(36, 46); g.lineTo(8, 60); g.closePath(); g.fillStyle = '#fff'; g.strokeStyle = '#1b1611'; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke(); g.fill();
    mapa.addImage('grot', g.getImageData(0, 0, 72, 72), {pixelRatio: 2});
    mapa.addSource('skret', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    const szer = (a, b) => ['interpolate', ['linear'], ['zoom'], 12, a, 17, b], u = {'line-cap': 'round', 'line-join': 'round'};
    mapa.addLayer({id: 'skret-brzeg', type: 'line', source: 'skret', layout: u, paint: {'line-color': '#1b1611', 'line-width': szer(8, 17)}});
    mapa.addLayer({id: 'skret-linia', type: 'line', source: 'skret', layout: u, paint: {'line-color': '#fff', 'line-width': szer(5, 11)}});
    mapa.addLayer({id: 'skret-grot', type: 'symbol', source: 'skret', filter: ['==', ['geometry-type'], 'Point'], layout: {'icon-image': 'grot', 'icon-rotate': ['get', 'k'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-size': szer(.6, 1.1)}});
  }
  const f = [];
  if (s && jazdaPo && !['meta', 'punkt', 'niepewna'].includes(s.t)) {
    const l = kawalek(jazdaPo, s.m - 40, (s.do || s.m) + 40), a = l[l.length - 2] || l[0], b = l[l.length - 1];
    f.push({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: l}}, {type: 'Feature', properties: {k: Math.atan2((b[0] - a[0]) * JX, (b[1] - a[1]) * JY) * 180 / Math.PI}, geometry: {type: 'Point', coordinates: b}});
  }
  mapa.getSource('skret').setData({type: 'FeatureCollection', features: f});
}

/* ---------- przerwana trasa ---------- */
// co kilka sekund zapisuję, ile zostało i których punktów jeszcze nie minąłem; „Jedź dalej” liczy drogę przez nie z miejsca, w którym stoję
const POSTEP = 'gruntowkiproba-postep';
let postep = null, czekaDalej = 0;
const kluczPlanu = () => JSON.stringify([plan.cele, plan.powrot]);
const trwajacy = () => postep && plan.cele.length && postep.klucz === kluczPlanu() ? postep : null;
function zapiszPostep(j) {
  if (j.odNowa || j.w !== plan.wynik || Date.now() - (j.zapisano || 0) < 5000) return;
  const zostaly = pozostale(j.gdzie); if (!zostaly) return; j.zapisano = Date.now();
  postep = {klucz: kluczPlanu(), kiedy: j.zapisano, zost: Math.round(j.dl - j.gdzie), zostaly, auto: auto().n}; zachowaj(POSTEP, postep);
}
function koniecPostepu() { postep = {klucz: kluczPlanu(), koniec: true}; zachowaj(POSTEP, postep); }
function jedzDalej() {
  const p = trwajacy(), i = p ? garaz.auta.findIndex(a => a.n === p.auto) : -1; if (i >= 0) wybierzAuto(i);
  if (nasluch == null) ruszGps(); sledz = true; ustawTryb('jazda'); $('wroc').onclick();
  if (p?.zostaly?.length) { czekaDalej = 1; podpisz('Szukam Cię na mapie…', 4000); if (ostatni) dalejStad(ostatni.coords); }
}
// pierwszy odczyt GPS bywa z innej ulicy, więc chwilę czekam na dokładniejszy
function dalejStad(c) {
  if (c.accuracy > 60 && czekaDalej++ < 8) return; czekaDalej = 0;
  const p = trwajacy(); if (!p?.zostaly?.length || plan.otwarty) return;
  jazdaPo = null; plan.dalej = true; liczStad([c.longitude, c.latitude], p.zostaly.map(q => [...q])); podpisz('Liczę drogę stąd…', 4000);
}
