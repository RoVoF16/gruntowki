#!/usr/bin/env python3
"""zakazy.json: zakazy i nakazy skrętu, zakazy zawracania oraz mosty i tunele z OpenStreetMap (Overpass)
zakazy.py KATALOG zakazy.json   w katalogu zostają odpowiedzi serwera, więc przerwane pobieranie można dokończyć
Zapis: z = skrzyżowanie (przyrosty współrzędnych ×100000), kierunek drogi „z”, kierunek drogi „do” (1/256 obrotu od północy w prawo), 0 zakaz albo 1 nakaz;
d = to samo przez łącznik (od jego początku, przyrosty do końca); m = dwukierunkowe mosty i tunele (początek, przyrosty do końca)."""
import sys, os, json, math, time, collections, requests
KAT, WY = sys.argv[1:3]; os.makedirs(KAT, exist_ok=True)
WOJ = ['dolnośląskie', 'opolskie', 'lubuskie', 'wielkopolskie', 'śląskie', 'łódzkie', 'małopolskie']
DR = '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential)(_link)?$'
def pobierz(nazwa, q):
    f = f'{KAT}/{nazwa}.json'
    for _ in range(6):
        if os.path.exists(f): return json.load(open(f))['elements']
        try:
            r = requests.post('https://overpass-api.de/api/interpreter', data={'data': q}, timeout=180, headers={'User-Agent': 'gruntowki/1.0'})
            if r.ok and r.text[:1] == '{': open(f, 'w').write(r.text); continue
        except requests.RequestException: pass
        time.sleep(10)
    raise SystemExit('nie pobrałem: ' + nazwa)
P = lambda g: (round(g['lon'] * 1e5), round(g['lat'] * 1e5)); dl = lambda a, b: math.hypot((a[0] - b[0]) * .69, (a[1] - b[1]) * 1.1132)
kat = lambda dx, dy: round(math.atan2(dx * .693, dy * 1.1132) * 128 / math.pi) % 256
def kier(droga, v):
    """kierunek drogi 15 m od skrzyżowania v; None, gdy droga się w nim nie zaczyna ani nie kończy"""
    p = [P(g) for g in droga['geometry'] if g]; s = 0
    if p and p[0] != v: p = p[::-1]
    if not p or p[0] != v: return None
    for a, b in zip(p, p[1:]):
        e = dl(a, b)
        if s + e >= 15: u = (15 - s) / e; return kat(round(a[0] + u * (b[0] - a[0])) - v[0], round(a[1] + u * (b[1] - a[1])) - v[1])
        s += e
    return kat(p[-1][0] - v[0], p[-1][1] - v[1]) if p[-1] != v else None
Z, D, M, byly, ile = set(), set(), [], set(), collections.Counter()
for w in WOJ:
    ob = f'area["admin_level"="4"]["name"="województwo {w}"]->.a;'
    for e in pobierz(w + '-zakazy', f'[out:json][timeout:170];{ob}relation(area.a)["type"="restriction"];out geom;'):
        t = e['tags']; r = t.get('restriction', '')
        if e['id'] in byly: continue
        byly.add(e['id'])
        if not r.startswith(('no_', 'only_')) or r in ('no_entry', 'no_exit') or {'motorcar', 'motor_vehicle'} & set(t.get('except', '').split(';')): ile['inne'] += 1; continue
        c = collections.defaultdict(list); [c[x['role']].append(x) for x in e['members']]
        if any(len(c[x]) != 1 for x in ('from', 'to', 'via')) or not all('geometry' in c[x][0] for x in ('from', 'to')): ile['układ'] += 1; continue
        z, do, v = c['from'][0], c['to'][0], c['via'][0]; nakaz = int(r.startswith('only_'))
        if v['type'] == 'node':
            q = P(v); a, b = kier(z, q), kier(do, q)
            if a is not None and b is not None: Z.add((*q, a, b, nakaz)); ile[r] += 1
        elif v.get('geometry'):
            p = [P(g) for g in v['geometry']]
            for q, u in ((p[0], p[-1]), (p[-1], p[0])):
                a, b = kier(z, q), kier(do, u)
                if a is not None and b is not None: D.add((*q, a, u[0] - q[0], u[1] - q[1], b, nakaz)); ile['przez łącznik'] += 1; break
    for e in pobierz(w + '-mosty', f'[out:json][timeout:170];{ob}(' + ''.join(f'way(area.a)["highway"~"{DR}"]["{c}"]["{c}"!~"^(no|building_passage)$"];' for c in ('bridge', 'tunnel')) + ');out tags geom;'):
        t = e['tags']
        if ('w', e['id']) in byly or t.get('oneway') in ('yes', '-1', 'true', '1') or t['highway'].startswith('motorway') or t.get('junction'): continue
        byly.add(('w', e['id'])); p = [P(g) for g in e['geometry']]; s = sum(dl(a, b) for a, b in zip(p, p[1:]))
        q = [p[0]] + ([p[len(p) // 2]] if s > 150 and len(p) > 2 else []) + [p[-1]]
        if s >= 15: M += [(*a, b[0] - a[0], b[1] - a[1]) for a, b in zip(q, q[1:])]
def przyrosty(l):
    o = []; x = y = 0
    for q in sorted(l): o += [q[0] - x, q[1] - y, *q[2:]]; x, y = q[:2]
    return o
open(WY, 'w').write(json.dumps({'k': 'opis w narzedzia/zakazy.py; OpenStreetMap, ' + time.strftime('%d.%m.%Y'), 'z': przyrosty(Z), 'd': przyrosty(D), 'm': przyrosty(M)}, ensure_ascii=False, separators=(',', ':')))
print(len(Z), len(D), len(M), dict(ile))
