#!/usr/bin/env python3
"""Drogi gminne i powiatowe bez utwardzonej nawierzchni z paczek BDOT10k (GML w zipie, także zagnieżdżonym): bdot.py lista.json KATALOG
lista.json: [[nazwa, adres], …]; nazwa zaczyna się od kodu województwa, np. ld_3624. Zapisuje KATALOG/nazwa.xz z liniami [zarządca, klasa, nawierzchnia, istnienie, numer, [x, y, …]] (współrzędne ×100000)."""
import re, sys, json, lzma, zipfile, io, os, shutil, collections, subprocess
from pyproj import Transformer
T = Transformer.from_crs(2180, 4326, always_xy=True); LISTA, WY = sys.argv[1:3]
GRUNT = {'grunt naturalny', 'żwir', 'tłuczeń', 'grunt stabilizowany', 'żużel', 'inny'}; KAT = {'gminna', 'powiatowa'}
def strumien(p, gl=0):
    z = zipfile.ZipFile(p)
    for x in z.namelist():
        if x.lower().endswith('.zip'):
            q = f'{p}_{gl}'
            with z.open(x) as a, open(q, 'wb') as o: shutil.copyfileobj(a, o, 1 << 20)
            yield from strumien(q, gl + 1); os.remove(q)
        elif 'SKDR' in x and x.lower().endswith(('.xml', '.gml')): yield z.open(x)
def drogi(f):
    buf = None
    for l in io.TextIOWrapper(f, encoding='utf-8'):
        if '<ot:OT_SKDR_L ' in l: buf = []
        if buf is not None: buf.append(l)
        if '</ot:OT_SKDR_L>' in l and buf is not None:
            t = ''.join(buf); buf = None
            g = lambda k: (re.search('<ot:' + k + '[^>]*>([^<]*)<', t) or [0, ''])[1]
            xy = [float(x) for q in re.findall(r'<gml:pos(?:List)?[^>]*>([^<]+)<', t) for x in q.split()]
            yield g('kategoriaZarzadzania'), g('klasaDrogi'), g('materialNawierzchni'), g('kategoriaIstnienia'), g('numerDrogi'), xy
for n, u in json.load(open(LISTA)):
    w = f'{WY}/{n}.xz'
    if os.path.exists(w): continue
    try:
        p = f'{WY}/{n}.zip'; c = collections.Counter(); ile = 0
        # strony urzędów często zrywają połączenie, więc pobieram kawałkami, od miejsca przerwania
        subprocess.run(f'for i in $(seq 40); do curl -sSfL -C - -A Mozilla/5.0 --connect-timeout 40 --speed-limit 500 --speed-time 40 -o {p} "{u}" && break; sleep 5; done', shell=True); zipfile.ZipFile(p).namelist()
        with lzma.open(w + '.t', 'wt', preset=6) as o:
            for s in strumien(p):
                for k, kl, m, i, nr, xy in drogi(s):
                    c[k, m] += 1
                    if k not in KAT or m not in GRUNT or len(xy) < 4: continue
                    # w GML pierwsza jest północ albo wschód, zależnie od paczki: rozstrzyga zasięg Polski w układzie 1992
                    a, b = xy[0::2], xy[1::2]; ln, la = T.transform(a, b)
                    if not (14 < ln[0] < 24.2 and 48.9 < la[0] < 54.9): ln, la = T.transform(b, a)
                    o.write(json.dumps([k, kl, m, i, nr, [v for q in zip(ln, la) for v in (round(q[0] * 1e5), round(q[1] * 1e5))]], ensure_ascii=False) + '\n'); ile += 1
        os.remove(p)
        if sum(c.values()): os.rename(w + '.t', w)
        else: os.remove(w + '.t')
        print(n, 'drogi', sum(c.values()), 'wzięte', ile, c.most_common(3) if ile < 20 else '', flush=True)
    except Exception as e: print(n, 'BLAD', repr(e)[:200], flush=True)
print('KONIEC', flush=True)
