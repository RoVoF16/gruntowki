'use strict';
// Liczy trasy w osobnym wątku, żeby mapa się nie zacinała. Działa bez zasięgu, na pliku d1/siec.bin.
// siec.bin: liczby zmiennej długości; węzły i odcinki, współrzędne jako przyrosty ×100000.
// Bajt odcinka: 0-2 rodzaj (0 ulica lokalna, 1 powiatowa i wojewódzka, 2 krajowa, 3 ekspresowa, 4 gruntowa wolno, 5 gruntowa niepewna),
// 3 żwir, 4 jeden kierunek, 5 dostępny bez dróg niepewnych, 6 rondo.
const KX = 111320 * Math.cos(50.93 * Math.PI / 180) / 1e5, KY = 1.1132;
const PREDKOSC = [35, 55, 75, 95, 20, 18];                 // km/h do szacowania czasu
const WAGA = [1.2, 1, 1.05, 3, 1, 1.5];                    // asfaltem raczej głównymi, żeby nie kluczyć po osiedlach
const DALEKO = 1500;                                       // metry od najbliższej drogi, przy których punkt jest poza mapą
let S = null, BLOK = new Map();                              // odcinek → metry, w których drogi nie da się przejechać

function wczytaj(buf) {
  const b = new Uint8Array(buf); let i = 0;
  const v = () => { let r = 0, m = 1, x; do { x = b[i++]; r += (x & 127) * m; m *= 128; } while (x > 127); return r; };
  const z = () => { const x = v(); return x % 2 ? -(x + 1) / 2 : x / 2; };
  const n = v(), e = v(), nx = new Int32Array(n), ny = new Int32Array(n);
  for (let k = 0, x = 0, y = 0; k < n; k++) { nx[k] = x += z(); ny[k] = y += z(); }
  const ea = new Int32Array(e), eb = new Int32Array(e), ef = new Uint8Array(e), eo = new Int32Array(e + 1), el = new Float64Array(e), gx = [], gy = [];
  for (let k = 0, a = 0; k < e; k++) {
    a += v(); ea[k] = a; eb[k] = a + z(); ef[k] = b[i++]; eo[k] = gx.length;
    let x = nx[a], y = ny[a]; gx.push(x); gy.push(y);
    for (let p = v(); p > 0; p--) { gx.push(x += z()); gy.push(y += z()); }
    gx.push(nx[eb[k]]); gy.push(ny[eb[k]]);
    for (let p = eo[k] + 1; p < gx.length; p++) el[k] += Math.hypot((gx[p] - gx[p - 1]) * KX, (gy[p] - gy[p - 1]) * KY);
  }
  eo[e] = gx.length;
  const od = new Int32Array(n + 1);
  for (let k = 0; k < e; k++) { od[ea[k] + 1]++; if (!(ef[k] & 16)) od[eb[k] + 1]++; }
  for (let k = 0; k < n; k++) od[k + 1] += od[k];
  const w = od.slice(), as = new Int32Array(od[n]);
  for (let k = 0; k < e; k++) { as[w[ea[k]]++] = k; if (!(ef[k] & 16)) as[w[eb[k]]++] = k; }
  const wo = new Int32Array(n + 1); for (let k = 0; k < e; k++) { wo[ea[k] + 1]++; wo[eb[k] + 1]++; }
  for (let k = 0; k < n; k++) wo[k + 1] += wo[k];
  const wp = wo.slice(), ws = new Int32Array(2 * e); for (let k = 0; k < e; k++) { ws[wp[ea[k]]++] = k; ws[wp[eb[k]]++] = k; }
  S = {n, e, wo, ws, nx, ny, ea, eb, ef, eo, el, gx: Int32Array.from(gx), gy: Int32Array.from(gy), od, as,
    koszt: new Float64Array(n), znak: new Int32Array(n), zE: new Int32Array(n), runda: 0};
}

// najbliższe miejsce na drodze, którą wolno wziąć do trasy
function przyklej([lon, lat], niepewne) {
  const px = lon * 1e5, py = lat * 1e5; let naj = null, ile = Infinity;
  for (let k = 0; k < S.e; k++) {
    const f = S.ef[k];
    if ((f & 7) === 3 || (!niepewne && !(f & 32))) continue;
    let m = 0;
    for (let p = S.eo[k] + 1; p < S.eo[k + 1]; p++) {
      const ax = (S.gx[p - 1] - px) * KX, ay = (S.gy[p - 1] - py) * KY, dx = (S.gx[p] - S.gx[p - 1]) * KX, dy = (S.gy[p] - S.gy[p - 1]) * KY, d2 = dx * dx + dy * dy, dl = Math.sqrt(d2);
      const t = d2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / d2)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < ile) { ile = d; naj = {e: k, m: m + t * dl, d, x: S.gx[p - 1] + t * dx / KX, y: S.gy[p - 1] + t * dy / KY}; }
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

// najtańsza droga między dwoma miejscami; mn = mnożniki długości dla rodzajów dróg (wszystkie >= 1)
function odcinek(s, t, mn, uzyte) {
  const {ea, eb, ef, el, nx, ny, od, as, koszt, znak, zE} = S, r = ++S.runda;
  const cena = (e, m) => m * mn[ef[e] & 7] * (uzyte.has(e) ? 3 : 1), jedno = e => ef[e] & 16;
  const zost = n => Math.hypot((nx[n] - t.x) * KX, (ny[n] - t.y) * KY) * .999;
  hk = []; hv = []; let naj = Infinity, koniec = -1, kDo = 0;
  const stoi = (e, a, b) => BLOK.get(e)?.some(m => m > Math.min(a, b) && m < Math.max(a, b));
  const ruch = (n, k, e) => { if (znak[n] === r && koszt[n] <= k) return; znak[n] = r; koszt[n] = k; zE[n] = e; wloz(k + zost(n), n); };
  if (s.e === t.e && (t.m >= s.m || !jedno(s.e)) && !stoi(s.e, s.m, t.m)) { naj = cena(s.e, Math.abs(t.m - s.m)); koniec = -2; }
  if (!stoi(s.e, s.m, el[s.e])) ruch(eb[s.e], cena(s.e, el[s.e] - s.m), -1); if (!jedno(s.e) && !stoi(s.e, 0, s.m)) ruch(ea[s.e], cena(s.e, s.m), -2);
  while (hk.length) {
    const g = hk[0]; if (g >= naj) break;
    const n = wyjmij(), k = koszt[n]; if (g > k + zost(n) + 1e-6) continue;
    if (n === ea[t.e] && !stoi(t.e, 0, t.m)) { const c = k + cena(t.e, t.m); if (c < naj) { naj = c; koniec = n; kDo = 1; } }
    if (n === eb[t.e] && !jedno(t.e) && !stoi(t.e, t.m, el[t.e])) { const c = k + cena(t.e, el[t.e] - t.m); if (c < naj) { naj = c; koniec = n; kDo = -1; } }
    for (let i = od[n]; i < od[n + 1]; i++) { const e = as[i], m = mn[ef[e] & 7]; if (m === Infinity || BLOK.has(e)) continue; ruch(ea[e] === n ? eb[e] : ea[e], k + cena(e, el[e]), e); }
  }
  if (naj === Infinity) return null;
  if (koniec === -2) return [{e: s.e, a: s.m, b: t.m}];
  const o = [{e: t.e, a: kDo > 0 ? 0 : el[t.e], b: t.m}];
  let n = koniec;
  while (zE[n] >= 0) { const e = zE[n], w = eb[e] === n; o.push({e, a: w ? 0 : el[e], b: w ? el[e] : 0}); n = w ? ea[e] : eb[e]; }
  o.push({e: s.e, a: s.m, b: zE[n] === -1 ? el[s.e] : 0});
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
function przejazd(miejsca, x, niepewne, powrot, koniec) {
  const wagi = x => { const m = WAGA.map((w, i) => w * Math.max(1, 2 ** (i < 4 ? x : -x))); if (!niepewne) m[5] = Infinity; return m; };
  const mn = wagi(x); if (powrot) miejsca = [...miejsca, koniec];
  const uzyte = new Set(), kroki = [], nogi = []; let tam = 0;
  for (let i = 1; i < miejsca.length; i++) {
    const nazad = powrot === 'asfalt' && i === miejsca.length - 1; if (nazad) tam = kroki.length;
    const o = odcinek(miejsca[i - 1], miejsca[i], nazad ? wagi(-3) : mn, nazad ? new Set() : uzyte); if (!o) return {brak: i};
    for (const k of o) if (Math.abs(k.a - k.b) > .5) { kroki.push(k); uzyte.add(k.e); }
    nogi.push(kroki.length);
  }
  const m = [0, 0, 0], t = [0, 0]; let czas = 0; tam ||= kroki.length;
  // proporcję liczę bez powrotu asfaltem
  for (const [i, k] of kroki.entries()) { const c = S.ef[k.e] & 7, d = Math.abs(k.a - k.b); m[c < 4 ? 0 : c - 3] += d; if (i < tam) t[+(c > 3)] += d; czas += d / (PREDKOSC[c] + (S.ef[k.e] & 8 ? 8 : 0)) * 3.6; }
  const razem = m[0] + m[1] + m[2];
  return {kroki, nogi, m, razem, czas, nazad: razem - t[0] - t[1], udzial: razem ? t[1] / (t[0] + t[1]) * 100 : 0};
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
  const rodz = k => { const c = S.ef[k.e] & 7; return c < 4 ? 'asfalt' : c === 4 ? 'wolno' : 'niepewna'; };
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
      o.push({m: x, do: konce[j - 1], t: 'rondo', zjazd: Math.max(1, z), n: j < kroki.length ? rodz(kroki[j]) : n}); continue;
    }
    if (S.ef[a.e] & 64) continue;
    const v = a.b > a.a ? S.eb[a.e] : S.ea[a.e], wej = az(w(x - 18), w(x)), asf = n === 'asfalt' && rodz(a) === 'asfalt'; let rozw = false, prosciej = null;
    for (let r = S.wo[v]; r < S.wo[v + 1]; r++) {
      const e = S.ws[r]; if (e === a.e || e === b.e) continue;
      if (S.ef[e] & 16 && S.ea[e] !== v) continue;                  // tam i tak nie wolno wjechać
      if (asf && (S.ef[e] & 7) > 3 && Math.abs(kier) < 55) continue;   // polna droga przy zakręcie asfaltu to nie skrzyżowanie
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
  return {zakrety: o, punktyM: nogi.map(k => k ? konce[k - 1] : 0)};
}

function policz(q) {
  BLOK = new Map(); for (const p of q.blokady || []) { const b = przyklej(p, true); if (b && b.d < 30) BLOK.set(b.e, [...(BLOK.get(b.e) || []), b.m]); }
  const w = policzRaz(q); if (w.blad !== 'brak' || !BLOK.size) return w;
  BLOK = new Map(); return {...policzRaz(q), mimoBlokad: true};
}
function policzRaz({punkty, cel, niepewne, powrot = '', koniec = null}) {
  const miejsca = [];
  for (let i = 0; i < punkty.length; i++) { const p = przyklej(punkty[i], niepewne); if (!p || p.d > DALEKO) return {blad: 'daleko', punkt: i}; miejsca.push(p); }
  const doDomu = powrot ? koniec ? przyklej(koniec, niepewne) : miejsca[0] : null;
  const proby = []; let brak = null;
  const sprawdz = x => { const w = przejazd(miejsca, x, niepewne, powrot, doDomu); if (w.kroki) proby.push({x, ...w}); else brak = w.brak; return w.kroki; };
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
  const czesci = [];
  for (const k of w.kroki) {
    const f = S.ef[k.e], r = (f & 7) < 4 ? 'asfalt' : (f & 7) === 4 ? 'wolno' : 'niepewna', p = wytnij(k), o = czesci[czesci.length - 1];
    if (o && o.r === r) o.p.push(...p.slice(1)); else czesci.push({r, p});
  }
  const najw = Math.max(...proby.map(p => p.udzial)), najm = Math.min(...proby.map(p => p.udzial));
  return {czesci, ...zakrety(w.kroki, w.nogi), metry: w.razem, asfalt: w.m[0], wolno: w.m[1], niepewna: w.m[2], sekundy: w.czas, udzial: w.udzial, nazad: w.nazad, najw, najm, odsun: miejsca.map(p => p.d), miejsca: miejsca.map(p => [p.x / 1e5, p.y / 1e5])};
}

if (typeof WorkerGlobalScope !== 'undefined') {
  let siec = null;
  onmessage = async ({data}) => {
    try {
      siec ||= fetch('d1/siec.bin').then(o => { if (!o.ok) throw 0; return o.arrayBuffer(); }).then(wczytaj);
      await siec;
    } catch { siec = null; postMessage({nr: data.nr, blad: 'siec'}); return; }
    postMessage({nr: data.nr, ...policz(data)});
  };
} else if (typeof module !== 'undefined') module.exports = {wczytaj, policz, przyklej, stan: () => S};
