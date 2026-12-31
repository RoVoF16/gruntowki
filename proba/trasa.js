'use strict';
// Liczy trasy w osobnym wątku, żeby mapa się nie zacinała. Działa bez zasięgu, na plikach d3/województwo/siec.bin.
// Wczytuje tylko województwa, przez które może iść trasa, i skleja je w węzłach z granica.json (ta sama kolejność po obu stronach granicy).
// siec.bin: liczby zmiennej długości; węzły i odcinki, współrzędne jako przyrosty ×100000.
// Bajt odcinka: 0-2 rodzaj (0 ulica lokalna, 1 powiatowa i wojewódzka, 2 krajowa, 3 krajowa główna, 4 gruntowa wolno, 5 gruntowa niepewna,
// 6 autostrada i ekspresowa), 3 żwir, 4 jeden kierunek, 5 dostępny bez dróg niepewnych, 6 rondo, 7 łącznica (zjazd i wjazd).
let KX = 0; const KY = 1.1132;      // metry na jednostkę współrzędnych; KX zależy od szerokości geograficznej trasy
const PREDKOSC = [35, 55, 75, 85, 20, 18, 118];            // km/h do szacowania czasu
const WAGA = [1.2, 1, 1.05, 3, 1, 1.5, 3];                 // w trasie z gruntówkami asfaltem raczej głównymi, żeby nie kluczyć po osiedlach
// sam asfalt: mnożniki długości z czasu przejazdu; gruntem tylko wtedy, gdy inaczej nie da się dojechać
const CZAS = PREDKOSC.map((v, i) => PREDKOSC[6] / v * (i === 4 || i === 5 ? 3 : 1));
const bezA = l => l.map((w, i) => i === 6 ? Infinity : w);
// w mieście główne ulice przez światła nie są dużo szybsze od średnich; to szacunek, korków apka nie zna
const PREDKOSC_M = [27, 35, 35, 40, 20, 18, 118];
// gdy różnica jest mała, wygrywa ulica średnia (powiatowa albo wojewódzka), a nie najgłówniejsza
const CZAS_M = PREDKOSC_M.map((v, i) => PREDKOSC_M[6] / v * [1, 1, 1.08, 1.2, 3, 3, 1][i]);
const ASFALT = {szybka: CZAS, bezA: bezA(CZAS), male: [1.25, 1, 1.7, 3, 8, 12, Infinity]}, TYLKO_ASFALT = 5;
const ASFALT_M = {szybka: CZAS_M, bezA: bezA(CZAS_M), male: [1, 1.05, 1.7, 3, 8, 12, Infinity]};
const MIASTO_OD = 60;                                      // skrzyżowań asfaltów w kwadracie ok. 1,5 × 1,5 km; tyle mają miasta i duże miejscowości
// kary w metrach objazdu; zawracać w miejscu wolę na drodze bocznej niż na głównej, a najchętniej na końcu bocznej ulicy
const ZAWROT = 2500, ZAWROT_GL = 6000, ZAWROT_BOK = 1000, ZAWROT_SKRZ = 3000;
const ZAWROT_PAS = 1500;                                   // przejazd na drugą jezdnię: wolno tylko tam, gdzie nie ma zakazu, a nie każdy znak jest w danych
const SKRET = {prawo: 35, lewo: 70, ostro: 120};           // tylko w mieście, żeby nie kluczyć dla kilku sekund
const asf = c => c < 4 || c === 6;
const DALEKO = 1500;                                       // metry od najbliższej drogi, przy których punkt jest poza mapą
let S = null, WYMIARY = [], BLOK = new Map(), TRUDNE = new Map(), DOBRE = null, STARE = null, MNIEJSZE = false, SIEC = 0;                              // odcinek → metry, w których drogi nie da się przejechać

// czesci: [{kod, buf, granica: {inne województwo: [węzły]}, wymiary}]
function wczytaj(czesci) {
  const nx = [], ny = [], ea = [], eb = [], ef = [], eo = [], gx = [], gy = [], nry = {}, gran = {}; WYMIARY = [];
  for (const {kod, buf, granica = {}, wymiary = []} of czesci) {
    const b = new Uint8Array(buf); let i = 0;
    const v = () => { let r = 0, m = 1, x; do { x = b[i++]; r += (x & 127) * m; m *= 128; } while (x > 127); return r; };
    const z = () => { const x = v(); return x % 2 ? -(x + 1) / 2 : x / 2; };
    const n = v(), e = v(), nr = new Int32Array(n).fill(-1), od = ea.length;
    // województwo dołożone albo przebudowane później ma u siebie numery obu stron ({tu, tam}), bo plików sąsiada nie zmieniałem: te numery mają pierwszeństwo
    for (const [inny, l] of Object.entries(granica)) if (nry[inny] && !gran[inny][kod]?.tam) (l.tu || l).forEach((w, k) => { nr[w] = nry[inny][l.tam ? l.tam[k] : gran[inny][kod][k]]; });
    for (const inny in nry) { const l = gran[inny][kod]; if (l?.tam) l.tam.forEach((w, k) => { nr[w] = nry[inny][l.tu[k]]; }); }
    for (let k = 0, x = 0, y = 0; k < n; k++) { x += z(); y += z(); if (nr[k] < 0) { nr[k] = nx.length; nx.push(x); ny.push(y); } }
    for (let k = 0, a = 0; k < e; k++) {
      a += v(); const A = nr[a], B = nr[a + z()]; ea.push(A); eb.push(B); ef.push(b[i++]); eo.push(gx.length);
      let x = nx[A], y = ny[A]; gx.push(x); gy.push(y);
      for (let p = v(); p > 0; p--) { gx.push(x += z()); gy.push(y += z()); }
      gx.push(nx[B]); gy.push(ny[B]);
    }
    for (const [k, ...reszta] of wymiary) WYMIARY.push([k + od, ...reszta]);
    nry[kod] = nr; gran[kod] = granica;
  }
  const n = nx.length, e = ea.length; eo.push(gx.length); zapamietane.clear(); for (const k in spojne) delete spojne[k];
  const od = new Int32Array(n + 1);
  for (let k = 0; k < e; k++) { od[ea[k] + 1]++; if (!(ef[k] & 16)) od[eb[k] + 1]++; }
  for (let k = 0; k < n; k++) od[k + 1] += od[k];
  const w = od.slice(), as = new Int32Array(od[n]);
  for (let k = 0; k < e; k++) { as[w[ea[k]]++] = k; if (!(ef[k] & 16)) as[w[eb[k]]++] = k; }
  const wo = new Int32Array(n + 1); for (let k = 0; k < e; k++) { wo[ea[k] + 1]++; wo[eb[k] + 1]++; }
  for (let k = 0; k < n; k++) wo[k + 1] += wo[k];
  const wp = wo.slice(), ws = new Int32Array(2 * e); for (let k = 0; k < e; k++) { ws[wp[ea[k]]++] = k; ws[wp[eb[k]]++] = k; }
  const I = l => Int32Array.from(l), miasto = gdzieMiasto(nx, ny, ea, eb, ef); SIEC++;
  S = {n, e, wo, ws, miasto, nx: I(nx), ny: I(ny), ea: I(ea), eb: I(eb), ef: Uint8Array.from(ef), eo: I(eo), el: new Float64Array(e), gx: I(gx), gy: I(gy), od, as,
    koszt: new Float64Array(2 * e), znak: new Int32Array(2 * e), zE: new Int32Array(2 * e), zam: new Int32Array(n), pier: new Int32Array(n), poZaw: new Uint8Array(2 * e), kPier: new Float64Array(n), znN: new Int32Array(n), runda: 0};
  KX = 0; przypnij();
}

/* ---------- zakazy skrętu i zawracania ---------- */
// Przejazd odcinkiem to liczba 2 × odcinek + strona (0 zgodnie z rysowaniem, 1 przeciwnie). Kierunki są w 1/256 obrotu, od północy w prawo.
let ZAKAZY = null;
// zakazy.json: przyrosty współrzędnych, więc najpierw je rozpakowuję
function ustawZakazy(j) {
  const roz = (l, ile) => { const o = []; for (let i = 0, x = 0, y = 0; i < l.length; i += ile) o.push([x += l[i], y += l[i + 1], ...l.slice(i + 2, i + ile)]); return o; };
  ZAKAZY = {z: roz(j.z, 5), d: roz(j.d, 7), m: roz(j.m, 4)}; if (S) przypnij();
}
const roznica = (a, b) => ((b - a + 384) & 255) - 128;
function przypnij() {
  const {n, e, ea, eb, ef, eo, gx, gy, nx, ny, wo, ws, miasto} = S, kat = S.kat = new Uint8Array(2 * e), zak = S.zak = new Map(), zakD = S.zakD = new Map(), prosty = S.prosty = new Uint8Array(n).fill(1), maZak = S.maZak = new Uint8Array(2 * e);
  // prosty: 1 skręt nic nie kosztuje, 2 kosztuje (miasto, dwie jezdnie), 0 jest jakiś zakaz
  // kierunek, w którym odcinek odchodzi od swojego końca, mierzony 15 m dalej
  const kier = (od, do_, k) => { let s = 0, p = od; while (p !== do_) { p += k; const d = Math.hypot((gx[p] - gx[p - k]) * .693, (gy[p] - gy[p - k]) * KY); if (s + d >= 15) { const t = (15 - s) / d; return [gx[p - k] + t * (gx[p] - gx[p - k]) - gx[od], gy[p - k] + t * (gy[p] - gy[p - k]) - gy[od]]; } s += d; } return [gx[p] - gx[od], gy[p] - gy[od]]; };
  for (let k = 0; k < e; k++) for (const s of [0, 1]) { const [x, y] = s ? kier(eo[k + 1] - 1, eo[k], -1) : kier(eo[k], eo[k + 1] - 1, 1); kat[2 * k + s] = Math.round(Math.atan2(x * .693, y * KY) * 128 / Math.PI) & 255; }
  for (let k = 0; k < e; k++) if (miasto[k] || ef[k] & 16 && asf(ef[k] & 7)) prosty[ea[k]] = prosty[eb[k]] = 2;
  if (!ZAKAZY) return;
  const kl = (x, y) => x * 1e7 + y, gdzie = new Map(); for (const [x, y] of ZAKAZY.z) gdzie.set(kl(x, y), []); for (const [x, y] of ZAKAZY.d) gdzie.set(kl(x, y), []);
  for (let k = 0; k < n; k++) gdzie.get(kl(nx[k], ny[k]))?.push(k);
  // przejazdy odchodzące od węzła; „tam” te, którymi wolno wyjechać, bez niego te, którymi wolno przyjechać (oddaję je odwrócone)
  const naj = (v, a, tam) => { let o = -1, ile = 23; for (let i = wo[v]; i < wo[v + 1]; i++) { const k = ws[i], q = ea[k] === v ? 2 * k : 2 * k + 1; if (ef[k] & 16 && !!(q & 1) === tam) continue; const d = Math.abs(roznica(kat[q], a)); if (d < ile) { ile = d; o = q; } } return o; };
  const dodaj = (a, b) => { maZak[a] = 1; const l = zak.get(a); if (l) l.push(b); else zak.set(a, [b]); };
  for (const [x, y, a, b, nakaz] of ZAKAZY.z) for (const v of gdzie.get(kl(x, y))) {
    const z = naj(v, a, false), w = naj(v, b, true); if (z < 0 || w < 0) continue; prosty[v] = 0;
    if (!nakaz) dodaj(z ^ 1, w);
    else for (let i = wo[v]; i < wo[v + 1]; i++) { const q = ea[ws[i]] === v ? 2 * ws[i] : 2 * ws[i] + 1; if (q !== w) dodaj(z ^ 1, q); }
  }
  // zakaz przez łącznik, np. zawracania na drugą jezdnię: z tej drogi, tym łącznikiem, w tamtą
  for (const [x, y, a, dx, dy, b, nakaz] of ZAKAZY.d) if (!nakaz) for (const v of gdzie.get(kl(x, y))) for (let i = wo[v]; i < wo[v + 1]; i++) {
    const k = ws[i], l = ea[k] === v ? 2 * k : 2 * k + 1, u = l & 1 ? ea[k] : eb[k]; if (nx[u] !== x + dx || ny[u] !== y + dy) continue;
    const z = naj(v, a, false), w = naj(u, b, true); if (z < 0 || w < 0) continue; prosty[v] = prosty[u] = 0; maZak[l] = 1; if (!zakD.has(l)) zakD.set(l, []); zakD.get(l).push(z ^ 1, w);
  }
}
// czy to miejsce leży na moście albo w tunelu: tam zawracać nie wolno
function naMoscie(x, y) {
  return !!ZAKAZY?.m.some(([a, b, dx, dy]) => { if (Math.abs(a - x) > 1500 || Math.abs(b - y) > 1500) return false; const px = (x - a) * .693, py = (y - b) * KY, vx = dx * .693, vy = dy * KY, l = vx * vx + vy * vy, t = l ? Math.max(0, Math.min(1, (px * vx + py * vy) / l)) : 0; return Math.hypot(px - t * vx, py - t * vy) < 12; });
}
// odcinek → 1, gdy leży w mieście: poznaję je po gęstości skrzyżowań
function gdzieMiasto(nx, ny, ea, eb, ef) {
  const st = new Uint8Array(nx.length), g = new Map(), kl = n => Math.floor(nx[n] / 700) * 1e5 + Math.floor(ny[n] / 450), wyn = new Map();
  for (let k = 0; k < ea.length; k++) if ((ef[k] & 7) < 4) { if (st[ea[k]] < 3) st[ea[k]]++; if (st[eb[k]] < 3) st[eb[k]]++; }
  for (let n = 0; n < st.length; n++) if (st[n] > 2) g.set(kl(n), (g.get(kl(n)) || 0) + 1);
  const w = n => { const c = kl(n); let r = wyn.get(c); if (r == null) { let s = 0; for (const i of [-1e5, 0, 1e5]) for (const j of [-1, 0, 1]) s += g.get(c + i + j) || 0; wyn.set(c, r = s >= MIASTO_OD ? 1 : 0); } return r; };
  return Uint8Array.from(ea, (a, k) => w(a) && w(eb[k]));
}
// długości odcinków liczę dla szerokości geograficznej trasy, z dokładnością do pół stopnia
function ustawSzerokosc(szer) {
  szer = Math.round(szer * 2) / 2; const k = 111320 * Math.cos(szer * Math.PI / 180) / 1e5; if (k === KX) return szer; KX = k; zapamietane.clear();
  const {eo, el, gx, gy, e} = S;
  for (let i = 0; i < e; i++) { let m = 0; for (let p = eo[i] + 1; p < eo[i + 1]; p++) m += Math.hypot((gx[p] - gx[p - 1]) * KX, (gy[p] - gy[p - 1]) * KY); el[i] = m; }
  return szer;
}

// najbliższe miejsce na drodze, którą wolno wziąć do trasy
// kurs podaję tylko w trakcie jazdy: liczy się, w którą stronę jedzie auto (kier: 1 zgodnie z rysowaniem odcinka, -1 przeciwnie, 0 nie wiadomo); szybko: może być na autostradzie
function przyklej([lon, lat], niepewne, kurs = null, szybko = kurs != null) {
  const px = lon * 1e5, py = lat * 1e5, jx = Math.sin(kurs * Math.PI / 180), jy = Math.cos(kurs * Math.PI / 180); let naj = null, ile = Infinity;
  for (let k = 0; k < S.e; k++) {
    const f = S.ef[k];
    if (!szybko && ((f & 7) === 6 || f & 128) || (!niepewne && !(f & 32)) || (DOBRE && !DOBRE[k])) continue;
    let m = 0;
    for (let p = S.eo[k] + 1; p < S.eo[k + 1]; p++) {
      const ax = (S.gx[p - 1] - px) * KX, ay = (S.gy[p - 1] - py) * KY, dx = (S.gx[p] - S.gx[p - 1]) * KX, dy = (S.gy[p] - S.gy[p - 1]) * KY, d2 = dx * dx + dy * dy, dl = Math.sqrt(d2);
      const t = d2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / d2)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy);
      let kara = 0, zg = 0; if (kurs != null && dl) { zg = (dx * jx + dy * jy) / dl; kara = f & 16 ? zg < 0 ? 80 : zg < .7 ? 15 : 0 : Math.abs(zg) < .7 ? 15 : 0; }
      if (d + kara < ile) { ile = d + kara; naj = {e: k, m: m + t * dl, d, kier: Math.abs(zg) < .5 ? 0 : Math.sign(zg), x: S.gx[p - 1] + t * dx / KX, y: S.gy[p - 1] + t * dy / KY}; }
      m += dl;
    }
  }
  return naj;
}

// kopiec: węzły o najmniejszym oszacowanym koszcie na wierzchu
let hk = [], hv = [];
function wloz(k, v) { let i = hk.length; hk.push(k); hv.push(v); while (i) { const r = (i - 1) >> 1; if (hk[r] <= k) break; hk[i] = hk[r]; hv[i] = hv[r]; i = r; } hk[i] = k; hv[i] = v; }
function wyjmij() {
  const v = hv[0], k = hk.pop(), w = hv.pop(), n = hk.length;
  if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; }
  return v;
}

// najtańsza droga między dwoma miejscami; mn = mnożniki długości dla rodzajów dróg (wszystkie >= 1), mnM = to samo w mieście
// szukam po przejazdach, a nie po skrzyżowaniach, bo tylko wtedy wiem, z której drogi na którą skręcam
// gdy s.kier mówi, w którą stronę jedzie auto, zawracanie kosztuje tyle, co długi objazd: zostaje na ślepe ulice i blokady
// luzno: legalnej drogi nie ma (np. zakaz w danych jest nieaktualny), więc zakazy tylko bardzo dużo kosztują
function odcinek(s, t, mn, uzyte, unikaj, mnM = mn, luzno = false) {
  // przejazd przez miasto: obwodnica nie może być dwa razy dłuższa dla jednej minuty
  const konce = S.miasto[s.e] + S.miasto[t.e]; if (konce && !luzno && Math.hypot((s.x - t.x) * KX, (s.y - t.y) * KY) < 25000) [mn, mnM] = [mn, mnM].map(l => l.map((w, i) => i === 6 ? w * (konce > 1 ? 1.7 : 1.3) : w));
  const {ea, eb, ef, el, nx, ny, od, as, wo, koszt, znak, zE, zam, pier, poZaw, kPier, znN, miasto, kat, zak, zakD, maZak, prosty} = S, r = ++S.runda, ile = e => (miasto[e] ? mnM : mn)[ef[e] & 7];
  const cena = (e, m) => m * ile(e) * (uzyte.has(e) ? 3 : 1) * (unikaj?.has(e) || STARE?.has(e) ? 1.7 : 1) + (TRUDNE.has(e) && TRUDNE.get(e).some(x => m > S.el[e] - .5 || x < m) ? 2500 : 0), jedno = e => ef[e] & 16;
  const zost = n => Math.hypot((nx[n] - t.x) * KX, (ny[n] - t.y) * KY) * .999, dokad = q => q & 1 ? ea[q >> 1] : eb[q >> 1];
  hk = []; hv = []; let naj = Infinity, koniec = -1, kDo = 0;
  const stoi = (e, a, b) => BLOK.get(e)?.some(m => m > Math.min(a, b) && m < Math.max(a, b));
  const ruch = (q, k, z, po = 0) => { if (znak[q] === r && koszt[q] <= k) return; const n = dokad(q); if (!po && prosty[n]) { if (znN[n] !== r) { znN[n] = r; kPier[n] = k; } else if (prosty[n] === 1 ? k >= kPier[n] : k > kPier[n] + zapas) return; else if (k < kPier[n]) kPier[n] = k; } znak[q] = r; koszt[q] = k; zE[q] = z; poZaw[q] = po; wloz(k + zost(n), q); };
  const boczna = e => { const c = ef[e] & 7; return c === 0 || c === 4 || c === 5; };
  const zaw = k => s.kier && s.kier !== k ? (boczna(s.e) ? ZAWROT : ZAWROT_GL) * ile(s.e) + (naMoscie(s.x, s.y) ? 1e6 : 0) : 0;
  // ile kosztuje skręt z przejazdu q w przejazd w (z: skąd wjechałem w q); Infinity: nie wolno
  const zapas = (SKRET.ostro + ZAWROT_PAS) * Math.max(mn[1], mnM[1]);      // przyjazd droższy o więcej niż najgorszy skręt nic już nie da
  // zawracanie dalej na trasie ma sens tylko niedługo po ruszeniu w złą stronę albo tuż za skrzyżowaniem z zakazem, a szukanie go wszędzie trwałoby dwa razy dłużej
  const poZakazie = q => { for (let i = 0, d = 0; i < 5 && q >= 0 && d < 800; i++) { if (!prosty[q & 1 ? eb[q >> 1] : ea[q >> 1]]) return true; d += el[q >> 1]; q = zE[q]; } return false; };
  const nie = luzno ? 1e6 : Infinity, bliskoStartu = 8000 * ile(s.e), skret = (q, w, z, n) => {
    const e = q >> 1, f = w >> 1;
    if (prosty[n] === 1 && e !== f) return 0;
    if (maZak[q] && zak.get(q)?.includes(w)) return nie;
    if (e === f && !luzno && !(s.kier && koszt[q] < bliskoStartu) && !poZakazie(q)) return Infinity;
    if (e === f) return ef[e] & 80 ? nie : boczna(e) || wo[n + 1] - wo[n] === 1 ? ZAWROT_BOK * ile(e) : (ef[e] & 7) < 3 && wo[n + 1] - wo[n] > 2 ? ZAWROT_SKRZ * ile(e) : nie;
    const l = z >= 0 && maZak[q] && zakD.get(q); if (l) for (let i = 0; i < l.length; i += 2) if (l[i] === z && l[i + 1] === w) return nie;
    if ((ef[e] | ef[f]) & 64 || !asf(ef[e] & 7) || !asf(ef[f] & 7)) return 0;
    const m = miasto[e] || miasto[f], d = roznica(kat[q ^ 1] + 128, kat[w]), a = Math.abs(d); let c = 0;
    if (ef[f] & 16 && (ef[e] & 16 && a > 117 || z >= 0 && el[e] < 45 && ef[z >> 1] & 16 && !(ef[z >> 1] & 64) && Math.abs(roznica(kat[z ^ 1] + 128, kat[w])) > 107)) c = ZAWROT_PAS;
    if (m && a > 25) c += a > 92 ? SKRET.ostro : d > 0 ? SKRET.prawo : SKRET.lewo;
    return c * (m ? mnM : mn)[1];
  };
  if (s.e === t.e && (t.m >= s.m || !jedno(s.e)) && !stoi(s.e, s.m, t.m)) { naj = cena(s.e, Math.abs(t.m - s.m)) + (Math.abs(t.m - s.m) > 5 ? zaw(Math.sign(t.m - s.m)) : 0); koniec = -2; }
  if (!stoi(s.e, s.m, el[s.e])) ruch(2 * s.e, cena(s.e, el[s.e] - s.m) + zaw(1), -1); if (!jedno(s.e) && !stoi(s.e, 0, s.m)) ruch(2 * s.e + 1, cena(s.e, s.m) + zaw(-1), -1);
  while (hk.length) {
    const g = hk[0]; if (g >= naj) break;
    const q = wyjmij(), k = koszt[q], n = dokad(q); if (g > k + zost(n) + 1e-6) continue;
    // na zwykłym skrzyżowaniu poza miastem, bez zakazów, wystarczy pierwszy przyjazd; drugi, po zawróceniu, otwiera już tylko drogę, którą przyjechał pierwszy
    let tylko = -1; if (prosty[n] === 2) { if (!poZaw[q] && k > kPier[n] + zapas) continue; }
    else if (prosty[n]) { if (zam[n] !== r) { zam[n] = r; pier[n] = q; } else { if (!poZaw[q] || pier[n] < 0 || pier[n] >> 1 === q >> 1) continue; tylko = pier[n] >> 1; pier[n] = -1; } }
    for (let i = od[n]; i < od[n + 1]; i++) {
      const f = as[i]; if (tylko >= 0 && f !== tylko) continue; const w = ea[f] === n ? 2 * f : 2 * f + 1, cel = f === t.e; if (ile(f) === Infinity && !cel || DOBRE && !DOBRE[f]) continue;
      const c = skret(q, w, zE[q], n); if (c === Infinity && !cel) continue;
      if (cel && !(w & 1 ? stoi(f, t.m, el[f]) : stoi(f, 0, t.m))) { const d = w & 1 ? el[f] - t.m : t.m, x = k + (d < 8 ? 0 : c) + cena(f, d); if (x < naj) { naj = x; koniec = q; kDo = w & 1 ? -1 : 1; } }
      if (!BLOK.has(f) && ile(f) !== Infinity && c !== Infinity) ruch(w, k + c + cena(f, el[f]), q, poZaw[q] || f === q >> 1 ? 1 : 0);
    }
  }
  if (naj === Infinity) return luzno ? null : odcinek(s, t, mn, uzyte, unikaj, mnM, true);
  if (koniec === -2) return [{e: s.e, a: s.m, b: t.m}];
  const o = [{e: t.e, a: kDo > 0 ? 0 : el[t.e], b: t.m}];
  let q = koniec;
  for (; zE[q] >= 0; q = zE[q]) { const e = q >> 1; o.push(q & 1 ? {e, a: el[e], b: 0} : {e, a: 0, b: el[e]}); }
  o.push({e: s.e, a: s.m, b: q & 1 ? 0 : el[s.e]});
  return o.reverse();
}

// kawałek odcinka e od metra a do metra b (b < a oznacza jazdę pod prąd rysowania)
function wytnij({e, a, b}) {
  const lo = Math.min(a, b), hi = Math.max(a, b), o = []; let m = 0;
  const pkt = (p, t) => [(S.gx[p - 1] + t * (S.gx[p] - S.gx[p - 1])) / 1e5, (S.gy[p - 1] + t * (S.gy[p] - S.gy[p - 1])) / 1e5];
  for (let p = S.eo[e] + 1; p < S.eo[e + 1]; p++) {
    const dl = Math.hypot((S.gx[p] - S.gx[p - 1]) * KX, (S.gy[p] - S.gy[p - 1]) * KY), k = m + dl;
    if (k >= lo && m <= hi && dl) { if (!o.length) o.push(pkt(p, Math.max(0, (lo - m) / dl))); o.push(pkt(p, Math.min(1, (hi - m) / dl))); }
    m = k;
  }
  return b < a ? o.reverse() : o;
}

// powrot: '' w jedną stronę, 'petla' wraca na start tak samo jak jedzie (inną drogą, jeśli się da), 'asfalt' wraca asfaltem
const wagi = x => WAGA.map((w, i) => w * Math.max(1, 2 ** (asf(i) ? x : -x)));
// mn: mnożniki długości dla rodzajów dróg, unikaj: odcinki innego wariantu, od których ten ma się różnić
function przejazd(miejsca, mn, niepewne, powrot, koniec, unikaj = null, mnM = mn) {
  const bez5 = m => niepewne ? m : m.map((w, i) => i === 5 ? Infinity : w), mnNazad = bez5(CZAS), mnNazadM = bez5(CZAS_M); mn = bez5(mn); mnM = bez5(mnM); if (MNIEJSZE) mnM = mnM.map((w, i) => i === 2 || i === 3 ? w * 1.5 : w); if (powrot) miejsca = [...miejsca, koniec];
  const uzyte = new Set(), kroki = [], nogi = []; let tam = 0;
  for (let i = 1; i < miejsca.length; i++) {
    const nazad = powrot === 'asfalt' && i === miejsca.length - 1; if (nazad) tam = kroki.length;
    const o = odcinek(miejsca[i - 1], miejsca[i], nazad ? mnNazad : mn, nazad ? new Set() : uzyte, nazad ? null : unikaj, nazad ? mnNazadM : mnM); if (!o) return {brak: i};
    for (const k of o) if (Math.abs(k.a - k.b) > .5) { kroki.push(k); uzyte.add(k.e); }
    nogi.push(kroki.length);
  }
  const m = [0, 0, 0], t = [0, 0]; let czas = 0, szybkie = 0; tam ||= kroki.length;
  // proporcję liczę bez powrotu asfaltem
  for (const [i, k] of kroki.entries()) { const c = S.ef[k.e] & 7, d = Math.abs(k.a - k.b); m[asf(c) ? 0 : c - 3] += d; if (c === 6) szybkie += d; if (i < tam) t[+!asf(c)] += d; czas += d / ((S.ef[k.e] & 128 ? 55 : (S.miasto[k.e] ? PREDKOSC_M : PREDKOSC)[c]) + (S.ef[k.e] & 8 ? 8 : 0)) * 3.6; }
  const razem = m[0] + m[1] + m[2];
  return {kroki, nogi, m, razem, czas, szybkie, nazad: razem - t[0] - t[1], udzial: razem ? t[1] / (t[0] + t[1]) * 100 : 0};
}

// cel = ile procent trasy ma iść gruntówkami; szukam trasy, która jest najbliżej tej proporcji
// skręty: tylko tam, gdzie naprawdę jest wybór drogi; metry liczone od startu trasy
function zakrety(kroki, nogi) {
  const p = [], m = [0], konce = []; let suma = 0;
  for (const k of kroki) {
    for (const q of wytnij(k)) { const o = p[p.length - 1]; if (o) { const d = Math.hypot((q[0] - o[0]) * KX, (q[1] - o[1]) * KY) * 1e5; if (d < .05) continue; suma += d; m.push(suma); } p.push(q); }
    konce.push(suma);
  }
  const w = x => { x = Math.max(0, Math.min(suma, x)); let a = 1, b = m.length - 1; while (a < b) { const c = (a + b) >> 1; if (m[c] < x) a = c + 1; else b = c; } const t = (x - m[a - 1]) / (m[a] - m[a - 1] || 1); return [p[a - 1][0] + t * (p[a][0] - p[a - 1][0]), p[a - 1][1] + t * (p[a][1] - p[a - 1][1])]; };
  const az = (a, b) => Math.atan2((b[0] - a[0]) * KX, (b[1] - a[1]) * KY) * 180 / Math.PI, roz = (a, b) => ((b - a + 540) % 360 + 360) % 360 - 180;
  const rodz = k => { const c = S.ef[k.e] & 7; return asf(c) ? 'asfalt' : c === 4 ? 'wolno' : 'niepewna'; };
  // kierunek, w którym odchodzi z węzła inna droga
  const odchodzi = (e, n) => { const zp = S.ea[e] === n, q = wytnij(zp ? {e, a: 0, b: Math.min(18, S.el[e])} : {e, a: S.el[e], b: Math.max(0, S.el[e] - 18)}); return az(q[0], q[q.length - 1]); };
  const o = [];
  for (let i = 0; i < kroki.length - 1; i++) {
    const a = kroki[i], b = kroki[i + 1], x = konce[i], n = rodz(b), kier = roz(az(w(x - 18), w(x)), az(w(x), w(x + 18)));
    if (a.e === b.e) { if (Math.sign(a.b - a.a) !== Math.sign(b.b - b.a)) o.push({m: x, t: 'zawroc', n}); continue; }
    if (S.ef[b.e] & 64) {
      if (S.ef[a.e] & 64) continue;
      // rondo: liczę zjazdy aż do tego, którym zjeżdżam
      let z = 0, j = i + 1;
      for (; j < kroki.length && S.ef[kroki[j].e] & 64; j++) { const q = kroki[j], v = q.b > q.a ? S.eb[q.e] : S.ea[q.e]; for (let r = S.od[v]; r < S.od[v + 1]; r++) if (!(S.ef[S.as[r]] & 64)) { z++; break; } }
      // kat: w którą stronę zjazd odchodzi od kierunku wjazdu (0 prosto, 90 w prawo); liczę z dalszych kawałków, bo tuż przy rondzie drogi się odginają
      const y = konce[j - 1]; let kat = roz(az(w(x - 45), w(x - 8)), az(w(y + 8), w(y + 45)));
      // ostro w prawo czy zawracanie: rozstrzyga, ile ronda naprawdę objeżdżam
      if (Math.abs(kat) > 125) { let ob = 0; for (let q = x + 4; q < y - 4; q += 4) ob -= roz(az(w(q - 4), w(q)), az(w(q), w(q + 4))); kat = ob > 180 ? -140 : 140; }
      o.push({m: x, do: y, t: 'rondo', zjazd: Math.max(1, z), kat: Math.round(kat), n: j < kroki.length ? rodz(kroki[j]) : n}); continue;
    }
    if (S.ef[a.e] & 64) continue;
    // zjazd z autostrady ma swój komunikat, a mijanie zjazdów żadnego
    if ((S.ef[a.e] & 7) === 6) { if (S.ef[b.e] & 128) { o.push({m: x, t: 'zjazd', n}); continue; } if ((S.ef[b.e] & 7) === 6 && Math.abs(kier) < 28) continue; }
    const v = a.b > a.a ? S.eb[a.e] : S.ea[a.e], wej = az(w(x - 18), w(x)), obaA = n === 'asfalt' && rodz(a) === 'asfalt'; let rozw = false, prosciej = null;
    for (let r = S.wo[v]; r < S.wo[v + 1]; r++) {
      const e = S.ws[r]; if (e === a.e || e === b.e) continue;
      if (S.ef[e] & 16 && S.ea[e] !== v) continue;                  // tam i tak nie wolno wjechać
      if (obaA && !asf(S.ef[e] & 7) && Math.abs(kier) < 55) continue;   // polna droga przy zakręcie asfaltu to nie skrzyżowanie
      rozw = true; const g = roz(wej, odchodzi(e, v)); if (Math.abs(g) < 28 && (prosciej == null || Math.abs(g) < Math.abs(prosciej))) prosciej = g;
    }
    const typ = z => { const s = z > 0 ? 'P' : 'L', k = Math.abs(z); return k > 165 ? 'zawroc' : k < 52 ? 'lekko' + s : k < 125 ? (s === 'P' ? 'prawo' : 'lewo') : 'ostro' + s; };
    if (Math.abs(kier) <= 165 && !rozw) continue;
    if (Math.abs(kier) >= 28) {
      // dwa skręty w tę samą stronę tuż po sobie (np. przez pas zieleni) to dla kierowcy jeden
      const q = o[o.length - 1];
      if (q?.kier && x - (q.do || q.m) < 30 && Math.sign(q.kier) === Math.sign(kier)) { q.kier += kier; q.do = x; q.t = typ(q.kier); q.n = n; }
      else o.push({m: x, t: typ(kier), n, kier});
    }
    else if (prosciej != null) o.push({m: x, t: kier > prosciej ? 'trzymajP' : 'trzymajL', n});
  }
  // początek niepewnej drogi, jeśli nie zapowiada go skręt w tym samym miejscu
  for (let i = 0; i < kroki.length; i++) if (rodz(kroki[i]) === 'niepewna' && (!i || rodz(kroki[i - 1]) !== 'niepewna')) {
    let j = i, d = 0; while (j < kroki.length && rodz(kroki[j]) === 'niepewna') { d += Math.abs(kroki[j].a - kroki[j].b); j++; }
    const x = i ? konce[i - 1] : 0; if (d > 50 && !o.some(z => Math.abs(z.m - x) < 40)) o.push({m: x, t: 'niepewna', n: 'niepewna'});
  }
  nogi.slice(0, -1).forEach(k => { if (k) o.push({m: konce[k - 1], t: 'punkt', n: 'punkt'}); });
  o.sort((a, b) => a.m - b.m); o.push({m: suma, t: 'meta', n: 'meta'});
  // odc: asfalty trasy (numer, metr końca), miasto: od którego do którego metra; potrzebne, gdy kierowca zjedzie z trasy
  const odc = [], miasto = []; kroki.forEach((k, i) => { const od = i ? konce[i - 1] : 0, u = miasto[miasto.length - 1]; if (asf(S.ef[k.e] & 7)) odc.push([k.e, Math.round(konce[i])]); if (S.miasto[k.e]) { if (u && u[1] === od) u[1] = konce[i]; else miasto.push([od, konce[i]]); } });
  return {odc, siec: SIEC, miasto, zakrety: o, punktyM: nogi.map(k => k ? konce[k - 1] : 0)};
}

// odcinki, na których leży zgłoszony punkt; ta sama droga bywa w danych narysowana dwa razy, więc biorę też równoległe tuż obok
const zapamietane = new Map();
function trafione([lon, lat]) {
  const kl = lon + ',' + lat; if (zapamietane.has(kl)) return zapamietane.get(kl);
  const px = lon * 1e5, py = lat * 1e5, bl = []; let naj = null;
  for (let k = 0; k < S.e; k++) {
    let m = 0, tu = null;
    for (let p = S.eo[k] + 1; p < S.eo[k + 1]; p++) {
      const ax = (S.gx[p - 1] - px) * KX, ay = (S.gy[p - 1] - py) * KY, dx = (S.gx[p] - S.gx[p - 1]) * KX, dy = (S.gy[p] - S.gy[p - 1]) * KY, d2 = dx * dx + dy * dy, dl = Math.sqrt(d2);
      const t = d2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / d2)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < 50 && (!tu || d < tu.d)) tu = {e: k, m: m + t * dl, d, k: Math.atan2(dy, dx)};
      m += dl;
    }
    if (tu) { bl.push(tu); if (!naj || tu.d < naj.d) naj = tu; }
  }
  const o = naj && naj.d < 40 ? bl.filter(b => b === naj || b.d < naj.d + 8 && Math.abs(Math.sin(b.k - naj.k)) < .35) : [];
  if (zapamietane.size > 500) zapamietane.clear(); zapamietane.set(kl, o); return o;
}
// opony szosowe: tylko asfalt i żwir, i to taki, do którego da się nimi dojechać
const spojne = {};
function dlaSzosy(niepewne) {
  if (spojne[niepewne]) return spojne[niepewne];
  const wolno = k => { const c = S.ef[k] & 7; return asf(c) || (S.ef[k] & 8) && (niepewne || c === 4); }, o = new Int32Array(S.n).map((_, i) => i), ile = new Map();
  const kto = x => { while (o[x] !== x) x = o[x] = o[o[x]]; return x; };
  for (let k = 0; k < S.e; k++) if (wolno(k)) o[kto(S.ea[k])] = kto(S.eb[k]);
  for (let k = 0; k < S.e; k++) if (wolno(k)) { const x = kto(S.ea[k]); ile.set(x, (ile.get(x) || 0) + 1); }
  const g = [...ile].sort((a, b) => b[1] - a[1])[0]?.[0];
  return spojne[niepewne] = new Uint8Array(S.e).map((_, k) => wolno(k) && kto(S.ea[k]) === g ? 1 : 0);
}
// blokady: miejsca nie do przejechania, trudne: takie, które lepiej ominąć, auto: {szer, wys w cm, szosa}
function policz(q) {
  const wsz = q.koniec ? [...q.punkty, q.koniec] : q.punkty, szer = ustawSzerokosc(wsz.reduce((s, p) => s + p[1], 0) / wsz.length), w = policzZBlokadami(q); return w.blad ? w : {...w, szer, ...(MNIEJSZE ? {mniejsze: true} : {})};
}
function policzZBlokadami(q) {
  const {szer = 0, wys = 0, szosa = false} = q.auto || {}, dodaj = (m, e, x) => m.set(e, [...(m.get(e) || []), x]);
  STARE = q.stare && q.stare.siec === SIEC ? new Set(q.stare.odc) : null;   // asfalty trasy, z której kierowca zjechał
  MNIEJSZE = !!q.mniejsze; BLOK = new Map(); TRUDNE = new Map(); DOBRE = szosa ? dlaSzosy(!!q.niepewne) : null;
  for (const p of q.blokady || []) for (const b of trafione(p)) dodaj(BLOK, b.e, b.m);
  for (const p of q.trudne || []) for (const b of trafione(p)) dodaj(TRUDNE, b.e, b.m);
  for (const [e, m, h, w] of WYMIARY) if (h && h * 100 < wys || w && w * 100 < szer) dodaj(BLOK, e, m);
  const w = policzRaz(q); if (w.blad !== 'brak' || !BLOK.size) return w;
  // sprawdzam, czy to przez blokadę, żeby powiedzieć, co stoi na jedynej drodze
  const b = BLOK; BLOK = new Map(); const bez = policzRaz(q, true); BLOK = b; if (!bez.kroki) return w;
  for (const k of bez.kroki) for (const m of b.get(k.e) || []) if (m >= Math.min(k.a, k.b) && m <= Math.max(k.a, k.b)) return {blad: 'blokada', gdzie: wytnij({e: k.e, a: m, b: Math.min(S.el[k.e], m + .5)})[0]};
  return w;
}
// oddaje wybrany wariant, a w polu „warianty” wszystkie do porównania
function policzRaz({punkty, cel, niepewne, powrot = '', koniec = null, wariant = '', jeden = false, kurs = null, szybko}, same = false) {
  const miejsca = [];
  for (let i = 0; i < punkty.length; i++) { const p = przyklej(punkty[i], niepewne, i ? null : kurs, i ? undefined : szybko); if (!p || p.d > DALEKO) return {blad: 'daleko', punkt: i}; miejsca.push(p); }
  // zjechałem w mieście z głównej ulicy w mniejszą, więc dalej też wolę mniejsze
  if (kurs != null && STARE?.size && S.miasto[miejsca[0].e]) { const c = e => S.ef[e] & 7, gl = [...STARE].slice(0, 4).some(e => c(e) === 2 || c(e) === 3); if (gl && c(miejsca[0].e) < 2) MNIEJSZE = true; }
  const doDomu = powrot ? koniec ? przyklej(koniec, niepewne) : miejsca[0] : null;
  const pelny = (w, id, najw, najm) => ({id, ...zbuduj(w), najw, najm, odsun: miejsca.map(p => p.d), miejsca: miejsca.map(p => [p.x / 1e5, p.y / 1e5])});
  // jaka część trasy b idzie tymi samymi drogami co a
  const wspolne = (a, b) => { const z = new Set(a.kroki.map(k => k.e)); return b.kroki.reduce((s, k) => s + (z.has(k.e) ? Math.abs(k.a - k.b) : 0), 0) / (b.razem || 1); };
  const oddaj = l => { const w = l.find(q => q.id === wariant) || l[0]; return l.length > 1 ? {...w, warianty: l} : w; };
  if (cel <= TYLKO_ASFALT) {
    const l = []; let brak = null; const chce = ASFALT[wariant] ? wariant : 'szybka';
    for (const id of same || jeden ? [chce, 'szybka', 'bezA'] : ['szybka', 'bezA', 'male']) {
      const w = przejazd(miejsca, ASFALT[id], niepewne, powrot, doDomu, null, ASFALT_M[id]); if (!w.kroki) { brak = w.brak; continue; }
      if (same) return {kroki: w.kroki}; if (l.some(q => wspolne(q.w, w) > .93)) continue;
      l.push({id, w}); if (jeden) break;
    }
    return l.length ? oddaj(l.map(q => pelny(q.w, q.id, q.w.udzial, q.w.udzial))) : {blad: 'brak', punkt: brak};
  }
  const proby = []; let brak = null;
  const sprawdz = x => { const w = przejazd(miejsca, wagi(x), niepewne, powrot, doDomu); if (w.kroki) proby.push({x, ...w}); else brak = w.brak; return w.kroki; };
  for (const x of [-3, -1, 0, 1, 2, 4]) if (!sprawdz(x)) break;
  if (!proby.length) return {blad: 'brak', punkt: brak};
  // dokładniej w miejscu, gdzie proporcja przeskakuje przez oczekiwaną
  for (let r = 0; r < 3; r++) {
    proby.sort((a, b) => a.x - b.x);
    const i = proby.findIndex((w, k) => k && proby[k - 1].udzial < cel && w.udzial > cel);
    if (i < 0 || Math.min(cel - proby[i - 1].udzial, proby[i].udzial - cel) < 4 || !sprawdz((proby[i - 1].x + proby[i].x) / 2)) break;
  }
  const ile = Math.min(...proby.map(w => Math.abs(w.udzial - cel)));
  // z podobnie dobrych biorę najkrótszą
  const w = proby.filter(p => Math.abs(p.udzial - cel) <= ile + 3).sort((a, b) => a.razem - b.razem)[0];
  if (same) return {kroki: w.kroki};
  const najw = Math.max(...proby.map(p => p.udzial)), najm = Math.min(...proby.map(p => p.udzial)), l = [w];
  // do dwóch innych tras o podobnym udziale gruntówek; nie dłuższe niż o połowę
  for (let r = 0; r < 2 && !jeden; r++) {
    const u = przejazd(miejsca, wagi(w.x), niepewne, powrot, doDomu, new Set(l.flatMap(q => q.kroki.map(k => k.e))));
    if (!u.kroki || u.razem > w.razem * 1.5 || Math.abs(u.udzial - cel) > Math.abs(w.udzial - cel) + 15 || l.some(q => wspolne(q, u) > .75)) break; l.push(u);
  }
  return oddaj(l.map((q, i) => pelny(q, 'm' + i, najw, najm)));
}
function zbuduj(w) {
  const czesci = [];
  for (const k of w.kroki) {
    const f = S.ef[k.e], r = asf(f & 7) ? 'asfalt' : (f & 7) === 4 ? 'wolno' : 'niepewna', p = wytnij(k), o = czesci[czesci.length - 1];
    if (o && o.r === r) o.p.push(...p.slice(1)); else czesci.push({r, p});
  }
  return {czesci, ...zakrety(w.kroki, w.nogi), metry: w.razem, asfalt: w.m[0], wolno: w.m[1], niepewna: w.m[2], sekundy: w.czas, udzial: w.udzial, nazad: w.nazad, szybkie: w.szybkie};
}

if (typeof WorkerGlobalScope !== 'undefined') {
  const DANE = '../d3/', mam = new Map(); let spis = null, wsieci = '';
  const WYDANIE = {lb: 2, sl: 2, ld: 2, mp: 2};   // jak w app.js
  const plik = (n, jak = 'json') => fetch(DANE + n + (WYDANIE[n.slice(0, 2)] ? '?w=' + WYDANIE[n.slice(0, 2)] : '')).then(o => { if (!o.ok) throw 0; return o[jak](); });
  // województwa, których kafelki leżą w prostokącie wokół punktów trasy
  function potrzebne(punkty) {
    const x = punkty.map(p => p[0]), y = punkty.map(p => p[1]), a = Math.min(...x) - .06, b = Math.min(...y) - .04, c = Math.max(...x) + .06, d = Math.max(...y) + .04;
    return Object.keys(spis).filter(w => spis[w].some(n => { const [i, j] = n.split('_').map(Number); return i * .2 < c && (i + 1) * .2 > a && j * .125 < d && (j + 1) * .125 > b; }));
  }
  // bez zasięgu biorę te, które są w telefonie; oddaję kody tych, których zabrakło
  async function zaladuj(kody) {
    const brak = [];
    await Promise.all(kody.filter(w => !mam.has(w)).map(async w => {
      try { const [buf, granica, wymiary] = await Promise.all([plik(w + '/siec.bin', 'arrayBuffer'), plik(w + '/granica.json'), plik(w + '/wymiary.json').catch(() => [])]); mam.set(w, {kod: w, buf, granica, wymiary}); } catch { brak.push(w); }
    }));
    if (!mam.size) throw 0;
    const teraz = [...mam.keys()].sort().join(); if (teraz !== wsieci) { wczytaj([...mam.values()].sort((a, b) => a.kod < b.kod ? -1 : 1)); wsieci = teraz; }
    return brak;
  }
  const SASIEDZI = {ds: ['lb', 'wk', 'op'], lb: ['ds', 'wk'], wk: ['lb', 'ds', 'op', 'ld'], op: ['ds', 'wk', 'ld', 'sl'], ld: ['wk', 'op', 'sl'], sl: ['op', 'ld', 'mp'], mp: ['sl']};
  let kolejka = Promise.resolve();
  onmessage = ({data}) => { kolejka = kolejka.then(async () => {
    let w, brakWoj;
    try {
      if (!ZAKAZY) await fetch('../zakazy.json' + self.location.search).then(o => o.json()).then(ustawZakazy).catch(() => {});
      spis ||= await plik('spis7.json'); const punkty = data.koniec ? [...data.punkty, data.koniec] : data.punkty;
      brakWoj = await zaladuj(potrzebne(punkty)); w = policz(data);
      // najkrótsza droga bywa po drugiej stronie granicy: gdy przejazdu nie ma, dobieram sąsiadów, ale nie całą Polskę, bo telefon mógłby się zaciąć
      if (w.blad === 'brak' && mam.size < Object.keys(spis).length) { const ile = mam.size, chce = potrzebne(punkty); await zaladuj([...new Set(chce.flatMap(k => SASIEDZI[k] || []))].filter(k => spis[k])); if (mam.size > ile) w = policz(data); }
    } catch { postMessage({nr: data.nr, blad: 'siec'}); return; }
    postMessage({nr: data.nr, ...(brakWoj.length ? {brakWoj} : {}), ...w});
  }); };
} else if (typeof module !== 'undefined') module.exports = {wczytaj, ustawZakazy, policz, przyklej, ustawSzerokosc, stan: () => S, trafione};
