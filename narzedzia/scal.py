#!/usr/bin/env python3
"""dokłada nowe województwa do radary.json, obszary.json i punkty.json w katalogu aplikacji; stare wpisy zostają bez zmian
scal.py APKA radary-nowe.json obszary-nowe.json punkty-nowe.json"""
import sys, json, math
A, RA, OB, PU = sys.argv[1:5]
dm = lambda a, b: math.hypot((a[0] - b[0]) * .7, (a[1] - b[1]) * 1.1132)
def konce(o):
    x = sum(o[1::2]); y = sum(o[2::2]); return (o[1], o[2]), (x, y)
def zapisz(n, d): open(f'{A}/{n}', 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
s, n = json.load(open(A + '/radary.json')), json.load(open(RA)); st = s['radary'][:]; so = [konce(o) for o in s['odcinki']]
r = [q for q in n['radary'] if q[3] is not None and not any(dm(q, z) < 100 for z in st)]; o = [q for q in n['odcinki'] if not any(dm(konce(q)[0], z[0]) < 300 and dm(konce(q)[1], z[1]) < 300 for z in so)]
s['radary'] += r; s['odcinki'] += o; zapisz('radary.json', s); print('radary', len(st), '+', len(r), 'odcinki', len(so), '+', len(o))
s, n = json.load(open(A + '/obszary.json')), json.load(open(OB)); ile = len(s)
n = [q for q in n if not any(q[:2] == z[:2] and dm(q[2][0], z[2][0]) < 3000 for z in s)]; zapisz('obszary.json', s + n); print('obszary', ile, '+', len(n))
s, n = json.load(open(A + '/punkty.json')), json.load(open(PU)); assert s['k'] == n['k']; st = s['d'][:]
n = [q for q in n['d'] if not any(q[0] == z[0] and dm(q[3:], z[3:]) < (400 if q[0] else 60) for z in st)]; s['d'] += n; zapisz('punkty.json', s); print('punkty', len(st), '+', len(n), 'w tym kamery', sum(q[0] for q in n))
