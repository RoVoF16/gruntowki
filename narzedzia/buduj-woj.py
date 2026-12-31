#!/usr/bin/env python3
"""Buduje dane apki „Gruntówki” dla województw z wyciągów OpenStreetMap i BDOT10k, w trzech krokach, żeby zmieścić się w małej pamięci:
buduj-woj.py wezly WE ROB kod=nazwa…       skrzyżowania ze wszystkich wyciągów naraz
buduj-woj.py drogi WE ROB WY kod=nazwa     jedno województwo: linie na mapę i krawędzie sieci
buduj-woj.py siec ROB WY kod…              wspólna sieć: spójność i węzły na granicach
WE: nazwa-drogi.xz, nazwa-obszary.xz (wyciag.py) i kod_*.xz (drogi gminne i powiatowe bez utwardzonej nawierzchni z BDOT10k); ROB: katalog roboczy.
Dokładanie do gotowych: buduję same nowe województwa z NOWE=kod=nazwa,kod=nazwa…, a na końcu buduj-woj.py doklej WY SPIS kod… (nowe). Dane starych się nie zmieniają, więc telefony nie pobierają ich od nowa.
Zasady: zakaz = znak zakazu w OSM albo droga w lesie, wolno = gruntówka gminna lub powiatowa według BDOT10k, reszta gruntówek = niepewna."""
import sys, os, json, lzma, math, glob, collections, re, array, zlib
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lasy import odd, Raster
KX, KY = .7017, 1.1132
UTW = {'asphalt', 'paved', 'concrete', 'concrete:plates', 'concrete:lanes', 'paving_stones', 'sett', 'cobblestone', 'chipseal', 'metal', 'wood', 'unhewn_cobblestone', 'bricks', 'brick', 'cement', 'cobblestone:flattened', 'grass_paver', 'paving_stones:lanes', 'plates', 'tartan', 'rubber', 'stepping_stones'}
ZWIR = {'gravel', 'compacted', 'fine_gravel', 'pebblestone', 'crushed_stone', 'gravel;ground'}
GRUNT = {'unpaved', 'ground', 'dirt', 'earth', 'grass', 'sand', 'mud', 'soil', 'rock', 'stone', 'woodchips', 'clay', 'ground;grass', 'dirt/sand'} | ZWIR
ZAKAZ = {'no', 'private', 'forestry', 'permit', 'designated', 'delivery', 'agricultural', 'agricultural;forestry', 'military', 'emergency', 'official'}
KLASA = {'motorway': 6, 'trunk': 3, 'primary': 2, 'secondary': 1, 'tertiary': 1, 'unclassified': 0, 'residential': 0, 'living_street': 0, 'road': 0}
dl = lambda a, b: math.hypot((b[0] - a[0]) * KX, (b[1] - a[1]) * KY)

def rodzaj(t):
    """('a', klasa, łącznica) asfalt, ('g', 'g'|'z') gruntowa, None: nie dla aut"""
    h = t['highway']; s = t.get('surface', ''); lacz = h.endswith('_link'); h0 = h[:-5] if lacz else h
    if h == 'track':
        g = t.get('tracktype', '')
        if s in UTW: return ('a', 0, False) if s in ('asphalt', 'concrete', 'paving_stones') and t.get('access') not in ZAKAZ and t.get('motor_vehicle') not in ZAKAZ and 0 else None
        if g == 'grade1' and s not in GRUNT: return None
        return 'g', 'z' if s in ZWIR or (g == 'grade2' and not s) else 'g'
    if h0 not in KLASA: return None
    if s in GRUNT and KLASA[h0] < 2 and not lacz: return 'g', 'z' if s in ZWIR else 'g'
    return 'a', KLASA[h0] if not lacz else (2 if h0 in ('motorway', 'trunk', 'primary') else 1), lacz and h0 in ('motorway', 'trunk')

def zakazana(t):
    z = t.get('motor_vehicle') or t.get('motorcar') or t.get('vehicle') or t.get('access')
    return z in ZAKAZ
def limit(t):
    m = re.match(r'(\d+)', t.get('maxspeed', '')); return int(m[1]) if m else 20 if t['highway'] == 'living_street' else 0
def uprosc(p, eps):
    if len(p) < 3: return p
    ok = {0, len(p) - 1}; st = [(0, len(p) - 1)]
    while st:
        a, b = st.pop(); dx, dy = (p[b][0] - p[a][0]) * KX, (p[b][1] - p[a][1]) * KY; d2 = dx * dx + dy * dy; m = 0; q = -1
        for i in range(a + 1, b):
            ax, ay = (p[i][0] - p[a][0]) * KX, (p[i][1] - p[a][1]) * KY; t = max(0, min(1, (ax * dx + ay * dy) / d2)) if d2 else 0; d = math.hypot(ax - t * dx, ay - t * dy)
            if d > m: m, q = d, i
        if m > eps: ok.add(q); st += [(a, q), (q, b)]
    return [p[i] for i in sorted(ok)]
def probki(p, k=15):
    o = []
    for a, b in zip(p, p[1:]):
        n = max(1, int(dl(a, b) // k)); o += [(a[0] + (b[0] - a[0]) * (i + .5) / n, a[1] + (b[1] - a[1]) * (i + .5) / n) for i in range(n)]
    return o
def przyrosty(p):
    o = []; x = y = 0
    for a, b in p: o += [a - x, b - y]; x, y = a, b
    return o
def srodek(p):
    h = sum(dl(a, b) for a, b in zip(p, p[1:])) / 2
    for a, b in zip(p, p[1:]):
        d = dl(a, b)
        if h <= d: t = h / d if d else 0; return a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])
        h -= d
    return p[-1]

class Linie:
    """szybkie pytanie: jak blisko punktu leży linia idąca w podobną stronę; w tablicach, bo w Wielkopolsce tych linii jest dużo"""
    def __init__(s, L, o=60):
        s.o = o; S = array.array('i'); C = array.array('q'); I = array.array('i'); nr = 0
        for p in L:
            for a, b in zip(p, p[1:]):
                n = max(1, int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) // (o // 2)) + 1)
                for q in {int((a[0] + (b[0] - a[0]) * i / n) // o) << 26 | int((a[1] + (b[1] - a[1]) * i / n) // o) for i in range(n + 1)}: C.append(q); I.append(nr)
                S.extend((*a, *b)); nr += 1
        s.S = S; c = np.frombuffer(C, np.int64) if nr else np.zeros(0, np.int64); k = np.argsort(c, kind='stable'); s.I = array.array('i', np.frombuffer(I, np.int32)[k].tobytes()) if nr else I
        u, od = np.unique(c[k], return_index=True); s.g = dict(zip(u.tolist(), zip(od.tolist(), [*od[1:].tolist(), len(c)])))
    def blisko(s, x, y, kx, ky, r):
        i, j = int(x // s.o), int(y // s.o)
        for u in (i - 1, i, i + 1):
            for v in (j - 1, j, j + 1):
                z = s.g.get(u << 26 | v)
                if not z: continue
                for n in s.I[z[0]:z[1]]:
                    a0, a1, b0, b1 = s.S[4 * n:4 * n + 4]
                    ax, ay = (a0 - x) * KX, (a1 - y) * KY; dx, dy = (b0 - a0) * KX, (b1 - a1) * KY; d2 = dx * dx + dy * dy
                    if not d2: continue
                    t = max(0, min(1, -(ax * dx + ay * dy) / d2))
                    if math.hypot(ax + t * dx, ay + t * dy) <= r and abs(dx * kx + dy * ky) / math.sqrt(d2) > .8: return True
        return False

NAZWY = {'ds': 'dolnośląskie', 'op': 'opolskie', 'lb': 'lubuskie', 'wk': 'wielkopolskie', 'sl': 'śląskie', 'ld': 'łódzkie', 'mp': 'małopolskie'}
log = lambda *a: print(*a, file=sys.stderr, flush=True)
M26 = 1 << 26
def klucz(x, y, w): return (x << 26 | y) + (zlib.crc32(w.encode()) % 511 + 1 << 52 if w else 0)
def klucze(t, p):
    # wnętrze mostu i wiaduktu ma własną warstwę
    w = t.get('layer') or ('' if not (t.get('bridge') or t.get('tunnel')) else '')
    return [klucz(a, b, w if i not in (0, len(p) - 1) else '') for i, (a, b) in enumerate(p)]
def czytaj(f):
    for l in lzma.open(f, 'rt'):
        t, d = json.loads(l); r = rodzaj(t)
        if not r: continue
        z = zakazana(t)
        if r[0] == 'a' and z: continue
        p = odd(d); p = [q for i, q in enumerate(p) if not i or q != p[i - 1]]
        if len(p) > 1: yield t, r, z, p

def wezly(WE, ROB, W):
    K = array.array('q'); wid = set()
    for k, n in W:
        for t, r, z, p in czytaj(f'{WE}/{n}-drogi.xz'):
            kl = klucze(t, p); h = hash((t['highway'], tuple(kl)))
            if h in wid: continue
            wid.add(h); K.extend(kl); K.append(kl[0]); K.append(kl[-1])          # końce liczę podwójnie
    a = np.frombuffer(K, np.int64).copy(); del K; a.sort(); m = np.empty(len(a), bool); m[1:] = a[1:] == a[:-1]; m[0] = False
    u = np.unique(a[m]); np.save(ROB + '/skrzyzowania.npy', u); log('punkty', len(a), 'skrzyzowania', len(u))

def obszary(f, kod, tylko_granica=False):
    """(rodzaj, pierścienie) strumieniem; relacje na końcu, z zapamiętanych kawałków"""
    chce = lambda t: 'granica' if t.get('admin_level') == '4' and t.get('name', '').endswith(' ' + NAZWY[kod]) else 'las' if t.get('landuse') == 'forest' or t.get('natural') == 'wood' else {'military': 'wojsko', 'allotments': 'dzialki'}.get(t.get('landuse'))
    R = []; trzeba = set()
    if tylko_granica: stare = chce; chce = lambda t: 'granica' if stare(t) == 'granica' else None
    for l in lzma.open(f, 'rt'):
        if l.startswith('["r"'):
            q = json.loads(l); c = chce(q[2])
            if c: R.append((c, [w for w, _ in q[3]])); trzeba.update(R[-1][1])
    D = {}
    for l in lzma.open(f, 'rt'):
        if l.startswith('["r"'): continue
        q = json.loads(l); c = chce(q[2]) if q[2] else None; p = None
        if q[1] in trzeba: D[q[1]] = array.array('i', q[3])
        if c and c != 'granica':
            p = odd(q[3])
            if p[0] == p[-1] and len(p) > 3: yield c, [p]
    for c, cz in R:
        s = [odd(D[a]) for a in cz if a in D]; kon = collections.defaultdict(list); zam = [p for p in s if p[0] == p[-1]]; ot = [p for p in s if p[0] != p[-1]]
        while ot:
            p = list(ot.pop()); zm = True
            while p[0] != p[-1] and zm:
                zm = False
                for i, q in enumerate(ot):
                    if q[0] == p[-1]: p += q[1:]
                    elif q[-1] == p[-1]: p += q[::-1][1:]
                    elif q[-1] == p[0]: p = q[:-1] + p
                    elif q[0] == p[0]: p = q[::-1][:-1] + p
                    else: continue
                    ot.pop(i); zm = True; break
            zam.append(p if p[0] == p[-1] else p + [p[0]])
        if zam: yield c, zam

def pas(f):
    """obrys województwa: skrajne współrzędne wszystkich dróg wystarczą za ramkę rastra"""
    x0 = y0 = 1 << 30; x1 = y1 = 0
    for l in lzma.open(f, 'rt'): x, y = json.loads(l)[1][:2]; x0 = min(x0, x); y0 = min(y0, y); x1 = max(x1, x); y1 = max(y1, y)
    return x0 - 3000, y0 - 3000, x1 + 3000, y1 + 3000

js = lambda d: json.dumps(d, ensure_ascii=False, separators=(',', ':'))
def drogi(WE, ROB, WY, k, naz, blisko=float(os.environ.get('BLISKO', 18)), udz=float(os.environ.get('UDZIAL', .5)), lesna=float(os.environ.get('LESNA', .7))):
    ra = pas(f'{WE}/{naz}-drogi.xz'); las = Raster(*ra, 20 if k == 'wk' else 15); gran = Raster(*ra, 40); dz = []; ile = collections.Counter()
    for c, p in obszary(f'{WE}/{naz}-obszary.xz', k):
        ile[c] += 1
        if c == 'granica': gran.dodaj(p, 1)
        else: las.dodaj(p, {'las': 1, 'wojsko': 2, 'dzialki': 4}[c]); dz += [p] if c == 'dzialki' else []
    log(k, dict(ile))
    # przy dokładaniu do starych: drogi przecinające granicę biorę aż do skrzyżowania po drugiej stronie, bo stare województwo mogło swój kawałek uciąć wcześniej
    nowe = [q.split('=') for q in os.environ.get('NOWE', '').split(',') if q]; obok = Raster(*ra, 40)
    for q, n in nowe:
        if q != k: [obok.dodaj(p, 1) for c, p in obszary(f'{WE}/{n}-obszary.xz', q, True)]
    if not ile['granica']: gran.a[:] = 1
    ileB = [0]
    def bdot():
        for f in sorted(glob.glob(f'{WE}/{k}_*.xz')):
            for l in lzma.open(f, 'rt'): xy = json.loads(l)[5]; ileB[0] += 1; yield list(zip(xy[::2], xy[1::2]))
    B = Linie(bdot()); log('BDOT', ileB[0])
    X = np.load(ROB + '/skrzyzowania.npy'); wolno = collections.defaultdict(list); kaf = collections.defaultdict(lambda: collections.defaultdict(list)); suma = collections.Counter(); wym = []; ne = 0
    G = open(f'{ROB}/{k}.geo', 'wb'); KA = array.array('q'); KB = array.array('q'); FL = array.array('B'); OF = array.array('I')
    def pokaz(kl, p):
        u = uprosc(p, 1.5)
        if kl.startswith('wolno'): wolno[kl].append(js(przyrosty(u))); return
        # linię dzielę na kafelki 0,2° × 0,125° według środka odcinka między punktami
        od = 0; kt = lambda a, b: f'{(a[0] + b[0]) // 40000}_{(a[1] + b[1]) // 25000}'; n = kt(u[0], u[1])
        for i in range(1, len(u)):
            m = kt(u[i], u[i + 1]) if i + 1 < len(u) else None
            if m != n: kaf[n][kl].append(js(przyrosty(u[od:i + 1]))); od = i; n = m
    for t, r, z, p in czytaj(f'{WE}/{naz}-drogi.xz'):
        kl = klucze(t, p); ow = t.get('oneway'); ow = -1 if ow == '-1' else 1 if ow in ('yes', 'true', '1') or t.get('junction') in ('roundabout', 'circular') or t['highway'] == 'motorway' and ow != 'no' else 0
        if ow < 0: p = p[::-1]; kl = kl[::-1]
        a = np.array(kl); s = np.minimum(np.searchsorted(X, a), len(X) - 1); w = np.flatnonzero(X[s] == a).tolist()
        ciecia = [0] + [i for i in w if 0 < i < len(p) - 1] + [len(p) - 1]; lim = limit(t); rondo = 64 if t.get('junction') in ('roundabout', 'circular') else 0; poprz = None      # do sklejania narysowanych kawałków tej samej drogi
        for a, b in zip(ciecia, ciecia[1:]):
            q = p[a:b + 1]
            moja = gran(*srodek(q))
            if not moja:
                if poprz: pokaz(*poprz); poprz = None
                if not nowe or obok(*srodek(q)) or not any(gran(*u) for u in p): continue
            d = sum(dl(u, v) for u, v in zip(q, q[1:]))
            if r[0] == 'a': kod = r[1] | (128 if r[2] else 0); rys = f'p{lim}' + ('>' if ow else '')
            else:
                P = probki(q); L = [las(*u) for u in P]; wL = sum(1 for u in L if u & 1) / len(L)
                if sum(1 for u in L if u & 4) / len(L) > .5: continue      # ogródki działkowe
                g = 0
                for u, v in zip(q, q[1:]):
                    e = dl(u, v)
                    if e: kx, ky = (v[0] - u[0]) * KX / e, (v[1] - u[1]) * KY / e; g += sum(1 for s in probki([u, v]) if B.blisko(*s, kx, ky, blisko))
                stan = 'zakaz' if z or sum(1 for u in L if u & 2) / len(L) > .5 else 'wolno' if g / len(P) >= udz else 'zakaz' if wL >= lesna and t['highway'] == 'track' else 'niepewna'
                rys = f'{stan}-{r[1]}'; kod = None if stan == 'zakaz' else (4 if stan == 'wolno' else 5) | (8 if r[1] == 'z' else 0)
            if moja: suma[rys.split('-')[0] if rys[0] != 'p' else f'asfalt{kod & 7}'] += d / 1000
            if not moja: pass
            elif poprz and poprz[0] == rys: poprz = (rys, poprz[1] + q[1:])
            else:
                if poprz: pokaz(*poprz)
                poprz = (rys, q)
            if kod is None: continue
            u = uprosc(q, 2); KA.append(kl[a] & (1 << 52) - 1 if a in (0, len(p) - 1) else kl[a]); KB.append(kl[b]); FL.append(kod | (16 if ow else 0) | rondo); OF.append(G.tell()); G.write(array.array('i', [c for v in u for c in v]).tobytes()); ne += 1
            h, w = [min([float(x[1]) for x in [re.match(r'(\d+(?:[.,]\d+)?)', t[c].replace(',', '.')) for c in cc if c in t] if x] or [0]) for cc in (('maxheight', 'maxheight:physical'), ('maxwidth',))]
            if 1.5 < h < 4.2 or 1.2 < w < 3.6: wym.append((ne - 1, round(d / 2, 1), h if 1.5 < h < 4.2 else 0, w if 1.2 < w < 3.6 else 0))
        if poprz: pokaz(*poprz)
    OF.append(G.tell()); G.close(); np.savez(f'{ROB}/{k}.npz', a=np.frombuffer(KA, np.int64), b=np.frombuffer(KB, np.int64), f=np.frombuffer(FL, np.uint8), o=np.frombuffer(OF, np.uint32)); json.dump(wym, open(f'{ROB}/{k}.wym', 'w'))
    o = f'{WY}/{k}'; os.makedirs(o, exist_ok=True); [os.remove(f) for f in glob.glob(o + '/*') if re.fullmatch(r'(\d+_\d+|wolno|dzialki)\.json', os.path.basename(f))]
    obj = lambda d: '{' + ','.join(f'{js(a)}:[{",".join(l)}]' for a, l in d.items()) + '}'
    for n, d in kaf.items():
        g = {a: l for a, l in d.items() if a[0] != 'p'}; pp = {a[1:]: l for a, l in d.items() if a[0] == 'p'}
        open(f'{o}/{n}.json', 'w').write(obj(g)[:-1] + (',' if g and pp else '') + (f'"p":{obj(pp)}' if pp else '') + '}')
    open(o + '/wolno.json', 'w').write(obj(wolno)); open(o + '/dzialki.json', 'w').write(js([[przyrosty(uprosc(r, 3)) for r in p] for p in dz if gran(*p[0][0])]))
    log(k, {a: round(c) for a, c in sorted(suma.items())}, 'kafelki', len(kaf), 'krawedzie', ne)

def siec(ROB, WY, W):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    Z = {k: np.load(f'{ROB}/{k}.npz') for k in W}; od = {}; A = []; B = []; F = []; n = 0
    for k in W: od[k] = n; A.append(Z[k]['a']); B.append(Z[k]['b']); F.append(Z[k]['f']); n += len(A[-1])
    A, B, F = map(np.concatenate, (A, B, F)); N, iv = np.unique(np.concatenate([A, B]), return_inverse=True); a, b = iv[:n], iv[n:]
    # przy przebudowie jednego województwa: kawałki połączone tylko przez sąsiada (STARE=katalogi sąsiadów) też należą do sieci
    stare = {q for w in os.environ.get('STARE', '').split(',') if w for q in wezlyB(w + '/siec.bin')}; most = np.array([i for i, q in enumerate(zip(((N >> 26) & (M26 - 1)).tolist(), (N & (M26 - 1)).tolist())) if q in stare] if stare else [], np.int64)
    def czesc(m):
        A2, B2 = np.concatenate([a[m], most[:-1]]), np.concatenate([b[m], most[1:]])
        _, c = connected_components(coo_matrix((np.ones(len(A2), np.int8), (A2, B2)), (len(N), len(N))), False); ile = np.bincount(c[a[m]]); return (c[a] == ile.argmax()) & m
    # zostaje tylko sieć połączona w całość; osobno sprawdzam, co jest dostępne bez dróg niepewnych
    cala = czesc(np.ones(n, bool)); pewna = czesc((F & 7) != 5); F = F | np.where(pewna, 32, 0).astype(np.uint8); log('w sieci', int(cala.sum()), 'z', n, 'bez niepewnych', int(pewna.sum()))
    NX, NY = (N >> 26) & (M26 - 1), N & (M26 - 1); idx = {}; uz = {}; nr = {}
    for k in W:
        i = np.arange(od[k], od[k] + len(Z[k]['a']))[cala[od[k]:od[k] + len(Z[k]['a'])]]; u = np.unique(np.concatenate([a[i], b[i]])); u = u[np.lexsort((NY[u], NX[u] // 2000))]
        nr[k] = np.full(len(N), -1, np.int32); nr[k][u] = np.arange(len(u)); uz[k] = u; idx[k] = i[np.argsort(nr[k][a[i]], kind='stable')]
    for k in W:
        bb = bytearray(); o = f'{WY}/{k}'
        def v(x):
            while x > 127: bb.append(x & 127 | 128); x >>= 7
            bb.append(x)
        zz = lambda x: v(-x * 2 - 1 if x < 0 else x * 2)
        v(len(uz[k])); v(len(idx[k])); x = y = 0
        for q, w in zip(NX[uz[k]].tolist(), NY[uz[k]].tolist()): zz(q - x); zz(w - y); x, y = q, w
        pa = 0; gdzie = {}; g = np.memmap(f'{ROB}/{k}.geo', np.int32, 'r'); of = Z[k]['o'] // 4
        for j, (i, na, nb, f) in enumerate(zip((idx[k] - od[k]).tolist(), nr[k][a[idx[k]]].tolist(), nr[k][b[idx[k]]].tolist(), F[idx[k]].tolist())):
            p = g[of[i]:of[i + 1]].tolist(); gdzie[i] = j; v(na - pa); pa = na; zz(nb - na); bb.append(f); v(len(p) // 2 - 2); x, y = p[:2]
            for q in range(2, len(p) - 2, 2): zz(p[q] - x); zz(p[q + 1] - y); x, y = p[q], p[q + 1]
        open(o + '/siec.bin', 'wb').write(bb); open(o + '/wymiary.json', 'w').write(js([[gdzie[q[0]], *q[1:]] for q in json.load(open(f'{ROB}/{k}.wym')) if q[0] in gdzie]))
        # węzły na granicy, w tej samej kolejności po obu stronach: po nich apka skleja sieci
        gr = {}
        for q in W:
            if q != k:
                m = np.flatnonzero((nr[k] >= 0) & (nr[q] >= 0))
                if len(m): gr[q] = nr[k][m].tolist()
        open(o + '/granica.json', 'w').write(js(gr)); log(k, 'siec MB', round(len(bb) / 1e6, 2), 'wezly', len(uz[k]), 'odcinki', len(idx[k]), 'granica', {q: len(l) for q, l in gr.items()})
    json.dump({k: sorted(os.path.basename(f)[:-5] for f in glob.glob(f'{WY}/{k}/*_*.json') if not os.path.basename(f).startswith('a_')) for k in W if os.path.isdir(f'{WY}/{k}')}, open(f'{WY}/spis.json', 'w'), separators=(',', ':'))

def wezlyB(f):
    """współrzędne węzłów z siec.bin"""
    b = open(f, 'rb').read(); i = 0; o = []; x = y = 0
    def v():
        nonlocal i
        r = 0; s = 0
        while True:
            c = b[i]; i += 1; r |= (c & 127) << s; s += 7
            if c < 128: return r
    z = lambda q: -(q + 1) // 2 if q % 2 else q // 2
    n = v(); v()
    for _ in range(n): x += z(v()); y += z(v()); o.append((x, y))
    return o
def doklej(WY, SPIS, nowe):
    """wspólne węzły nowych województw ze starymi, zapisane tylko u nowych: {stare: {tu: [węzły nowego], tam: [węzły starego]}}"""
    wsz = sorted(os.path.basename(os.path.dirname(f)) for f in glob.glob(WY + '/*/siec.bin')); W = {k: wezlyB(f'{WY}/{k}/siec.bin') for k in wsz}; gdzie = {}
    for k in wsz:
        c = collections.Counter(W[k]); gdzie[k] = {p: i for i, p in enumerate(W[k]) if c[p] == 1}      # dwa węzły w jednym punkcie to wiadukt: nie zgaduję
    for k in nowe:
        f = f'{WY}/{k}/granica.json'; g = {a: b for a, b in json.load(open(f)).items() if a in nowe}
        for q in wsz:
            if q in nowe: continue
            w = [(i, gdzie[q][p]) for p, i in gdzie[k].items() if p in gdzie[q]]
            if w: g[q] = {'tu': [a for a, _ in w], 'tam': [b for _, b in w]}
        open(f, 'w').write(js(g)); log(k, {a: len(b if isinstance(b, list) else b['tu']) for a, b in g.items()})
    json.dump({k: sorted(os.path.basename(f)[:-5] for f in glob.glob(f'{WY}/{k}/*_*.json') if not os.path.basename(f).startswith('a_')) for k in wsz}, open(SPIS, 'w'), separators=(',', ':'))

if __name__ == '__main__':
    c, *a = sys.argv[1:]; os.makedirs(a[1] if c not in ('siec', 'doklej') else a[0], exist_ok=True)
    if c == 'wezly': wezly(a[0], a[1], [q.split('=') for q in a[2:]])
    elif c == 'drogi': drogi(*a[:3], *a[3].split('='))
    elif c == 'siec': siec(a[0], a[1], a[2:])
    elif c == 'doklej': doklej(a[0], a[1], a[2:])
