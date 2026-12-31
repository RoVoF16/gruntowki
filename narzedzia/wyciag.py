#!/usr/bin/env python3
"""Wyciąg z województwa do dalszych skryptów: wyciag.py wojewodztwo-latest.osm.pbf WYJSCIE/nazwa
Zapisuje nazwa-drogi.xz, nazwa-obszary.xz, nazwa-miejsca.xz i nazwa-adresy.xz (współrzędne ×100000, na drogach przyrosty). Plik z punktami leży w WYCIAG_TMP, bo /tmp bywa pamięcią."""
import osmium, sys, json, lzma, os
src, out = sys.argv[1:3]; F = osmium.filter; plik = os.path.join(os.environ.get('WYCIAG_TMP', '/tmp'), 'wyciag.idx')
DR = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'track', 'road', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'path', 'bridleway', 'pedestrian', 'busway'}
KD = ('highway', 'access', 'motor_vehicle', 'vehicle', 'motorcar', 'surface', 'tracktype', 'service', 'maxspeed', 'oneway', 'junction', 'ref', 'motorroad', 'maxheight', 'maxwidth', 'maxheight:physical', 'width', 'bridge', 'tunnel', 'smoothness', 'agricultural', 'forestry', 'name', 'layer', 'operator')
OBS = lambda t: t.get('landuse') in ('forest', 'allotments', 'military') or t.get('natural') == 'wood' or t.get('leisure') == 'nature_reserve' or t.get('boundary') in ('national_park', 'protected_area') or t.get('admin_level') == '4' and t.get('boundary') == 'administrative'
KO = ('landuse', 'natural', 'leisure', 'boundary', 'operator', 'name', 'access', 'protect_class', 'protection_title', 'admin_level')
KP = ('amenity', 'shop', 'tourism', 'historic', 'natural', 'place', 'leisure', 'man_made', 'name', 'addr:city', 'addr:place', 'addr:street', 'addr:housenumber', 'addr:suburb', 'ele', 'fuel:diesel', 'population', 'is_in', 'healthcare', 'emergency', 'craft', 'drinking_water', 'access', 'fee', 'castle_type', 'ruins', 'waterway', 'railway', 'information', 'brand', 'operator', 'camp_site', 'self_service', 'service:vehicle:tyres')
AM = {'fuel', 'restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'car_wash', 'parking', 'pharmacy', 'hospital', 'atm', 'bank', 'toilets', 'drinking_water', 'ice_cream', 'food_court', 'biergarten', 'place_of_worship', 'monastery', 'shelter'}
SH = {'supermarket', 'convenience', 'car_repair', 'tyres', 'car_parts', 'doityourself', 'hardware', 'bakery', 'butcher', 'greengrocer', 'general', 'kiosk', 'car', 'mall', 'department_store', 'trade', 'building_materials', 'motorcycle_repair', 'alcohol', 'beverages', 'deli', 'confectionery'}
def poi(t):
    return t.get('amenity') in AM or t.get('shop') in SH or 'tourism' in t or 'historic' in t or t.get('natural') in ('peak', 'spring', 'cave_entrance', 'rock', 'stone') or 'place' in t or t.get('man_made') in ('tower', 'water_well', 'spring_box') or t.get('waterway') == 'waterfall' or t.get('highway') == 'speed_camera' or t.get('craft') == 'car_repair' or t.get('amenity') == 'water_point'
D = lambda p: [v for i, (a, b) in enumerate(p) for v in ((a, b) if not i else (a - p[i - 1][0], b - p[i - 1][1]))]
f = {k: lzma.open(out + '-' + k + '.xz', 'wt', preset=3) for k in ('drogi', 'obszary', 'miejsca', 'adresy')}; n = {k: 0 for k in f}
def pisz(k, x): f[k].write(json.dumps(x, ensure_ascii=False, separators=(',', ':')) + '\n'); n[k] += 1
czl = set()
for o in osmium.FileProcessor(src, osmium.osm.RELATION):
    t = dict(o.tags)
    if t.get('type') in ('multipolygon', 'boundary') and OBS(t):
        m = [(q.ref, q.role) for q in o.members if q.type == 'w']; pisz('obszary', ['r', o.id, {a: t[a] for a in KO if a in t}, m]); czl.update(q[0] for q in m)
    elif t.get('type') == 'enforcement': pisz('miejsca', ['e', t, [(q.type, q.ref, q.role) for q in o.members]])
def czytaj():
    if os.path.exists(plik): os.remove(plik)
    return osmium.FileProcessor(src, osmium.osm.NODE | osmium.osm.WAY).with_locations('sparse_file_array,' + plik)
pkt = lambda o: [(round(q.lon * 1e5), round(q.lat * 1e5)) for q in o.nodes if q.location.valid()]
for o in czytaj().with_filter(F.EmptyTagFilter()):
    t = dict(o.tags)
    if o.is_node():
        x, y = round(o.lon * 1e5), round(o.lat * 1e5)
        if poi(t): pisz('miejsca', ['n', o.id, {a: t[a] for a in KP + ('highway', 'direction', 'maxspeed') if a in t}, x, y])
        if 'addr:housenumber' in t: pisz('adresy', [t.get('addr:city') or t.get('addr:place'), t.get('addr:street') or '', t['addr:housenumber'], x, y])
        continue
    if not o.is_way(): continue
    jest = o.id in czl; d = t.get('highway') in DR; ob = OBS(t); po = poi(t); ad = 'addr:housenumber' in t
    if not (d or ob or po or ad or jest): continue
    p = pkt(o)
    if len(p) < 2: continue
    if d: pisz('drogi', [{a: t[a] for a in KD if a in t}, D(p)])
    if ob or jest: pisz('obszary', ['w', o.id, {a: t[a] for a in KO if a in t}, D(p)])
    if po or ad:
        x = sum(q[0] for q in p[:-1] or p) // max(1, len(p) - 1); y = sum(q[1] for q in p[:-1] or p) // max(1, len(p) - 1)
        if po: pisz('miejsca', ['w', o.id, {a: t[a] for a in KP if a in t}, x, y])
        if ad: pisz('adresy', [t.get('addr:city') or t.get('addr:place'), t.get('addr:street') or '', t['addr:housenumber'], x, y])
# kawałki granic i lasów bez własnych znaczników
for o in czytaj().with_filter(F.EntityFilter(osmium.osm.WAY)):
    if o.id in czl and not len(o.tags):
        p = pkt(o)
        if len(p) > 1: pisz('obszary', ['w', o.id, {}, D(p)])
for q in f.values(): q.close()
os.remove(plik); print(out, n, flush=True)
