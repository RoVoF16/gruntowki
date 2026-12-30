#!/usr/bin/env python3
"""Nazwy do wyszukiwarki, których nie ma w miejsca.json: firmy, sklepy, szkoły, urzędy, kościoły, przystanki.
nazwy.py KOD WYCIAG.osm.pbf D3/KOD   (po buduj-miejsca.py; czyta miejsca.json, zapisuje obok nazwy.json)
nazwy.json: k = rodzaje, g = opisy położenia, d = [rodzaj, nazwa, nr opisu, przyrost długości, przyrost szerokości, inne nazwy po „|”]"""
import sys, os, json, re, math, collections, unicodedata, osmium
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util as iu; _s = iu.spec_from_file_location('bm', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'buduj-miejsca.py')); _m = iu.module_from_spec(_s); _s.loader.exec_module(_m)
stary = _m.rodzaj; KX, KY = .7017, 1.1132
INNE = ('alt_name', 'old_name', 'short_name', 'official_name', 'loc_name')
AM = {'school': 'szkola', 'music_school': 'szkola', 'language_school': 'szkola', 'driving_school': 'szkola', 'kindergarten': 'przedszkole', 'university': 'uczelnia', 'college': 'uczelnia', 'townhall': 'urzad', 'courthouse': 'urzad',
  'police': 'policja', 'fire_station': 'straz', 'post_office': 'poczta', 'bank': 'bank', 'doctors': 'zdrowie', 'clinic': 'zdrowie', 'dentist': 'zdrowie', 'veterinary': 'weterynarz', 'grave_yard': 'cmentarz', 'bus_station': 'dworzec'}
def upr(s): return re.sub(r'[^a-z0-9/]+', ' ', ''.join(c for c in unicodedata.normalize('NFD', s.lower().replace('ł', 'l')) if not unicodedata.combining(c))).strip()
def nowy(t):
    a, l, b, e = (t.get(k) for k in ('amenity', 'landuse', 'building', 'leisure'))
    if 'power' in t or a in ('parking_space', 'parking', 'atm', 'bicycle_rental'): return
    if t.get('railway') in ('station', 'halt') or t.get('public_transport') == 'station' or a == 'bus_station' or t.get('aeroway') in ('aerodrome', 'terminal'): return 'dworzec'
    if t.get('highway') == 'bus_stop' or t.get('railway') == 'tram_stop' or t.get('public_transport') in ('platform', 'stop_position'): return 'przystanek'
    if a in AM: return AM[a]
    if a == 'place_of_worship': return 'kosciol' if t.get('religion', 'christian') == 'christian' else 'swiatynia'
    if t.get('healthcare') and a not in ('pharmacy', 'hospital'): return 'zdrowie'
    if 'shop' in t: return 'salon' if t['shop'] == 'car' else 'sklepy' if t['shop'] not in ('vacant', 'no') else None
    if t.get('office') == 'government': return 'urzad'
    if 'office' in t or 'craft' in t or 'industrial' in t or l in ('industrial', 'commercial', 'retail') or t.get('man_made') == 'works' or b in ('industrial', 'commercial', 'office', 'warehouse', 'factory', 'retail'): return 'firma'
    if l == 'cemetery': return 'cmentarz'
    if e == 'park': return 'park'
    if e in ('stadium', 'sports_centre'): return 'sport'
    if b in ('university', 'college', 'school', 'public', 'government', 'civic'): return 'budynek'
def wez(t):
    """(rodzaj, inne nazwy); to, co jest już w miejsca.json, biorę tylko wtedy, gdy ma drugą nazwę"""
    n = t.get('name', '').strip()
    if len(re.sub(r'[\W\d_]', '', n)) < 2: return
    al = [q.strip() for k in INNE for q in t.get(k, '').split(';') if q.strip() and upr(q) != upr(n)]; r = stary(t)
    if r: return (r, al) if al else None
    if t.get('highway') not in (None, 'bus_stop', 'platform') or t.get('disused') == 'yes': return
    r = nowy(t); return (r, al) if r else None
def main():
    kod, src, wy = sys.argv[1:4]; F = osmium.filter; M = json.load(open(wy + '/miejsca.json')); O = []; rel = []; czl = {}
    for o in osmium.FileProcessor(src, osmium.osm.RELATION).with_filter(F.KeyFilter('name')):
        t = dict(o.tags)
        if t.get('type') != 'multipolygon': continue
        q = wez(t)
        if q: i = len(rel); rel.append((t, q)); [czl.setdefault(m.ref, i) for m in o.members if m.type == 'w' and m.role != 'inner']
    # najpierw obrysy, potem tylko ich punkty: w całości punkty województwa nie mieszczą się w małej pamięci
    N, WY, DR = osmium.osm.NODE, osmium.osm.WAY, []
    for o in osmium.FileProcessor(src, WY).with_filter(F.KeyFilter('name')):
        t = dict(o.tags); q = wez(t)
        if q: DR.append((t, q, [n.ref for n in o.nodes]))
    CZ = [(czl[o.id], [n.ref for n in o.nodes]) for o in osmium.FileProcessor(src, WY).with_filter(F.IdFilter(czl.keys()))] if czl else []
    P = {o.id: (o.lon, o.lat) for o in osmium.FileProcessor(src, N).with_filter(F.IdFilter({r for *_, l in DR for r in l} | {r for _, l in CZ for r in l}))}
    def ramka(l):
        p = [P[r] for r in l if r in P]
        return p and (min(a for a, _ in p), min(b for _, b in p), max(a for a, _ in p), max(b for _, b in p))
    dod = lambda t, q, x, y: O.append((q[0], t['name'].strip(), q[1], round(x * 1e5), round(y * 1e5), t))
    for t, q, l in DR:
        b = ramka(l)
        if b: dod(t, q, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
    pr = {}
    for i, l in CZ:
        b = ramka(l)
        if b: c = pr.get(i, b); pr[i] = (min(b[0], c[0]), min(b[1], c[1]), max(b[2], c[2]), max(b[3], c[3]))
    for i, b in pr.items(): dod(*rel[i], (b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
    for o in osmium.FileProcessor(src, N).with_filter(F.KeyFilter('name')):
        t = dict(o.tags); q = wez(t)
        if q: dod(t, q, o.lon, o.lat)
    # najbliższa miejscowość i osiedle, tak samo jak w buduj-miejsca.py
    G = collections.defaultdict(list); ZAS = {'m1': 6500, 'm2': 2600, 'm3': 1500, 'm4': 800, 'm5': 800}
    for r, n, _, x, y in M['d']:
        r = M['k'][r]
        if r in ZAS: G[x // 5000, y // 3000].append((r, n, x, y))
    def blisko(x, y, co):
        naj = (9e9, None, 0)
        for i in range(-3, 4):
            for j in range(-3, 4):
                for r, n, a, b in G.get((x // 5000 + i, y // 3000 + j), ()):
                    if r in co: d = math.hypot((a - x) * KX, (b - y) * KY); naj = min(naj, (d / ZAS[r], n, d))
        return naj
    def gdzie(t, x, y):
        mi = blisko(x, y, ('m1', 'm2', 'm3'))[1] or ''; ul, nr, ma, mp = (t.get('addr:' + k) for k in ('street', 'housenumber', 'city', 'place'))
        if ul or mp: return ', '.join(dict.fromkeys(q for q in (f'{ul or mp} {nr}' if nr else ul or mp, ma or mi) if q))
        lo = blisko(x, y, ('m4', 'm5')); lo = lo[1] if lo[1] and lo[2] < 900 and lo[1] != mi else ''
        return ', '.join(q for q in (lo, mi) if q)
    # to samo miejsce bywa punktem, obrysem i terenem, a przystanek ma kilka słupków: zostaje jedno, najlepiej z adresem
    WAZNE = {'przystanek': 9, 'budynek': 5}; o = collections.defaultdict(list)
    for r, n, al, x, y, t in sorted(O, key=lambda q: (WAZNE.get(q[0], 0), 'addr:street' not in q[5], q[1], q[3], q[4])):
        l = o[upr(n)]; prz = r == 'przystanek'; te = next((q for q in l if (q[0] == 'przystanek') == prz and math.hypot((q[3] - x) * KX, (q[4] - y) * KY) < (500 if prz else 300)), None)
        if te: te[2] += [q for q in al if q not in te[2]]
        else: l.append([r, n, list(al), x, y, t])
    W = sorted((q for l in o.values() for q in l), key=lambda q: (q[3] // 2000, q[4])); K = []; Gd = {}; D = []; px = py = 0
    for r, n, al, x, y, t in W:
        if r not in K: K.append(r)
        g = gdzie(t, x, y); D.append([K.index(r), n, Gd.setdefault(g, len(Gd)), x - px, y - py] + (['|'.join(dict.fromkeys(al))] if al else [])); px, py = x, y
    json.dump({'k': K, 'g': list(Gd), 'd': D}, open(wy + '/nazwy.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(kod, len(D), 'MB', round(os.path.getsize(wy + '/nazwy.json') / 1e6, 2), dict(collections.Counter(q[0] for q in W)), 'z inna nazwa', sum(bool(q[2]) for q in W), flush=True)
if __name__ == '__main__': main()
