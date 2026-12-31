"""Builds the people on the street from MakeHuman's system assets (CC0): bodies, clothes, hair and skins.
Step 1 of 2: dresses and shapes the figures, paints one shared picture, writes raw arrays for pack.mjs.
Sources: https://github.com/makehumancommunity/makehuman (base mesh, targets, skeleton, weights) and the system assets.
usage: python3 build.py SRC ASSETS OUT"""
import sys, json, glob, os
import numpy as np, cv2
SRC, AS, OUT = sys.argv[1:4]
from numpy.linalg import norm

# ---- the bare body -----------------------------------------------------------------------------------------------
def obj(path):
    v, vt, F, g = [], [], {}, ''
    for l in open(path):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f': F.setdefault(g, []).append([[int(a) - 1 for a in q.split('/')[:2]] for q in p[1:]])
    return np.array(v), np.array(vt), F
V0, VT, GR = obj(f'{SRC}/base.obj')
def target(name):
    d = np.zeros_like(V0)
    for l in open(f'{SRC}/{name}.target'):
        p = l.split()
        if len(p) == 4 and p[0].isdigit(): d[int(p[0])] = [float(x) for x in p[1:]]
    return d
BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR']
PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15]
def owner(b):
    s = b[-2:] if b[-2:] in ('.L', '.R') else ''; n = b[:-2] if s else b; k = s[-1:]
    if n in ('root', 'pelvis', 'spine05'): return 'hips'
    if n in ('spine04', 'spine03'): return 'spine'
    if n in ('spine02', 'spine01', 'breast', 'clavicle', 'shoulder01'): return 'chest'
    if n.startswith('neck'): return 'neck'
    if n.startswith('upperarm'): return 'arm' + k
    if n.startswith('lowerarm'): return 'fore' + k
    if n.startswith(('wrist', 'finger', 'metacarpal')): return 'hand' + k
    if n.startswith('upperleg'): return 'leg' + k
    if n.startswith('lowerleg'): return 'shin' + k
    if n.startswith(('foot', 'toe')): return 'foot' + k
    return 'head'
W0 = np.zeros((len(V0), len(BONES)))
for b, L in json.load(open(f'{SRC}/default_weights.mhw'))['weights'].items():
    j = BONES.index(owner(b))
    for i, w in L: W0[i, j] += w
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-6)
SK = json.load(open(f'{SRC}/default.mhskel'))
def joint(V, name, end='head'): return V[SK['joints'][SK['bones'][name][end]]].mean(0)
JOINT = {'hips': 'root', 'spine': 'spine04', 'chest': 'spine02', 'neck': 'neck01', 'head': 'head', 'arm': 'upperarm01', 'fore': 'lowerarm01', 'hand': 'wrist', 'leg': 'upperleg01', 'shin': 'lowerleg01', 'foot': 'foot'}
def joints(V):
    out = []
    for b in BONES:
        k = b[:-1] if b[-1] in 'LR' and b[:-1] in JOINT else b; s = '.' + b[-1] if k != b else ''; out.append(joint(V, JOINT[k] + s))
    return np.array(out)
def stand(V): b = np.unique([a[0] for f in GR['body'] for a in f]); V = V.copy(); V[:, 1] -= V[b, 1].min(); return V      # soles on the ground
game = lambda P: np.stack([P[..., 2], P[..., 1], -P[..., 0]], -1)                        # their front is +z, ours is +x

# ---- things that are worn ----------------------------------------------------------------------------------------
def asset(kind, name):
    f = glob.glob(f'{AS}/proxies/{kind}/{name}/*.json')[0]; c = json.load(open(f)); F, i, T = c['faces'], 0, []
    while i < len(F):
        t = F[i]; n = 4 if t & 1 else 3; a = F[i + 1:i + 1 + n]; i += 1 + n + (1 if t & 2 else 0); u = F[i:i + n]; i += n if t & 8 else 0
        T.append(list(zip(a, u)))
    return dict(ref=np.array(c['ref_vIdxs']), w=np.array(c['weights']), off=np.array(c['offsets']), uv=np.array(c['uvs'][0]).reshape(-1, 2), faces=T, hide=np.array(c['metadata'].get('deleteVerts') or [0] * len(V0), bool), dir=os.path.dirname(f))
fit = lambda A, V: (V[A['ref']] * A['w'][..., None]).sum(1) + A['off']
skin = lambda A: (W0[A['ref']] * A['w'][..., None]).sum(1)
def tris(faces): return np.array([[f[0], f[i], f[i + 1]] for f in faces for i in range(1, len(f) - 1)])      # [n, 3, (vertex, uv)]
def pic(path, a=False): m = cv2.imread(path, cv2.IMREAD_UNCHANGED).astype(np.float32) / 255; m = m if m.ndim == 3 else np.repeat(m[..., None], 3, 2); return (m if m.shape[2] == 4 else np.dstack([m, np.ones(m.shape[:2], np.float32)])) if a else m[..., :3]

# where on the body each texel of a garment sits, so it can be painted in space
def placed(P, T, uv, n=512):
    M = np.zeros((n, n, 4), np.float32)
    for t in T:
        q = np.stack([uv[t[:, 1], 0] * n, (1 - uv[t[:, 1], 1]) * n], 1); p = P[t[:, 0]]; x0, y0 = np.floor(q.min(0)).astype(int) - 1; x1, y1 = np.ceil(q.max(0)).astype(int) + 1; x0, y0, x1, y1 = max(0, x0), max(0, y0), min(n - 1, x1), min(n - 1, y1)
        d = (q[1, 1] - q[2, 1]) * (q[0, 0] - q[2, 0]) + (q[2, 0] - q[1, 0]) * (q[0, 1] - q[2, 1])
        if abs(d) < 1e-9 or x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); a = ((q[1, 1] - q[2, 1]) * (X - q[2, 0]) + (q[2, 0] - q[1, 0]) * (Y - q[2, 1])) / d; b = ((q[2, 1] - q[0, 1]) * (X - q[2, 0]) + (q[0, 0] - q[2, 0]) * (Y - q[2, 1])) / d; c = 1 - a - b; k = (a > -.08) & (b > -.08) & (c > -.08)
        M[y0:y1 + 1, x0:x1 + 1][k] = np.concatenate([a[k, None] * p[0] + b[k, None] * p[1] + c[k, None] * p[2], np.ones((k.sum(), 1))], 1)
    return M
def grow(img, mask, n=10):                                                              # colour runs past the seams, so no line shows from afar
    m, out = mask.copy(), img.copy(); K = np.ones((3, 3), np.float32)
    for _ in range(n):
        s = cv2.filter2D(out * m[..., None], -1, K); c = cv2.filter2D(m.astype(np.float32), -1, K); new = (~m.astype(bool)) & (c > 0); out[new] = s[new] / c[new, None]; m = np.maximum(m, new.astype(m.dtype))
    return out
def relief(d):                                                                          # folds: the normal map lit from above and in front, plus the soft shade
    f = 1.
    for q in glob.glob(d + '/textures/*_normal.png'): n = pic(q)[..., ::-1] * 2 - 1; f = f * np.clip(.62 + .52 * (n[..., 2] * .55 + n[..., 1] * .62 + .1), .45, 1.35)[..., None]
    for q in glob.glob(d + '/textures/*_ao.png'): f = f * (.35 + .65 * pic(q))
    return f
def halves(T, P):                                                                       # shirt and trousers are separate shells: tell them apart by height
    n = len(P); L = np.arange(n)
    def r(i):
        while L[i] != i: L[i] = L[L[i]]; i = L[i]
        return i
    for t in T:
        a, b, c = (r(k) for k in t[:, 0]); m = min(a, b, c); L[a] = L[b] = L[c] = m
    root = np.array([r(i) for i in range(n)]); top = np.zeros(n, bool)
    for k in np.unique(root): q = root == k; top[q] = P[q, 1].mean() > .98
    return top

ATLAS = 2048; TILE = 512; PIC = np.zeros((ATLAS, ATLAS, 4), np.float32); NEXT = [0]; PLACE = {}
def tile(img, size=TILE):                                                               # put a picture into the shared one; returns corner and scale in 0..1
    global SUB
    img = cv2.resize(img, (size, size), interpolation=cv2.INTER_AREA) if img.shape[0] != size else img; img = img if img.shape[2] == 4 else np.dstack([img, np.ones(img.shape[:2], np.float32)])
    if size == TILE: i = NEXT[0]; NEXT[0] += 1; x, y = i % 4 * TILE, i // 4 * TILE
    else:
        if not SUB: i = NEXT[0]; NEXT[0] += 1; SUB = [(i % 4 * TILE + a, i // 4 * TILE + b) for b in (0, 256) for a in (0, 256)]
        x, y = SUB.pop(0)
    PIC[y:y + size, x:x + size] = img; return np.array([x, y, size]) / ATLAS
SUB = []
TOP, LOW, SKIN, HAIR, KEEP = 1, 2, 0, 3, 4                                              # which colour of the wearer a part takes

def garment(name, V, paint=None, logo=False):
    A = asset('clothes', name); P = game(fit(A, V)) / 10; T = tris(A['faces']); key = (name, paint.__name__ if paint else ''); top = halves(T, P); top = top if top.any() and not top.all() else P[:, 1] > .955      # one piece: divided at the belt
    if key not in PLACE:
        img = pic(glob.glob(A['dir'] + '/textures/*_diffuse.png')[0]); M = placed(P, T, A['uv']); on = M[..., 3] > 0
        if logo:                                                                        # the project's own emblem on the chest goes
            q = on & (M[..., 0] > 0) & (M[..., 1] > .95); hot = cv2.cvtColor(img, cv2.COLOR_BGR2HSV); e = q & (hot[..., 0] < 42) & (hot[..., 1] > .28) & (hot[..., 2] > .22) & (np.abs(M[..., 2]) < .1); yc = np.median(M[e][:, 1]); m = (q & (((M[..., 1] - yc) / 1.02) ** 2 + M[..., 2] ** 2 < .118 ** 2)).astype(np.uint8); m = cv2.dilate(m, np.ones((5, 5))); img = cv2.inpaint((img * 255).astype(np.uint8), m, 9, cv2.INPAINT_TELEA).astype(np.float32) / 255; img = np.where(m[..., None] > 0, cv2.GaussianBlur(img, (0, 0), 9), img)
        tv = np.zeros(img.shape[:2], bool); tm = placed(np.stack([top.astype(float)] * 3, 1), T, A['uv']); tv = tm[..., 0] > .5; g = img @ np.array([.114, .587, .299], np.float32); f = np.ones_like(g)
        for q in (tv & on, ~tv & on):
            if q.any(): m = np.median(g[q]); f[q] = np.clip((g[q] / m) ** .8 * .6, 0, 1)
        img = np.repeat(f[..., None], 3, 2) * relief(A['dir']); img = np.clip(img, 0, 1)
        if paint: img = paint(img, M, tv)
        PLACE[key] = tile(grow(img, on.astype(np.uint8)))
    reg = np.where(top, TOP, LOW) if not paint else np.where(top, KEEP, LOW); return dict(P=P, W=skin(A), T=T, uv=A['uv'], at=PLACE[key], reg=reg, hide=A['hide'])
def worn(kind, name, V, reg, size=256, tint=None, seed=0):
    A = asset(kind, name); P = game(fit(A, V)) / 10; T = tris(A['faces']); key = (kind, name)
    if key not in PLACE:
        f = (glob.glob(A['dir'] + '/textures/*_diffuse.png') + glob.glob(A['dir'] + '/textures/*.png'))[0]; img = pic(f, True)
        if reg == HAIR: g = (img[..., :3] @ np.array([.114, .587, .299], np.float32)); m = np.median(g[img[..., 3] > .5]); img[..., :3] = np.clip((g / max(m, .02)) ** .7 * .5, 0, 1)[..., None]
        k = img[..., 3] > .4; img[..., :3] = grow(img[..., :3], k.astype(np.uint8), 14); PLACE[key] = tile(img, size)
    return dict(P=P, W=skin(A), T=T, uv=A['uv'], at=PLACE[key], reg=np.full(len(P), reg), hide=A['hide'])

def vest(img, M, top):                                                                  # hi-vis vest over a dark long-sleeved shirt, two silver bands and braces
    x, y, z = M[..., 0], M[..., 1], M[..., 2]; on = (M[..., 3] > 0) & top; body = on & (np.abs(z) < .19) & (y < 1.4); shade = img[..., :1] / .6; out = img.copy(); out[on] = (shade * np.array([.30, .22, .17]))[on]; out[body] = (shade * np.array([.05, .36, .98]))[body]
    band = body & ((np.abs(y - 1.06) < .026) | (np.abs(y - 1.2) < .026) | ((np.abs(np.abs(z) - .105) < .024) & (y > 1.06))); trim = body & ((np.abs(y - 1.06) < .036) | (np.abs(y - 1.2) < .036) | ((np.abs(np.abs(z) - .105) < .034) & (y > 1.06))); out[trim] = (shade * np.array([.12, .92, .86]))[trim]; out[band] = (shade * np.array([.86, .86, .84]))[band]; zip_ = body & (x > 0) & (np.abs(z) < .008); out[zip_] *= .45; return np.clip(out, 0, 1)

# ---- made here: headscarf, long skirt, helmets -------------------------------------------------------------------
def grid(P, U, W, reg, at, keep=None, flip=False):
    n, m = P.shape[:2]; I = lambda i, j: i * m + j; T = []
    for i in range(n - 1):
        for j in range(m - 1):
            if keep is not None and not keep[i, j]: continue
            a, b, c, d = I(i, j), I(i, j + 1), I(i + 1, j + 1), I(i + 1, j)
            for t in ((a, b, c), (a, c, d)): T.append([(k, k) for k in (t if not flip else t[::-1])])
    return dict(P=P.reshape(-1, 3), W=W.reshape(-1, len(BONES)), T=np.array(T), uv=U.reshape(-1, 2), at=at, reg=np.full(n * m, reg), hide=np.zeros(len(V0), bool))
def onehot(d, shape):
    W = np.zeros(shape + (len(BONES),))
    for b, w in d.items(): W[..., BONES.index(b)] = w
    return W
def cloth():
    if 'cloth' not in PLACE:
        r = np.random.default_rng(4); n = 256; y, x = np.mgrid[0:n, 0:n] / n; f = .6 + .07 * np.sin(x * 6.283 * 9 + np.sin(y * 6.283 * 2) * 1.4) + .035 * np.sin(x * 6.283 * 23 + 2) + .02 * r.standard_normal((n, n)); PLACE['cloth'] = tile(np.repeat(np.clip(f, 0, 1)[..., None], 3, 2).astype(np.float32), 256)
    return PLACE['cloth']
def scarf(V, J):
    B = game(V) / 10; body = np.unique([a[0] for f in GR['body'] for a in f]); B = B[body]; head = J[4]; top = B[:, 1].max(); low = J[2][1] + .035; n, m = 40, 65; th = np.linspace(-np.pi, np.pi, m); ys = np.linspace(0, 1, n) ** .92 * (low - top - .012) + top + .012; cx, cz = head[0] + .022, 0; q = B[(B[:, 1] > low - .05)]; a = np.arctan2(q[:, 2] - cz, q[:, 0] - cx); r = np.hypot(q[:, 0] - cx, q[:, 2] - cz); R = np.zeros((n, m)); arm = np.abs(q[:, 2]) < .19
    for i, y in enumerate(ys):
        for j, t in enumerate(th):
            k = (np.abs(q[:, 1] - y) < .014) & (np.abs(np.angle(np.exp(1j * (a - t)))) < .13) & arm; R[i, j] = r[k].max() if k.any() else 0
    for i in range(n):
        z = R[i] == 0
        if z.any() and (~z).any(): R[i, z] = np.interp(np.flatnonzero(z), np.flatnonzero(~z), R[i, ~z])
    c = np.clip((ys - (top - .1)) / .112, 0, 1); dome = np.sqrt(np.maximum(0, 1 - c ** 2)); R[ys > top - .1] = np.maximum(R[ys > top - .1], .02)
    for i in range(1, n): R[i] = np.maximum(R[i], R[i - 1] * (.985 if ys[i] < head[1] + .03 else .2))             # cloth hangs, it does not cling under the chin
    R = cv2.GaussianBlur(np.pad(R, ((0, 0), (8, 8)), 'wrap').astype(np.float32), (7, 7), 1.6)[:, 8:-8] + .012 + .014 * np.clip((head[1] - .06 - ys) / .1, 0, 1)[:, None]; R[0] = .012; R[1] = np.minimum(R[1], .055); f = (.0065 * np.sin(th * 7 + 1) + .003 * np.sin(th * 13)) * np.clip((head[1] - .07 - ys) / .14, 0, 1)[:, None]; R = R + f
    yc, h, w = head[1] + .033, .071, .8; TH, Y = np.repeat(th[None], n, 0), np.repeat(ys[:, None], m, 1); e = np.sqrt((TH / w) ** 2 + ((Y - yc) / h) ** 2); keep = np.ones((n - 1, m - 1), bool)
    for i in range(n - 1):
        for j in range(m - 1): keep[i, j] = e[i:i + 2, j:j + 2].min() > .8 and e[i:i + 2, j:j + 2].mean() > 1
    use = np.zeros((n, m), bool)
    for i, j in zip(*np.nonzero(keep)): use[i:i + 2, j:j + 2] = True
    rim = np.zeros((n, m), bool)
    for i, j in zip(*np.nonzero(~keep)): rim[i:i + 2, j:j + 2] = True
    rim &= use; k = 1 / np.maximum(e, 1e-3); TH = np.where(rim, TH * k, TH); Y = np.where(rim, yc + (Y - yc) * k, Y); fi = np.interp(Y.ravel(), ys[::-1], np.arange(n)[::-1]); fj = np.interp(TH.ravel(), th, np.arange(m)); R = cv2.remap(R.astype(np.float32), fj.reshape(n, m).astype(np.float32), fi.reshape(n, m).astype(np.float32), cv2.INTER_LINEAR); R = R - np.where(rim, .008, 0)
    P = np.stack([cx + R * np.cos(TH), Y, cz + R * np.sin(TH)], -1); s = np.clip((head[1] - Y) / .14, 0, 1)[..., None]; W = onehot({'head': 1}, (n, m)) * (1 - s) + onehot({'chest': 1}, (n, m)) * s; U = np.stack([TH / 6.283 + .5, np.repeat(np.linspace(0, 1, n)[:, None], m, 1)], -1) * .94 + .03; return grid(P, U, W, KEEP + 1, cloth(), keep, False)
def skirt(V, J, over):                                                                   # over: the tunic; the skirt starts just inside its hem
    n, m = 12, 33; th = np.linspace(-np.pi, np.pi, m); T = over['P'][over['reg'] == TOP]; hem = np.percentile(T[np.abs(T[:, 2]) < .2][:, 1], 2); y0, y1 = hem + .045, .07; q = T[(np.abs(T[:, 1] - hem) < .03) & (np.abs(T[:, 2]) < .24)]; mid = (q[:, 0].min() + q[:, 0].max()) / 2; ax, bz = (q[:, 0].max() - q[:, 0].min()) / 2 - .002, np.abs(q[:, 2]).max() - .002; ys = np.linspace(y0, y1, n); u = np.linspace(0, 1, n); a = ax * (.9 + .1 * np.minimum(1, u * 7)) + .06 * u ** .8; b = bz * (.9 + .1 * np.minimum(1, u * 7)) + .035 * u ** .8; f = 1 + .05 * np.sin(th * 8)[None] * u[:, None]; P = np.stack([mid + a[:, None] * np.cos(th) * f, np.repeat(ys[:, None], m, 1), b[:, None] * np.sin(th) * f], -1); W = np.zeros((n, m, len(BONES))); L = np.clip(.5 - np.sin(th) * .9, 0, 1)[None] ; k = np.clip((J[11][1] - ys) / .3, 0, 1)[:, None]; s = np.clip((J[12][1] + .1 - ys) / .34, 0, 1)[:, None] * .55
    W[..., 0] = 1 - k; W[..., 11] = k * (1 - s) * L; W[..., 14] = k * (1 - s) * (1 - L); W[..., 12] = k * s * L; W[..., 15] = k * s * (1 - L); U = np.stack([np.repeat((th[None] / 6.283 + .5), n, 0), np.repeat(u[:, None], m, 1)], -1) * .94 + .03; return grid(P, U, W, LOW, cloth(), None, False)
def hat(J, V, bike=False):
    B = game(V) / 10; top = B[np.unique([a[0] for f in GR['body'] for a in f]), 1].max(); c = np.array([J[4][0] + (.012 if not bike else .02), top - .09, 0]); n, m = (11, 29) if bike else (9, 29); th = np.linspace(-np.pi, np.pi, m); P = np.zeros((n, m, 3)); at = cloth(); at = np.array([at[0] + at[2] * .4, at[1] + at[2] * .4, at[2] * .02])
    for i in range(n):
        if bike: p = i / (n - 1) * 2.18; r, y = np.sin(p), np.cos(p); P[i] = c + np.stack([r * np.cos(th) * .137, np.full(m, y * .128 + .008), r * np.sin(th) * .118], -1)
        else:
            if i < n - 2: p = i / (n - 3) * 1.5; r, y = np.sin(p) ** .82, np.cos(p); P[i] = c + np.stack([r * np.cos(th) * .134, np.full(m, y * .116 + .004) + .006 * (np.abs(np.sin(th)) < .16) * (i > 0), r * np.sin(th) * .101], -1)
            else: k = i - (n - 3); g = np.clip(np.cos(th), 0, 1) ** 2; P[i] = c + np.stack([np.cos(th) * (.1355 + .0015 * k + .018 * k * g), np.full(m, .002 - .006 * k) - .004 * g * k, np.sin(th) * (.1025 + .0015 * k)], -1)
    keep = np.ones((n - 1, m - 1), bool)
    if bike:
        for i in range(n - 1):
            for j in range(m - 1): t = (th[j] + th[j + 1]) / 2; y = P[i:i + 2, j, 1].mean() - c[1]; keep[i, j] = not (abs(t) < 1.12 and -.062 < y < .052)
    return grid(P, np.zeros((n, m, 2)) + .5, onehot({'head': 1}, (n, m)), KEEP + 1, at, keep, False)
def visor(J, V):
    B = game(V) / 10; top = B[np.unique([a[0] for f in GR['body'] for a in f]), 1].max(); c = np.array([J[4][0] + .024, top - .092, 0]); th = np.linspace(-1.14, 1.14, 13); ys = np.linspace(.05, -.052, 5); P = np.zeros((5, 13, 3)); at = np.array([.0, .0, .0])
    for i, y in enumerate(ys): r = np.sqrt(max(0, 1 - (y / .132) ** 2)); P[i] = c + np.stack([r * np.cos(th) * .141, np.full(13, y + .008), r * np.sin(th) * .121], -1)
    return grid(P, np.zeros((5, 13, 2)), onehot({'head': 1}, (5, 13)), KEEP + 2, at, None, False)

# ---- the cast ----------------------------------------------------------------------------------------------------
MAN = stand(V0 + target('asian-male-young') + target('universal-male-young-averagemuscle-averageweight')); OLD = stand(V0 + (target('asian-male-young') + target('asian-male-old')) / 2); GIRL = stand(V0 + target('asian-female-young') + target('universal-female-young-averagemuscle-averageweight'))
CAST = [ # name, body, height, skin, garment, shoes, hair, brows, extras
    ('tee', MAN, 1.68, 'young_asian_male', ('male_casualsuit04', None, True), 'shoes02', 'short01', 'eyebrow001', ()), ('shirt', MAN, 1.71, 'young_asian_male', ('male_casualsuit01', None, False), 'shoes03', 'short04', 'eyebrow001', ()),
    ('elder', OLD, 1.64, 'middleage_asian_male', ('male_casualsuit03', None, False), 'shoes01', 'short02', 'eyebrow001', ()), ('worker', MAN, 1.69, 'middleage_asian_male', ('male_casualsuit02', vest, True), 'shoes01', None, 'eyebrow001', ('hat',)),
    ('rider', MAN, 1.68, 'young_asian_male', ('male_casualsuit05', None, False), 'shoes03', None, None, ('bike', 'visor')), ('girl', GIRL, 1.57, 'young_asian_female', ('female_casualsuit01', None, True), 'shoes02', 'ponytail01', 'eyebrow010', ()),
    ('hijab', GIRL, 1.55, 'young_asian_female', ('male_casualsuit02', None, True), 'shoes03', None, 'eyebrow010', ('scarf', 'skirt')), ('office', GIRL, 1.58, 'middleage_asian_female', ('female_elegantsuit01', None, False), 'shoes03', 'bob02', 'eyebrow010', ())]
EYE = asset('eyes', 'Low-Poly'); meta = []; blob = {}
for name, V, tall, skn, (suit, paint, logo), shoe, hair, brow, extra in CAST:
    G0 = game(V) / 10; body = np.unique([a[0] for f in GR['body'] for a in f]); foot = G0[body, 1].min(); J = game(joints(V)) / 10
    if skn not in PLACE: f = [q for q in glob.glob(f'{AS}/skins/{skn}/textures/*.png') + glob.glob(f'{AS}/skins/{skn}/*.png') if 'thumb' not in q][0]; PLACE[skn] = tile(pic(f))
    parts = [garment(suit, V, paint, logo), worn('clothes', shoe, V, KEEP)]
    if hair: parts.append(worn('hair', hair, V, HAIR))
    if brow: parts.append(worn('eyebrows', brow, V, HAIR, 256))
    if 'eye' not in PLACE: PLACE['eye'] = tile(pic(f'{SRC}/brown_eye.png'), 256)
    parts.append(dict(P=game(fit(EYE, V)) / 10, W=skin(EYE), T=tris(EYE['faces']), uv=EYE['uv'], at=PLACE['eye'], reg=np.full(len(EYE['ref']), KEEP), hide=EYE['hide']))
    q = parts[1]; q['T'] = q['T'][~(q['P'][q['T'][:, :, 0]][..., 1] > .098).any(1)]; q['hide'] = q['hide'] & (G0[:, 1] < .088)
    for e in extra: parts.append({'hat': lambda: hat(J, V), 'bike': lambda: hat(J, V, True), 'visor': lambda: visor(J, V), 'scarf': lambda: scarf(V, J), 'skirt': lambda: skirt(V, J, parts[0])}[e]())
    if 'skirt' in extra: q = parts[0]; low = np.array([(q['reg'][t[:, 0]] == LOW).all() for t in q['T']]); q['T'] = q['T'][~low]                                  # nothing under the skirt but legs
    hide = np.any([p['hide'] for p in parts], 0)
    if 'skirt' in extra: hide |= (G0[:, 1] - foot > .1) & (G0[:, 1] < J[0][1]) & (W0[:, 5:11].sum(1) < .5)
    F = tris(GR['body']); F = F[~hide[F[:, :, 0]].all(1)]
    if 'scarf' in extra: F = F[~((G0[F[:, :, 0]][..., 1] > J[4][1] - .02) & (G0[F[:, :, 0]][..., 0] < J[4][0] + .02)).all(1)]
    if 'bike' in extra: F = F[~((G0[F[:, :, 0]][..., 1] > J[4][1] + .0) & (G0[F[:, :, 0]][..., 0] < J[4][0] + .03)).all(1)]
    rs = np.zeros(len(G0), int)
    if hair: # the scalp takes the colour of the hair, so that no bald patch shows through from far away
        H = parts[2]['P']; k = np.flatnonzero(G0[:, 1] > J[4][1] - .02); top = G0[body, 1].max(); d = np.sqrt(((G0[k][:, None] - H[None]) ** 2).sum(-1)).min(1); g = G0[k]; rs[k[(d < .02) & ((g[:, 0] < J[4][0] + .03) | (g[:, 1] > top - .042)) & (g[:, 1] > J[4][1] + .01)]] = HAIR
    parts.insert(0, dict(P=G0, W=W0, T=F, uv=VT, at=PLACE[skn], reg=rs))
    P, N, U, W, R, I = [], [], [], [], [], []
    for p in parts:
        t = p['T']
        if not len(t): continue
        key, inv = np.unique(t.reshape(-1, 2), axis=0, return_inverse=True); inv = inv.reshape(-1); base = sum(len(x) for x in P); q = p['P']; n = np.zeros_like(q); f = np.cross(q[t[:, 1, 0]] - q[t[:, 0, 0]], q[t[:, 2, 0]] - q[t[:, 0, 0]])
        for k in range(3): np.add.at(n, t[:, k, 0], f)
        n /= np.maximum(norm(n, axis=1, keepdims=True), 1e-9); uv = p['uv'][key[:, 1]] % 1.0001; a = p['at']; uv = np.stack([a[0] + uv[:, 0] * a[2], a[1] + (1 - uv[:, 1]) * a[2]], 1); P.append(q[key[:, 0]]); N.append(n[key[:, 0]]); U.append(uv); W.append(p['W'][key[:, 0]]); R.append(p['reg'][key[:, 0]]); I.append(inv + base)
    P, N, U, W, R, I = np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(W), np.concatenate(R), np.concatenate(I); s = tall / (P[:, 1].max() - foot - (.035 if 'hat' in extra or 'bike' in extra else 0)); P = (P - [0, foot, 0]) * s; J = (J - [0, foot, 0]) * s
    k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-6); blob[name] = dict(P=P, N=N, U=U, B=k, W=w, R=R, I=I, J=J); print(name, len(P), len(I) // 3)
json.dump(dict(bones=BONES, parent=PARENT, cast=[dict(name=n, **{k: np.round(v, 6).tolist() if v.dtype.kind == 'f' else v.tolist() for k, v in d.items()}) for n, d in blob.items()]), open(f'{OUT}/raw.json', 'w')); print('tiles', NEXT[0])
im = (np.clip(PIC, 0, 1) * 255).astype(np.uint8); cv2.imwrite(f'{OUT}/people.png', im)
