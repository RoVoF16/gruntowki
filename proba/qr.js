'use strict';
// Kod QR liczony w telefonie, żeby link z zaproszeniem nie szedł przez żadną obcą stronę. Tryb bajtowy, korekcja M, wersje 1–10.
const QR_M = [[10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]], [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]];
const QR_POZ = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
function qr(tekst) {
  const b = new TextEncoder().encode(tekst), exp = [], log = []; for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x = x << 1 ^ (x > 127 ? 0x11d : 0); }
  const razy = (a, c) => a && c ? exp[(log[a] + log[c]) % 255] : 0, ile = v => QR_M[v][1].reduce((s, [n, d]) => s + n * d, 0);
  let v = 0; while (v < 10 && ile(v) * 8 < 4 + (v < 9 ? 8 : 16) + b.length * 8) v++; if (v > 9) return null;
  // dane: tryb, długość, bajty, zakończenie, wypełnienie
  const bity = [], dopisz = (x, n) => { while (n--) bity.push(x >> n & 1); }; dopisz(4, 4); dopisz(b.length, v < 9 ? 8 : 16); b.forEach(x => dopisz(x, 8)); dopisz(0, Math.min(4, ile(v) * 8 - bity.length)); while (bity.length % 8) bity.push(0);
  const dane = []; for (let i = 0; i < bity.length; i += 8) dane.push(parseInt(bity.slice(i, i + 8).join(''), 2)); for (let i = 0; dane.length < ile(v); i++) dane.push(i % 2 ? 17 : 236);
  const nk = QR_M[v][0]; let g = [1]; for (let i = 0; i < nk; i++) { const n = [...g, 0]; g.forEach((x, k) => { n[k + 1] ^= razy(x, exp[i]); }); g = n; }
  const bloki = [], kor = []; let o = 0; for (const [n, d] of QR_M[v][1]) for (let i = 0; i < n; i++) { const k = dane.slice(o, o += d), r = [...k, ...Array(nk).fill(0)]; for (let j = 0; j < d; j++) { const f = r[j]; if (f) g.forEach((x, m) => { r[j + m] ^= razy(x, f); }); } bloki.push(k); kor.push(r.slice(d)); }
  const kod = []; for (let i = 0; i < Math.max(...bloki.map(k => k.length)); i++) for (const k of bloki) if (i < k.length) kod.push(k[i]); for (let i = 0; i < nk; i++) for (const k of kor) kod.push(k[i]);
  const N = 21 + 4 * v, m = Array.from({length: N}, () => Array(N).fill(null)), st = (y, x, w) => { if (y >= 0 && x >= 0 && y < N && x < N) m[y][x] = w; };
  for (const [y, x] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) st(y + i, x + j, i >= 0 && i < 7 && j >= 0 && j < 7 && (i % 6 === 0 || j % 6 === 0 || i > 1 && i < 5 && j > 1 && j < 5) ? 1 : 0);
  for (const y of QR_POZ[v]) for (const x of QR_POZ[v]) if (m[y][x] === null) for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) st(y + i, x + j, Math.max(Math.abs(i), Math.abs(j)) !== 1 ? 1 : 0);
  for (let i = 8; i < N - 8; i++) { m[6][i] ??= +!(i % 2); m[i][6] ??= +!(i % 2); }
  const bch = (x, w, n) => { let r = x << n; for (let i = 31 - Math.clz32(r); i >= n; i = 31 - Math.clz32(r)) r ^= w << i - n; return x << n | r; };
  if (v > 5) { const w = bch(v + 1, 0x1f25, 12); for (let i = 0; i < 18; i++) { const z = w >> i & 1; m[Math.floor(i / 3)][N - 11 + i % 3] = z; m[N - 11 + i % 3][Math.floor(i / 3)] = z; } }
  const format = (q, maska) => { const f = bch(maska, 0x537, 10) ^ 0x5412; for (let i = 0; i < 15; i++) { const z = f >> i & 1; q[i < 6 ? i : i < 8 ? i + 1 : N - 15 + i][8] = z; q[8][i < 8 ? N - 1 - i : i < 9 ? 7 : 14 - i] = z; } q[N - 8][8] = 1; };
  format(m, 0); const wolne = m.map(r => r.map(x => x === null)); let i = 0, gora = true;
  for (let x = N - 1; x > 0; x -= 2) { if (x === 6) x--; for (let k = 0; k < N; k++) for (const dx of [0, 1]) { const y = gora ? N - 1 - k : k; if (wolne[y][x - dx]) { m[y][x - dx] = kod[i >> 3] >> 7 - (i & 7) & 1; i++; } } gora = !gora; }
  const MASKI = [(y, x) => (y + x) % 2, y => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2, (y, x) => y * x % 2 + y * x % 3, (y, x) => (y * x % 2 + y * x % 3) % 2, (y, x) => ((y + x) % 2 + y * x % 3) % 2];
  let naj = null, min = Infinity;
  MASKI.forEach((f, nr) => {
    const q = m.map((r, y) => r.map((x, k) => wolne[y][k] && !f(y, k) ? x ^ 1 : x)); format(q, nr); let kara = 0, cz = 0;
    const linie = [...q.map(r => r.join('')), ...q.map((_, k) => q.map(r => r[k]).join(''))]; for (const l of linie) { for (const s of l.match(/0{5,}|1{5,}/g) || []) kara += s.length - 2; for (let p = 0; p < N - 10; p++) { const s = l.slice(p, p + 11); if (s === '10111010000' || s === '00001011101') kara += 40; } }
    for (let y = 0; y < N; y++) for (let k = 0; k < N; k++) { cz += q[y][k]; if (y && k && q[y][k] === q[y - 1][k] && q[y][k] === q[y][k - 1] && q[y][k] === q[y - 1][k - 1]) kara += 3; } kara += Math.floor(Math.abs(cz * 20 / N / N - 10)) * 10;
    if (kara < min) { min = kara; naj = q; }
  });
  return naj;
}
function qrSvg(t) { const m = qr(t); if (!m) return ''; const N = m.length + 8; return `<svg viewBox="0 0 ${N} ${N}" role="img" aria-label="Kod QR z zaproszeniem" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${N}v${N}H0z"/><path fill="#000" d="${m.map((r, y) => r.map((x, k) => x ? `M${k + 4} ${y + 4}h1v1h-1z` : '').join('')).join('')}"/></svg>`; }
