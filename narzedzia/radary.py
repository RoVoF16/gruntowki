#!/usr/bin/env python3
"""radary.json z Overpass (węzły speed_camera i relacje enforcement): radary.py WEJSCIE_Z_DROGAMI elementy.json WYJSCIE.json nazwa…"""
import sys, json, lzma, math, collections, re, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lasy import odd
KX, KY = .7, 1.1132
d = lambda a, b: math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY)
az = lambda a, b: math.degrees(math.atan2((b[0] - a[0]) * KX, (b[1] - a[1]) * KY)) % 360
WE, EL, WY = sys.argv[1:4]; E = json.load(open(EL)); W = {e[1]: e for e in E if e[0] == 'n'}; R = [e for e in E if e[0] == 'r']
licz = lambda s: int(re.match(r'\d+', s)[0]) if s and re.match(r'\d+', s) else 0
punkty = {i: ((e[2], e[3]), licz(e[4])) for i, e in W.items()}; dev = collections.defaultdict(list); odc = []; bez = 0
def lancuch(cz, start, koniec):
    cz = [c for c in cz if len(c) > 1]
    if not cz: return None
    start = start or cz[0][0]; o = [min((c[k] for c in cz for k in (0, -1)), key=lambda q: d(q, start))]
    while cz:
        i, k = min(((i, k) for i, c in enumerate(cz) for k in (0, -1)), key=lambda q: d(cz[q[0]][q[1]], o[-1]))
        if d(cz[i][k], o[-1]) > 60: break
        c = cz.pop(i); o += (c if k == 0 else c[::-1])[1:]
    return o
for _, ro, v, m in R:
    p = lambda r: next((tuple(q[2:4]) for q in m if q[0] == r and q[1] == 'n' and len(q) == 4), None)
    if ro == 'average_speed':
        cz = [list(zip(q[2::2], q[3::2])) for q in m if q[1] == 'w' and len(q) > 5]; l = lancuch(cz, p('from'), p('to'))
        if l:
            # odcinki dróg bywają dłuższe niż pomiar: przycinam do punktów początku i końca
            for r, od in (('from', 1), ('to', 0)):
                q = p(r)
                if q:
                    i = min(range(len(l)), key=lambda i: d(l[i], q))
                    if d(l[i], q) < 80: l = l[i:] if od else l[:i + 1]
            if len(l) > 1 and sum(map(d, l, l[1:])) > 200: odc.append((licz(v), l))
        else: bez += 1
    elif ro == 'maxspeed':
        f, t = p('from') or p('sign'), p('to')
        for q in m:
            if q[0] == 'device' and q[1] == 'n' and len(q) == 4: dev[tuple(q[2:4])].append((round(az(f, t)) if f and t and d(f, t) > 15 else None, licz(v)))
        if not any(q[0] == 'device' for q in m) and t and f: dev[t].append((round(az(f, t)), licz(v)))
P = {q: v for q, v in punkty.values()}; [P.setdefault(q, 0) for q in dev]
chc = {(x // 100 + i, y // 100 + j) for x, y in P for i in (-1, 0, 1) for j in (-1, 0, 1)}; S = collections.defaultdict(list); wid = set()
for n in sys.argv[4:]:
    for l in lzma.open(f'{WE}/{n}-drogi.xz', 'rt'):
        t, q = json.loads(l)
        if t['highway'] in ('service', 'track', 'path') or t['highway'].endswith('_link'): continue
        p = odd(q)
        for a, b in zip(p, p[1:]):
            if a == b or (a, b) in wid: continue
            nn = max(1, max(abs(a[0] - b[0]), abs(a[1] - b[1])) // 60); ks = {((a[0] + (b[0] - a[0]) * i // nn) // 100, (a[1] + (b[1] - a[1]) * i // nn) // 100) for i in range(nn + 1)} & chc
            if ks: wid.add((a, b)); [S[k].append((a, b, licz(t.get('maxspeed')), t.get('oneway') == 'yes', t['highway'])) for k in ks]
def doOdc(q, a, b):
    ax, ay, dx, dy = (a[0] - q[0]) * KX, (a[1] - q[1]) * KY, (b[0] - a[0]) * KX, (b[1] - a[1]) * KY; t = max(0, min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy or 1))); return math.hypot(ax + t * dx, ay + t * dy)
RANGA = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 4}
O = []; daleko = 0
for q, v in P.items():
    s = min(((doOdc(q, a, b) + RANGA.get(h, 9), a, b, w, ow) for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, w, ow, h in S.get((q[0] // 100 + i, q[1] // 100 + j), ())), default=None)
    k = {x for x, _ in dev.get(q, ()) if x is not None}; lim = v or max([w for _, w in dev.get(q, ())] or [0]) or (s[3] if s and s[0] < 60 else 0)
    if not k:
        if not s or s[0] > 60: daleko += 1; O.append([*q, lim, None]); continue
        a = round(az(s[1], s[2])); k = {a} if s[4] else {a, (a + 180) % 360}
    k = [x for i, x in enumerate(sorted(k)) if not any(abs((x - y + 540) % 360 - 180) < 25 for y in sorted(k)[:i])]
    O += [[*q, lim, x] for x in k]
zb = []; wid = set()
for v, l in odc:
    k = (l[0], l[-1])
    if k in wid: continue
    wid.add(k); f = []; x = y = 0
    for a, b in l: f += [a - x, b - y]; x, y = a, b
    zb.append([v, *f])
json.dump({'data': '2026-12-29', 'radary': O, 'odcinki': zb}, open(WY, 'w'), separators=(',', ':'))
print('punkty', len(P), 'wpisy', len(O), 'daleko', daleko, 'odcinki', len(zb), 'bez geometrii', bez, [(v, round(sum(map(d, l, l[1:])))) for v, l in odc][:60])
