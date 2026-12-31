#!/usr/bin/env python3
"""punkty.json: miejsca na ognisko i kamery na swiatlach; punkty.py ogniska.json radary-osm.json d3 punkty.json
ogniska.json: Overpass, leisure=firepit oraz miejsca piknikowe i wiaty z fireplace=yes (out center tags)
radary-osm.json: ten sam plik co dla radary.py; kamery to relacje enforcement=traffic_signals"""
import sys, os, json, math, collections
OG, RA, D3, WY = sys.argv[1:5]
# nazwy z list CANARD (skrzyzowania i przejazdy); bez wpisu tutaj kamera jest znana tylko z OpenStreetMap
S, P = 'Kamera na światłach', 'Kamera na przejeździe kolejowym'
ZNANE = [(P, 'Wrocław, ul. Szczecińska', 51.12346, 16.9326), (P, 'Wrocław, ul. Średzka', 51.14648, 16.86159), (S, 'Wrocław, Na Ostatnim Groszu i Bystrzycka', 51.11971, 16.97207),
 (S, 'Bolesławiec, Asnyka i al. Tysiąclecia', 51.26153, 15.57582), (S, 'Polkowice, DK3 i Kopalniana', 51.49676, 16.06698), (S, 'Jelenia Góra, al. Jana Pawła II i Grunwaldzka', 50.90848, 15.73609),
 (S, 'Świdnica, Esperantystów i Łączna', 50.85385, 16.49858), (S, 'Piła, DK10 i DK11', 53.15016, 16.78963), (S, 'Komorniki, Poznańska i Gottlieba', 52.34568, 16.82797), (S, 'Poznań, rondo Kaponiera', 52.40778, 16.91251),
 (S, 'Nekla, DK92 i Dworcowa', 52.368125, 17.41292), (S, 'Wolsztyn, DK32 i Powstańców Wielkopolskich', 52.114183, 16.12655), (S, 'Kościelna Wieś, DK12 i Ostrowska', 51.784052, 18.010743),
 (P, 'Wymysłowo, DK15', 52.55817, 17.76483), (P, 'Łąkociny, DK36', 51.65785, 17.663323), (P, 'Piaski, DK11', 51.23273, 18.064708), (P, 'Większyce, DK45', 50.343694, 18.092639), (S, 'Gorzów Wielkopolski, rondo Santockie', 52.73416, 15.2554),
 # śląskie, łódzkie, małopolskie: listy skrzyżowań z prasy (grudzień 2026), położenie z OpenStreetMap
 (S, 'Pyskowice, Mickiewicza i Toszecka', 50.39725, 18.61773), (S, 'Łaziska Górne, obwodnica i Cieszyńska', 50.13735, 18.8329), (S, 'Bielsko-Biała, rondo NSZZ Solidarność', 49.83936, 19.03811),
 (S, 'Mikołów, Cieszyńska i Gliwicka', 50.178, 18.89085), (S, 'Pszczyna, Męczenników Oświęcimskich i Górnośląska', 49.97648, 18.95858), (S, 'Zabrze, Bytomska i Religi', 50.30975, 18.78805),
 (S, 'Ruda Śląska, Czarnoleśna i 1 Maja', 50.28039, 18.85888), (S, 'Czeladź, Będzińska i Handlowa', 50.32214, 19.10245), (S, 'Wojkowice Kościelne, DK86 i Zawodzie', 50.41233, 19.20423),
 (S, 'Zgierz, Armii Krajowej i Długa', 51.85622, 19.40629), (S, 'Piotrków Trybunalski, Sikorskiego i Concordii', 51.40657, 19.65613), (S, 'Piotrków Trybunalski, Piłsudskiego i Armii Krajowej', 51.40605, 19.67675),
 (P, 'Radomsko, ul. Piłsudskiego', 51.06224, 19.43141), (S, 'Wieluń, Piłsudskiego i 18 Stycznia', 51.21795, 18.57388), (S, 'Łódź, Drewnowska i Włókniarzy', 51.78017, 19.42148),
 (S, 'Łódź, Jana Pawła II i Obywatelska', 51.73647, 19.44217), (S, 'Łódź, rondo Biłyka', 51.81574, 19.43447), (S, 'Łódź, rondo Inwalidów', 51.76073, 19.53692),
 (S, 'Olkusz, DK94 i Kazimierza Wielkiego', 50.27417, 19.5837), (S, 'Mikołajowice, DK94', 49.96929, 20.872), (S, 'Nowy Sącz, rondo Solidarności', 49.61743, 20.71486),
 (S, 'Kraków, rondo Dywizjonu 308', 50.067, 20.0048), (S, 'Kraków, Zakopiańska i Wadowicka', 50.02908, 19.93655), (S, 'Targowisko, DK94 i DW963', 49.97171, 20.29915),
 (P, 'Barwałd Dolny, DK52', 49.86514, 19.58314)]
dm = lambda a, b: math.hypot((a[0] - b[0]) * .7, (a[1] - b[1]) * 1.1132)
S5 = collections.defaultdict(list)
for w in (w for w in ('ds', 'op', 'lb', 'wk', 'sl', 'ld', 'mp') if os.path.exists(f'{D3}/{w}/miejsca.json')):
    m = json.load(open(f'{D3}/{w}/miejsca.json'))
    for k, n, g, x, y in m['d']:
        if m['k'][k] in ('m1', 'm2', 'm3'): S5[x // 5000, y // 5000].append((n, x, y, m['k'][k]))
def gdzie(x, y):
    l = [q for i in (-1, 0, 1) for j in (-1, 0, 1) for q in S5.get((x // 5000 + i, y // 5000 + j), ())]
    if not l or min(dm((x, y), q[1:3]) for q in l) > 3500: return None
    return min(l, key=lambda q: dm((x, y), q[1:3]) / {'m1': 3, 'm2': 1.6, 'm3': 1}[q[3]])[0]
d = []; nie = 0
for n, g, y, x in ZNANE: d.append([1, n, g, round(x * 1e5), round(y * 1e5)])
for e in json.load(open(RA)):
    if e[0] == 'r' and e[1] == 'traffic_signals':
        p = [tuple(q[2:4]) for q in e[3] if q[1] == 'n' and len(q) == 4]
        if p and gdzie(*p[0]) and all(dm(p[0], q[3:5]) > 400 for q in d): d.append([1, S, gdzie(*p[0]) + ', niepotwierdzona', *p[0]])
for e in json.load(open(OG))['elements']:
    t = e['tags']; c = e.get('center', e); x, y = round(c['lon'] * 1e5), round(c['lat'] * 1e5); g = gdzie(x, y)
    if t.get('access') in ('private', 'no', 'customers') or not g: nie += 1; continue
    if any(q[0] == 0 and abs(q[3] - x) < 60 and abs(q[4] - y) < 40 for q in d[-60:]): continue
    d.append([0, t.get('name', 'Miejsce na ognisko')[:60], g, x, y])
json.dump({'k': ['ognisko', 'swiatla'], 'd': d}, open(WY, 'w'), ensure_ascii=False, separators=(',', ':'))
print(collections.Counter(q[0] for q in d), 'pominiete', nie); print([q for q in d if q[0] == 1])
