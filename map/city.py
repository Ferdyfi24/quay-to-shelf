"""Second step: from the raw road graph to the data file the game loads (js/city/data.js), at 1:5."""
import json, math, collections, base64
import numpy as np, networkx as nx
from shapely.geometry import LineString, Polygon, Point, box, MultiPolygon
from shapely.ops import polygonize, unary_union, linemerge
from skimage.morphology import skeletonize, disk
from skimage.draw import line as ln, polygon as pgon
from scipy import ndimage as ndi
K = 5.0; X0, X1, Z0, Z1 = -3750, 3650, -4350, 5350
D = json.load(open('map/osm.json')); N = D['names']; F = D['feats']; g0 = json.load(open('map/graph0.json')); L = lambda p: sum(math.dist(a, b) for a, b in zip(p, p[1:]))
DROP = {194, 42, 171, 45, 123, 199, 200, 94, 95, 301}
G = nx.MultiGraph(); pos = {i: tuple(p) for i, p in enumerate(g0['nodes'])}
clip = box(X0, Z0, X1, Z1); extra = len(pos)
for i, e in enumerate(g0['edges']):
    if i in DROP or L(e['p']) < 1: continue
    s = LineString(e['p']).intersection(clip)
    if s.is_empty or s.geom_type != 'LineString':
        if s.geom_type == 'MultiLineString': s = max(s.geoms, key=lambda q: q.length)
        else: continue
    p = [tuple(q) for q in s.coords]; a, b = e['a'], e['b']
    if math.dist(p[0], pos[a]) > 2: a = extra; pos[a] = p[0]; extra += 1
    if math.dist(p[-1], pos[b]) > 2: b = extra; pos[b] = p[-1]; extra += 1
    G.add_edge(a, b, p=p, c=e['c'], n=e['n'])
edge_of = lambda q: q[0] < X0 + 5 or q[0] > X1 - 5 or q[1] < Z0 + 5 or q[1] > Z1 - 5
def orient(p, a): return p if math.dist(p[0], pos[a]) <= math.dist(p[-1], pos[a]) else p[::-1]
def join():
    for n in list(G.nodes):
        if n in G and G.degree(n) == 2 and G.number_of_edges(n, n) == 0:
            (a, b, k1, d1), (c, e, k2, d2) = list(G.edges(n, keys=True, data=True))
            if b == n or e == n: continue
            p = orient(d1['p'], n)[::-1] + orient(d2['p'], n)[1:]; q = d1 if (d1['c'], -L(d1['p'])) <= (d2['c'], -L(d2['p'])) else d2; G.remove_node(n); G.add_edge(b, e, p=p, c=q['c'], n=q['n'] or d1['n'] or d2['n'])
def prune(m):
    go = True
    while go:
        go = False
        for n in [n for n in G.nodes if G.degree(n) == 1]:
            if n not in G or edge_of(pos[n]): continue
            if L(list(G.edges(n, data=True))[0][2]['p']) < m: G.remove_node(n); go = True
def merge(R):                                                              # pull junctions that nearly touch into one
    go = True
    while go:
        go = False
        for a, b, k, d in sorted(G.edges(keys=True, data=True), key=lambda e: L(e[3]['p'])):
            if a == b or L(d['p']) >= R or edge_of(pos[a]) or edge_of(pos[b]): continue
            wa, wb = G.degree(a), G.degree(b); c = ((pos[a][0] * wa + pos[b][0] * wb) / (wa + wb), (pos[a][1] * wa + pos[b][1] * wb) / (wa + wb)); G.remove_edge(a, b, k); olda, oldb = pos[a], pos[b]
            for u, v, kk, dd in list(G.edges(b, keys=True, data=True)): o = v if u == b else u; p = orient(dd['p'], b); G.remove_edge(u, v, kk); (o != a and o != b) and G.add_edge(a, o, p=[c] + p[1:], c=dd['c'], n=dd['n'])
            for u, v, kk, dd in list(G.edges(a, keys=True, data=True)): p = orient(dd['p'], a); p[0] = c; dd['p'] = p
            pos[a] = c; G.remove_node(b) if b in G else None; go = True; break
def blocks(Amin):                                                          # too small a block between streets: drop its least important side
    while True:
        E = list(G.edges(keys=True, data=True)); faces = [f for f in polygonize([LineString(d['p']) for *_, d in E if L(d['p']) > 1]) if f.area < Amin]
        if not faces: return
        f = min(faces, key=lambda q: q.area); r = f.exterior.buffer(6); cand = [(d['c'], L(d['p']), a, b, k) for a, b, k, d in E if r.contains(LineString(d['p']))]
        if not cand: return
        c, l, a, b, k = max(cand); 
        if c < 4: c, l, a, b, k = max(cand, key=lambda t: (t[0], -t[1]))
        G.remove_edge(a, b, k)
def clean(): G.remove_nodes_from([n for n in list(G.nodes) if G.degree(n) == 0])
merge(150); clean(); prune(260); join(); blocks(170000); clean(); prune(300); join(); merge(190); clean(); join(); blocks(170000); prune(300); join(); clean()
C = max(nx.connected_components(G), key=len); G = G.subgraph(C).copy()
def smooth(p):                                                             # soften the corners a little, keep the ends
    s = LineString(p).simplify(9); p = list(s.coords)
    for _ in range(2):
        if len(p) < 3: break
        q = [p[0]]
        for i, (a, b) in enumerate(zip(p, p[1:])):
            if i > 0: q.append((a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25))
            if i < len(p) - 2: q.append((a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75))
        q.append(p[-1]); p = q
    return list(LineString(p).simplify(2.2).coords)
ix = {n: i for i, n in enumerate(G.nodes)}; nodes = [[round(pos[n][0] / K, 1), round(pos[n][1] / K, 1)] for n in G.nodes]; edges = []
for a, b, d in G.edges(data=True): p = orient(d['p'], a); p = smooth([pos[a]] + list(p[1:-1]) + [pos[b]]); edges.append([ix[a], ix[b], d['c'], (d['n'] or '').replace('Jalan ', ''), [round(v / K, 1) for q in p[1:-1] for v in q]])
print('nodes', len(nodes), 'edges', len(edges), 'km in game', round(sum(L(d['p']) for *_, d in G.edges(data=True)) / K / 1000, 1), collections.Counter(e[2] for e in edges))
# ---- elevated toll roads: centre lines the same way, then snapped onto the street below ------------
P = 8.0; W, H = int((X1 - X0) / P), int((Z1 - Z0) / P); m = np.zeros((H, W), bool)
for k, a, nm, pts in F:
    if k == 1 and not a & 64:
        for p, q in zip(pts, pts[1:]):
            rr, cc = ln(*(int(round(v)) for v in ((p[1] - Z0) / P, (p[0] - X0) / P, (q[1] - Z0) / P, (q[0] - X0) / P))); ok = (rr >= 0) & (rr < H) & (cc >= 0) & (cc < W); m[rr[ok], cc[ok]] = True
m = ndi.binary_dilation(m, structure=disk(5)); lab, nl = ndi.label(~m); sz = np.bincount(lab.ravel()); m |= (sz[lab] < 1500) & (lab > 0); sk = skeletonize(m); ys, xs = np.nonzero(sk); S = set(zip(ys.tolist(), xs.tolist())); segs = []
for y, x in S:
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        if (y + dy, x + dx) in S and not (dy and dx and ((y, x + dx) in S or (y + dy, x) in S)): segs.append(LineString([(X0 + (x + .5) * P, Z0 + (y + .5) * P), (X0 + (x + dx + .5) * P, Z0 + (y + dy + .5) * P)]))
ml = linemerge(unary_union(segs)); lines = [l for l in (ml.geoms if ml.geom_type == 'MultiLineString' else [ml]) if l.length > 420]; big = unary_union([LineString(d['p']) for *_, d in G.edges(data=True) if d['c'] <= 4]); tolls = []
for l in lines:
    q = []
    for s in np.arange(0, l.length, 40): p = l.interpolate(s); b = big.interpolate(big.project(p)) if big.geom_type == 'LineString' else min((g_.interpolate(g_.project(p)) for g_ in big.geoms), key=p.distance); q.append((b.x, b.y) if p.distance(b) < 75 else (p.x, p.y))
    q = np.array(q + [l.coords[-1]]); 
    for _ in range(3): q[1:-1] = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4
    tolls.append([round(v / K, 1) for a in LineString(q).simplify(4).coords for v in a])
def soft(t, n):
    a = np.array(list(LineString(list(zip(t[::2], t[1::2]))).segmentize(9).coords))
    for _ in range(n): a[1:-1] = (a[:-2] + a[1:-1] * 2 + a[2:]) / 4
    return [round(float(v), 1) for p in LineString(a).simplify(.35).coords for v in p]
main = max(tolls, key=len); tolls = [soft(t, 14) for t in tolls]; west = min(tolls, key=lambda t: t[0]); west = west if west[0] < west[-2] else [v for i in range(len(west) - 2, -1, -2) for v in west[i:i + 2]]; tolls = [t for t in tolls if t[0] != west[0] and t[-2] != west[0]]; m_ = LineString(list(zip(*[iter(max(tolls, key=len))] * 2))); q_ = m_.interpolate(m_.project(Point(84, -20))); tolls.append(soft(west + [38, -84, 62, -66, round(q_.x, 1), round(q_.y, 1)], 10))
print('toll lines', [round(L(list(zip(t[::2], t[1::2])))) for t in tolls])
# ---- land and water ---------------------------------------------------------------------------------
B = box(X0 - 1200, Z0 - 900, X1 + 1200, Z1 + 1200); coast = [LineString(p) for k, a, n, p in F if k == 10 and len(p) > 1]; faces = list(polygonize(unary_union([c.intersection(B) for c in coast] + [B.exterior]))); sea = [f for f in faces if any(f.contains(Point(q)) for q in ((0, -4600), (-3300, -3600), (-1000, -4900), (1850, -4250), (-680, -3900), (-250, -3900), (200, -3900)))]
for f in faces: print('  face', round(f.area / 1e6, 2), [round(v) for v in f.representative_point().coords[0]], f in sea)
wat = [Polygon(p) for k, a, n, p in F if k == 11 and len(p) > 3]; wat = [w.buffer(0) for w in wat if w.is_valid or True]; wat = [w for w in wat if w.area > 14000]; riv = [LineString(p).buffer(24 if k == 12 else 18, cap_style=2) for k, a, n, p in F if k in (12, 13) and len(p) > 1 and LineString(p).length > 250]
roads = unary_union([LineString(d['p']).buffer({2: 86, 3: 60, 4: 60}.get(d['c'], 32)) for *_, d in G.edges(data=True)]); sea_u = unary_union(sea); lake = unary_union(wat).difference(sea_u); river = unary_union(riv).difference(sea_u)
inside = box(X0 - 60, Z0 - 900, X1 + 60, Z1 + 60); lake = lake.intersection(inside).buffer(-6).buffer(6).difference(roads.buffer(16)); river = river.intersection(inside).difference(roads.buffer(-14) if False else Point(0, 0).buffer(1)); river = river.difference(lake.buffer(4))
# streets stay on solid ground: a canal under or along a street gives way to it, and slivers left over are filled in
deck = [LineString(d['p']).buffer({2: 92, 3: 67, 4: 67}.get(d['c'], 40)) for *_, d in G.edges(data=True)] + [LineString([(x * K, z * K) for x, z in q]).buffer(45) for q in ([(211, -606), (212, -640), (212, -676), (212, -742), (330, -742), (330, -676), (212, -676)], [(212, -742), (110, -742), (110, -676), (212, -676)])]
deck.append(box(64 * K, -828 * K, 334 * K, -620 * K).intersection(B.difference(sea_u).buffer(60).buffer(-60)) if False else box(70 * K, -815 * K, 326 * K, -622 * K)); deck = unary_union(deck); river = river.difference(deck).buffer(-9).buffer(9).difference(deck); lake = lake.difference(deck); sea_u = sea_u.difference(deck.buffer(4))
def polys(g_, tol, amin): return [q.simplify(tol) for q in (g_.geoms if g_.geom_type in ('MultiPolygon', 'GeometryCollection') else [g_]) if q.geom_type == 'Polygon' and q.area > amin]
land = B.difference(sea_u); land = land.difference(lake).difference(river.buffer(.1)); lp = polys(land, 5, 30000); out = [[[round(v / K, 1) for q in list(r.coords)[:-1] for v in q] for r in [p.exterior, *p.interiors] if Polygon(r).area > 4000] for p in lp]; print('land pieces', len(out), 'points', sum(len(r) // 2 for p in out for r in p))
# ---- what stands where ------------------------------------------------------------------------------
C2 = 40.0; w, h = int((X1 - X0 + 800) / C2), int((Z1 - Z0 + 800) / C2); zone = np.zeros((h, w), np.uint8); zx, zz = X0 - 400, Z0 - 400; CODE = {23: 1, 21: 2, 22: 3, 20: 4, 26: 5, 16: 5, 25: 7, 24: 7, 17: 5, 11: 6}
for want in (23, 24, 20, 21, 22, 26, 25, 16, 17):
    for k, a, nm, p in F:
        if k == want and len(p) > 2: q = np.array(p); rr, cc = pgon((q[:, 1] - zz) / C2 - .5, (q[:, 0] - zx) / C2 - .5, (h, w)); zone[rr, cc] = CODE[k]
for poly, code in ((sea_u, 9), (lake, 6)):
    for q in (poly.geoms if hasattr(poly, 'geoms') else [poly]): 
        if q.geom_type == 'Polygon': e = np.array(q.exterior.coords); rr, cc = pgon((e[:, 1] - zz) / C2 - .5, (e[:, 0] - zx) / C2 - .5, (h, w)); zone[rr, cc] = code
yy, xx = np.mgrid[0:h, 0:w]; cz = zz + (yy + .5) * C2; cx = zx + (xx + .5) * C2; port = (cz < -3090) & (cx > -1750) & (cx < 3300) & (zone != 9) & (zone != 6); zone[port] = 8; print('zones', collections.Counter(zone.ravel().tolist()))
rail = [[round(v / K, 1) for q in LineString(p).intersection(clip).simplify(6).coords for v in q] for k, a, n, p in F if k == 14 and len(p) > 1 and LineString(p).intersection(clip).geom_type == 'LineString' and LineString(p).intersection(clip).length > 200]
names = sorted({e[3] for e in edges}); [e.__setitem__(3, names.index(e[3])) for e in edges]
js = '// Roads, shore, lakes and land use of Tanjung Priok, Sunter and Kelapa Gading at 1:5, in metres.\n// Built by map/roads.py and map/city.py from OpenStreetMap data, (c) OpenStreetMap contributors, ODbL.\n' + '\n'.join(f'export const {k} = {json.dumps(v, ensure_ascii=False, separators=(",", ":"))};' for k, v in {'BOX': [X0 / K, Z0 / K, X1 / K, Z1 / K], 'NAMES': names, 'NODES': nodes, 'EDGES': edges, 'TOLLS': tolls, 'LAND': out, 'RAIL': rail, 'ZONE': {'x': zx / K, 'z': zz / K, 's': C2 / K, 'w': w, 'h': h, 'd': ''.join(str(v) for v in zone.ravel())}}.items()) + '\n'
open('site/js/city/data.js', 'w').write(js); print(len(js) // 1024, 'KB')
json.dump({'nodes': [[a * K, b * K] for a, b in nodes], 'edges': [{'c': e[2], 'p': [[nodes[e[0]][0] * K, nodes[e[0]][1] * K]] + [[e[4][i] * K, e[4][i + 1] * K] for i in range(0, len(e[4]), 2)] + [[nodes[e[1]][0] * K, nodes[e[1]][1] * K]]} for e in edges]}, open('/tmp/g1.json', 'w'))
