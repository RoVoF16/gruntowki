#!/usr/bin/env python3
"""obszary.json: rezerwaty, parki narodowe i tereny wojskowe z odpowiedzi Overpass (out geom): obszary.py wejscie.json wyjscie.json"""
import sys, json, math
KX, KY = .7, 1.1132
E = json.load(open(sys.argv[1])); O = []; wid = set(); licz = {}
def rodzaj(t):
    n = t.get('name', ''); k = t.get('protect_class', ''); ty = t.get('protection_title', '').lower()
    if t.get('landuse') == 'military' or t.get('military') in ('danger_area', 'training_area', 'range', 'base', 'barracks', 'ammunition', 'airfield', 'depot'): return 'w' if t.get('leisure') not in ('pitch', 'sports_centre') and t.get('military') not in ('bunker', 'office') and t.get('sport') != 'shooting' and 'abandoned:military' not in t and t.get('disused') != 'yes' else None
    if t.get('boundary') == 'national_park' or k == '2' or 'park narodowy' in ty: return 'n'
    if k == '4' or 'rezerwat' in ty or (not k and t.get('leisure') == 'nature_reserve' and n.lower().startswith('rezerwat')): return 'r'
def uprosc(p, eps):
    if len(p) < 4: return p
    ok = {0, len(p) - 1}; st = [(0, len(p) - 1)]
    if p[0] == p[-1]: k = max(range(len(p)), key=lambda i: math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1])); ok.add(k); st = [(0, k), (k, len(p) - 1)]
    while st:
        a, b = st.pop(); dx, dy = (p[b][0] - p[a][0]) * KX, (p[b][1] - p[a][1]) * KY; d2 = dx * dx + dy * dy; m = 0; q = -1
        for i in range(a + 1, b):
            ax, ay = (p[i][0] - p[a][0]) * KX, (p[i][1] - p[a][1]) * KY; t = max(0, min(1, (ax * dx + ay * dy) / d2)) if d2 else 0; d = math.hypot(ax - t * dx, ay - t * dy)
            if d > m: m, q = d, i
        if m > eps: ok.add(q); st += [(a, q), (q, b)]
    return [p[i] for i in sorted(ok)]
pole = lambda p: abs(sum((p[i][0] * p[i - 1][1] - p[i - 1][0] * p[i][1]) for i in range(len(p)))) / 2 * KX * KY
G = lambda g: [(round(q['lon'] * 1e5), round(q['lat'] * 1e5)) for q in g if q]
for e in E:
    r = rodzaj(e.get('tags', {}))
    if not r or e['type'] == 'node': continue
    if e['type'] == 'way': zam = [G(e['geometry'])]
    else:
        ot = [G(m['geometry']) for m in e['members'] if m['type'] == 'way' and m.get('geometry')]; zam = [p for p in ot if len(p) > 3 and p[0] == p[-1]]; ot = [p for p in ot if len(p) > 1 and p[0] != p[-1]]
        while ot:
            p = ot.pop(); zm = True
            while p[0] != p[-1] and zm:
                zm = False
                for i, q in enumerate(ot):
                    if q[0] == p[-1]: p = p + q[1:]
                    elif q[-1] == p[-1]: p = p + q[::-1][1:]
                    elif q[-1] == p[0]: p = q[:-1] + p
                    elif q[0] == p[0]: p = q[::-1][:-1] + p
                    else: continue
                    ot.pop(i); zm = True; break
            if p[0] == p[-1]: zam.append(p)
    zam = sorted((uprosc(p, 8) for p in zam if len(p) > 3 and p[0] == p[-1] and pole(p) > (20000 if r == 'w' else 5000)), key=pole, reverse=True)
    zam = [p for p in zam if len(p) > 3]
    if not zam: continue
    n = e['tags'].get('name', ''); k = (r, n, zam[0][0][0] // 300, zam[0][0][1] // 200, round(pole(zam[0]) / 1e4))
    if k in wid: continue
    wid.add(k); f = []
    for p in zam:
        o = []; x = y = 0
        for a, b in p: o += [a - x, b - y]; x, y = a, b
        f.append(o)
    O.append([r, n, f]); licz[r] = licz.get(r, 0) + 1
json.dump(O, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':')); print(licz, [q[1] for q in O if q[0] == 'n'], [q[1] for q in O if q[0] == 'w' and q[1]][:30], 'bez nazwy', sum(not q[1] for q in O))
