#!/usr/bin/env python3
"""Miejsca i adresy dla województw: buduj-miejsca.py WEJSCIE WYJSCIE kod=nazwa…  (po buduj-woj.py, bo dopisuje do jego katalogów)"""
import sys, os, json, lzma, math, collections, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util as iu; _s = iu.spec_from_file_location('budujwoj', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'buduj-woj.py')); _m = iu.module_from_spec(_s); _s.loader.exec_module(_m); obszary = _m.obszary
from lasy import odd, Raster
KX, KY = .7017, 1.1132
K = ['paliwo', 'sklep', 'budowlany', 'czesci', 'warsztat', 'myjnia', 'jedzenie', 'nocleg', 'szpital', 'apteka', 'bankomat', 'toaleta', 'woda', 'parking', 'widok', 'atrakcja', 'szczyt', 'm1', 'm2', 'm3', 'm4', 'm5', 'kemping']
NAZWA = {'paliwo': 'Stacja paliw', 'sklep': 'Sklep', 'warsztat': 'Warsztat', 'myjnia': 'Myjnia', 'apteka': 'Apteka', 'bankomat': 'Bankomat', 'toaleta': 'Toaleta', 'woda': 'Źródło lub woda pitna', 'widok': 'Punkt widokowy', 'kemping': 'Kemping'}
def rodzaj(t):
    a, s, u, h, n, p = (t.get(k) for k in ('amenity', 'shop', 'tourism', 'historic', 'natural', 'place'))
    if p: return {'city': 'm1', 'town': 'm2', 'village': 'm3', 'hamlet': 'm4', 'suburb': 'm4', 'quarter': 'm4', 'neighbourhood': 'm5', 'isolated_dwelling': 'm5'}.get(p) if 'name' in t else None
    if u in ('camp_site', 'caravan_site'): return 'kemping'
    if a == 'fuel': return 'paliwo'
    if s in ('supermarket', 'convenience', 'general', 'mall'): return 'sklep'
    if s in ('doityourself', 'hardware', 'trade', 'building_materials'): return 'budowlany'
    if s in ('car_parts', 'tyres'): return 'czesci'
    if s == 'car_repair' or t.get('craft') == 'car_repair': return 'warsztat'
    if a == 'car_wash': return 'myjnia'
    if a in ('restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'food_court', 'biergarten'): return 'jedzenie' if 'name' in t and a not in ('bar', 'pub') else None
    if u in ('hotel', 'guest_house', 'hostel', 'motel', 'alpine_hut', 'wilderness_hut', 'chalet', 'apartment'): return 'nocleg' if 'name' in t and u not in ('chalet', 'apartment') else None
    if a == 'hospital': return 'szpital' if 'name' in t else None
    if a == 'pharmacy': return 'apteka'
    if a == 'atm': return 'bankomat'
    if a == 'toilets': return 'toaleta' if t.get('access') not in ('private', 'no', 'customers') else None
    if a == 'drinking_water' or n == 'spring': return 'woda'
    if u == 'viewpoint': return 'widok'
    if n == 'peak': return 'szczyt' if 'name' in t else None
    if a == 'parking': return 'parking' if ('name' in t or 'operator' in t) and t.get('access') not in ('private', 'no', 'customers') else None
    if (u in ('attraction', 'museum', 'zoo', 'theme_park') or h in ('castle', 'ruins', 'fort') or t.get('waterway') == 'waterfall') and 'name' in t: return 'atrakcja'
def main():
    WE, WY = sys.argv[1:3]; W = [a.split('=') for a in sys.argv[3:]]; log = lambda *a: print(*a, file=sys.stderr, flush=True)
    pol = {k: next(p for c, p in obszary(f'{WE}/{n}-obszary.xz', k, True) if c == 'granica') for k, n in W}
    X = [q for p in pol.values() for r in p for q in r]; R = Raster(min(q[0] for q in X), min(q[1] for q in X), max(q[0] for q in X), max(q[1] for q in X), 80)
    for i, (k, _) in enumerate(W): R.dodaj(pol[k], 1 << i)
    czyj = lambda x, y: next((k for i, (k, _) in enumerate(W) if R(x, y) >> i & 1), None)
    M = []; wid = set()
    for _, n in W:
        for l in lzma.open(f'{WE}/{n}-miejsca.xz', 'rt'):
            q = json.loads(l)
            if q[0] == 'e' or (q[0], q[1]) in wid: continue
            wid.add((q[0], q[1])); t, x, y = q[2:]; k = czyj(x, y)
            if not k: continue
            if t.get('highway') == 'speed_camera': continue
            r = rodzaj(t)
            if r: M.append((r, t, x, y, k))
    # najbliższa miejscowość: duże mają większy zasięg
    G = collections.defaultdict(list); ZAS = {'m1': 6500, 'm2': 2600, 'm3': 1500, 'm4': 800, 'm5': 800}
    for r, t, x, y, k in M:
        if r in ZAS: G[x // 5000, y // 3000].append((r, t['name'], x, y))
    def blisko(x, y, co, pom=None):
        naj = (9e9, None)
        for i in range(-3, 4):
            for j in range(-3, 4):
                for r, n, a, b in G.get((x // 5000 + i, y // 3000 + j), ()):
                    if r in co and (a, b) != pom: d = math.hypot((a - x) * KX, (b - y) * KY); naj = min(naj, (d / ZAS[r], n, d))
        return naj
    def gdzie(r, t, x, y):
        if r in ('m1', 'm2', 'm3'): return ''
        mi = blisko(x, y, ('m1', 'm2', 'm3'))[1] or ''
        if r in ('m4', 'm5'): return mi
        lo = blisko(x, y, ('m4', 'm5')); lo = lo[1] if lo[1] and lo[2] < 900 and lo[1] != mi else ''
        ul, nr, ma, mp = (t.get('addr:' + k) for k in ('street', 'housenumber', 'city', 'place'))
        if ul: return ', '.join(q for q in (f'{ul} {nr}' if nr else ul, ma or mi) if q)
        if mp: return ', '.join(dict.fromkeys(q for q in (f'{mp} {nr}' if nr else mp, ma or mi) if q))
        return ', '.join(q for q in (lo, mi) if q)
    O = {k: [] for k, _ in W}
    for r, t, x, y, k in M: O[k].append([K.index(r), t.get('name') or (t.get('brand') or t.get('operator') if r in ('paliwo', 'sklep', 'myjnia', 'bankomat', 'toaleta', 'woda', 'parking') else None) or NAZWA.get(r, ''), gdzie(r, t, x, y), x, y])
    for k, _ in W:
        # to samo miejsce bywa punktem i obrysem budynku
        o = []; w = set()
        for q in sorted(O[k], key=lambda q: (q[0], q[1].lower(), q[2])):
            kl = (q[0], q[1], q[3] // 60, q[4] // 40)
            if kl not in w: w.add(kl); o.append(q)
        O[k] = o; json.dump({'k': K, 'd': o}, open(f'{WY}/{k}/miejsca.json', 'w'), ensure_ascii=False, separators=(',', ':')); c = collections.Counter(K[q[0]] for q in o); log(k, len(o), dict(c))
    # adresy: miejscowość → ulice → numery
    P = collections.defaultdict(list)
    for r, t, x, y, k in M:
        if r in ZAS: P[t['name']].append((x, y))
    num = lambda s: (int(re.match(r'\d+', s)[0]) if re.match(r'\d', s) else 0, s)
    for k, n in W:
        A = collections.defaultdict(lambda: collections.defaultdict(dict)); zob = set()
        for l in lzma.open(f'{WE}/{n}-adresy.xz', 'rt'):
            m, u, nr, x, y = json.loads(l)
            if not m or not nr or len(nr) > 12: continue
            h = hash((m, u, nr, x // 40, y // 30))
            if h in zob or czyj(x, y) != k: continue
            zob.add(h); c = min(P.get(m, ()), key=lambda q: abs(q[0] - x) + abs(q[1] - y), default=None)
            if not c or math.hypot((c[0] - x) * KX, (c[1] - y) * KY) > 15000: c = (x // 20000 * 20000 + 10000, y // 12500 * 12500 + 6250)
            A[m, c][u if u != m else ''].setdefault(nr, x << 26 | y)
        zob = None; L = []; F = collections.defaultdict(dict)
        for (m, c), ul in sorted(A.items(), key=lambda q: (q[0][0], q[0][1])):
            if (c[0] % 20000, c[1] % 12500) == (10000, 6250): pp = [(q >> 26, q & 67108863) for d in ul.values() for q in d.values()]; c = (sum(q[0] for q in pp) // len(pp), sum(q[1] for q in pp) // len(pp))
            kf = f'{c[0] // 20000}_{c[1] // 12500}'; us = sorted(ul); zap = []
            for u in us:
                ns = sorted(ul[u], key=num); d = []; x, y = c
                for q in ns: a = ul[u][q]; b = a & 67108863; a >>= 26; d += [a - x, b - y]; x, y = a, b
                zap.append(['|'.join(q.replace('|', '/') for q in ns), d])
            F[kf][str(len(L))] = zap; L.append([m, c[0], c[1], us, kf])
        json.dump(L, open(f'{WY}/{k}/adresy.json', 'w'), ensure_ascii=False, separators=(',', ':')); [json.dump(d, open(f'{WY}/{k}/a_{f}.json', 'w'), ensure_ascii=False, separators=(',', ':')) for f, d in F.items()]
        log(k, 'miejscowosci', len(L), 'numery', sum(len(n) for v in A.values() for n in v.values()))
if __name__ == '__main__': main()
