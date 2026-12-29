// Dokłada do sieci dróg autostrady, drogi ekspresowe, ich zjazdy i brakujące drogi krajowe z OpenStreetMap.
// node buduj-siec.js trasa.js siec.bin wymiary.json autostrady.json trunk.json katalog-wyniku
const fs = require('fs'), path = require('path'), [,, TR, SB, WJ, AJ, TJ, OUT] = process.argv;
const T = require(path.resolve(TR)), buf = fs.readFileSync(SB); T.wczytaj(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
const S = T.stan(), KX = 111320 * Math.cos(50.93 * Math.PI / 180) / 1e5, KY = 1.1132, met = (ax, ay, bx, by) => Math.hypot((bx - ax) * KX, (by - ay) * KY);
const wymiary = JSON.parse(fs.readFileSync(WJ)), drogi = [...JSON.parse(fs.readFileSync(AJ)), ...JSON.parse(fs.readFileSync(TJ))];
// siatka asfaltów, które już są
const O = 400, G = new Map(), rodz = k => S.ef[k] & 7;
for (let k = 0; k < S.e; k++) if (rodz(k) < 4) for (let p = S.eo[k] + 1; p < S.eo[k + 1]; p++) {
  const [x0, x1] = [S.gx[p - 1], S.gx[p]].sort((a, b) => a - b), [y0, y1] = [S.gy[p - 1], S.gy[p]].sort((a, b) => a - b);
  for (let x = Math.floor(x0 / O); x <= Math.floor(x1 / O); x++) for (let y = Math.floor(y0 / O); y <= Math.floor(y1 / O); y++) { const n = x + ':' + y; if (!G.has(n)) G.set(n, []); G.get(n).push([k, p]); }
}
const dlDo = new Float64Array(S.gx.length); for (let k = 0; k < S.e; k++) for (let p = S.eo[k] + 1; p < S.eo[k + 1]; p++) dlDo[p] = dlDo[p - 1] + met(S.gx[p - 1], S.gy[p - 1], S.gx[p], S.gy[p]);
function blisko(x, y) {
  let n = null; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [k, p] of G.get((Math.floor(x / O) + i) + ':' + (Math.floor(y / O) + j)) || []) {
    const ax = (S.gx[p - 1] - x) * KX, ay = (S.gy[p - 1] - y) * KY, dx = (S.gx[p] - S.gx[p - 1]) * KX, dy = (S.gy[p] - S.gy[p - 1]) * KY, d2 = dx * dx + dy * dy, t = d2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / d2)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy);
    if (!n || d < n.d) n = {d, k, p, t, m: dlDo[p - 1] + t * Math.sqrt(d2), x: Math.round(S.gx[p - 1] + t * (S.gx[p] - S.gx[p - 1])), y: Math.round(S.gy[p - 1] + t * (S.gy[p] - S.gy[p - 1]))};
  }
  return n;
}
// z dróg krajowych biorę tylko te, których w sieci nie ma
const nowe = drogi.filter(w => { if (w[0] < 2) return true; const n = w[4].length, i = n >> 1, q = w[5], x = n > 2 ? q[2 * i] : (q[0] + q[2]) / 2, y = n > 2 ? q[2 * i + 1] : (q[1] + q[3]) / 2; return !((blisko(x, y)?.d ?? 99) < 5); });
const NX = [...S.nx], NY = [...S.ny], wez = (x, y) => { NX.push(x); NY.push(y); return NX.length - 1; };
const stareW = new Map(); for (let k = 0; k < S.e; k++) if (rodz(k) < 4) for (const v of [S.ea[k], S.eb[k]]) { const n = Math.floor(S.nx[v] / 8) + ':' + Math.floor(S.ny[v] / 8); if (!stareW.has(n)) stareW.set(n, new Set()); stareW.get(n).add(v); }
const staryWezel = (x, y, r) => { let naj = -1, ile = r; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const v of stareW.get((Math.floor(x / 8) + i) + ':' + (Math.floor(y / 8) + j)) || []) { const d = met(x, y, S.nx[v], S.ny[v]); if (d < ile) { ile = d; naj = v; } } return naj; };
const uzyc = new Map(); for (const w of nowe) w[4].forEach(n => uzyc.set(n, (uzyc.get(n) || 0) + 1));
const ciecia = new Map(), idW = new Map(); let przyp = 0, wolne = 0, skrz = 0;
// węzeł dla punktu OSM; końce, które nie łączą się z nową drogą, doczepiam do najbliższego asfaltu
function wezel(n, x, y, koniec, typ) {
  if (idW.has(n)) return idW.get(n);
  let v = -1;
  if (uzyc.get(n) === 1 && koniec) {
    const b = blisko(x, y);
    if (b && b.d <= (typ === 0 || typ === 2 ? 30 : 15)) {
      przyp++; const k = b.k;
      if (b.m < 3) v = S.ea[k]; else if (S.el[k] - b.m < 3) v = S.eb[k];
      else { const l = ciecia.get(k) || ciecia.set(k, []).get(k), q = l.find(c => Math.abs(c.m - b.m) < 2); if (q) v = q.v; else { v = wez(b.x, b.y); l.push({m: b.m, p: b.p, v}); } }
    } else wolne++;
  } else if (typ >= 2) { v = staryWezel(x, y, 4); if (v >= 0) skrz++; }
  if (v < 0) v = wez(x, y); idW.set(n, v); return v;
}
const E = [];               // {a, b, f, p: punkty pośrednie, z: [stary numer, od metra]}
const RODZ = [6, 2 | 128, 3, 2 | 128];
function uprosc(p, eps) { if (p.length < 3) return p; const st = [[0, p.length - 1]], ok = new Set([0, p.length - 1]); while (st.length) { const [a, b] = st.pop(); let m = 0, i0 = -1; const dx = (p[b][0] - p[a][0]) * KX, dy = (p[b][1] - p[a][1]) * KY, d2 = dx * dx + dy * dy; for (let i = a + 1; i < b; i++) { const ax = (p[i][0] - p[a][0]) * KX, ay = (p[i][1] - p[a][1]) * KY, t = d2 ? Math.max(0, Math.min(1, (ax * dx + ay * dy) / d2)) : 0, d = Math.hypot(ax - t * dx, ay - t * dy); if (d > m) { m = d; i0 = i; } } if (m > eps) { ok.add(i0); st.push([a, i0], [i0, b]); } } return p.filter((_, i) => ok.has(i)); }
const limity = {};
for (const [typ, kier, maxs, , ids, xy] of nowe) {
  let n = ids.slice(), p = ids.map((_, i) => [xy[2 * i], xy[2 * i + 1]]); if (kier < 0) { n.reverse(); p.reverse(); }
  const lim = parseInt(maxs) || 0; if (lim) { const u = uprosc(p, 1.5); let x = 0, y = 0; (limity[lim + (kier ? '>' : '')] ||= []).push(u.flatMap(([a, b]) => { const o = [a - x, b - y]; x = a; y = b; return o; })); }
  let od = 0; const v = n.map((id, i) => i === 0 || i === n.length - 1 || uzyc.get(id) > 1 || typ >= 2 && staryWezel(...p[i], 4) >= 0 ? wezel(id, ...p[i], i === 0 || i === n.length - 1, typ) : -1);
  for (let i = 1; i < n.length; i++) if (v[i] >= 0) { if (v[i] !== v[od] || i - od > 1) { const c = uprosc(p.slice(od, i + 1), 2); E.push({a: v[od], b: v[i], f: RODZ[typ] | (kier ? 16 : 0) | 32, p: c.slice(1, -1)}); } od = i; }
}
const ileNowych = E.length;
for (let k = 0; k < S.e; k++) {
  const pkt = []; for (let p = S.eo[k]; p < S.eo[k + 1]; p++) pkt.push([S.gx[p], S.gy[p], p]);
  const c = (ciecia.get(k) || []).sort((a, b) => a.m - b.m); let a = S.ea[k], od = 0, m0 = 0;
  for (const q of [...c, {m: S.el[k], p: S.eo[k + 1] - 1, v: S.eb[k]}]) { const do_ = q.p - S.eo[k]; E.push({a, b: q.v, f: S.ef[k], p: pkt.slice(od + 1, do_).map(x => [x[0], x[1]]), z: [k, m0, q.m]}); a = q.v; od = do_ - 1; m0 = q.m; }
}
E.sort((x, y) => x.a - y.a);
const bity = [], v = x => { while (x > 127) { bity.push(x % 128 + 128); x = Math.floor(x / 128); } bity.push(x); }, z = x => v(x < 0 ? -x * 2 - 1 : x * 2);
v(NX.length); v(E.length); for (let i = 0, x = 0, y = 0; i < NX.length; i++) { z(NX[i] - x); z(NY[i] - y); x = NX[i]; y = NY[i]; }
let pa = 0; const nr = new Map();
E.forEach((e, i) => { v(e.a - pa); pa = e.a; z(e.b - e.a); bity.push(e.f); v(e.p.length); let x = NX[e.a], y = NY[e.a]; for (const [a, b] of e.p) { z(a - x); z(b - y); x = a; y = b; } if (e.z) { if (!nr.has(e.z[0])) nr.set(e.z[0], []); nr.get(e.z[0]).push([i, e.z[1], e.z[2]]); } });
const wym = wymiary.map(([e, m, h, w]) => { const l = nr.get(e), q = l.find(x => m >= x[1] && m <= x[2] + .01) || l[l.length - 1]; return [q[0], Math.round((m - q[1]) * 10) / 10, h, w]; });
fs.writeFileSync(path.join(OUT, 'siec2.bin'), Buffer.from(bity)); fs.writeFileSync(path.join(OUT, 'wymiary2.json'), JSON.stringify(wym)); fs.writeFileSync(path.join(OUT, 'szybkie.json'), JSON.stringify(limity));
console.log({nowych_drog: nowe.length, nowych_odcinkow: ileNowych, doczepionych: przyp, wolnych_koncow: wolne, skrzyzowan: skrz, pocietych: ciecia.size, bajtow: bity.length, limity: JSON.stringify(limity).length});
