"""Packs every surface of the game into one set of tiles.

Photographed surfaces come from ambientCG and Poly Haven (CC0). Building fronts are painted here on top of
those photographs: shophouses, rolling doors, balconies, warehouse walls. Each tile gets colour, relief,
roughness and a mask that says which part takes the building's own paint.

Run from the project folder:  python3 art/textures.py <folder with the CC0 sources>
"""
import sys, os, json, glob
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/tex'
FC = SRC + '/fable-cities/public/assets/shared/'
OW = SRC + '/OSM2World-default-style/textures/cc0textures/'
EZ = SRC + '/eztree/package/src/lib/assets/bark/'
N = 512
rng = np.random.default_rng(11)


def lin(a): return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def srgb(a): a = np.clip(a, 0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def noise(n, scale, seed, ax=1.0, ay=1.0, slope=1.0):
    """Seamless noise: random phases, filtered in frequency space. scale is the feature size in fractions of the tile."""
    r = np.random.default_rng(seed); f = np.fft.fftfreq(n) * n; fy, fx = np.meshgrid(f, f, indexing='ij')
    k = np.sqrt((fx * ax) ** 2 + (fy * ay) ** 2) * scale; amp = 1 / (1 + k ** (2 + slope)); amp[0, 0] = 0
    a = np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) * amp)); a -= a.mean(); return a / (a.std() + 1e-9)


def load(path, size=N, crop=None, gray=False):
    im = Image.open(path); im = im.convert('L' if gray else 'RGB')
    if crop: w, h = im.size; im = im.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
    elif im.size[0] != im.size[1]:                                   # some scans are twice as wide as high: repeat them
        w, h = im.size; k = max(w, h) // min(w, h)
        if k > 1: b = Image.new(im.mode, (max(w, h), max(w, h))); [b.paste(im, (0 if w > h else i * w, i * h if w > h else 0)) for i in range(k)]; im = b
    return np.asarray(im.resize((size, size), Image.LANCZOS)).astype(np.float64) / 255


def find(d, *keys):
    for f in sorted(os.listdir(d)):
        l = f.lower()
        if any(k in l for k in keys) and l.endswith(('jpg', 'png', 'jpeg')) and 'dx' not in l: return d + '/' + f


class Tile:
    """One surface. c: colour (sRGB 0..1), n: normal xy, r: roughness, t: how much of it takes the paint colour."""
    def __init__(s, c, n=None, r=None, t=1.0):
        s.c = c; s.n = n if n is not None else np.zeros((*c.shape[:2], 2)); s.r = r if r is not None else np.full(c.shape[:2], .8); s.t = np.full(c.shape[:2], float(t)) if np.isscalar(t) else t


def slopes(h, metres, k=1.0):
    """Relief in metres to normal xy. Rows run downwards in the image, v runs up."""
    px = metres[0] / h.shape[1], metres[1] / h.shape[0]; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px[0]) * k; gy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px[1]) * k
    l = np.sqrt(gx * gx + gy * gy + 1); return np.stack([-gx / l, -gy / l], -1)


def scan(d, crop=None, nk=1.0, tint=1.0, neutral=False, rough=None, key=('color', 'albedo', 'diffuse')):
    c = load(find(d, *key), crop=crop); nf = find(d, 'normalgl', 'nor_gl', 'normal'); n = load(nf, crop=crop)[..., :2] * 2 - 1 if nf else None
    orm = find(d, 'orm', 'arm.'); rf = find(d, 'rough'); r = load(orm, crop=crop)[..., 1] if orm else load(rf, crop=crop, gray=True) if rf else None
    if n is not None: n = n - n.mean((0, 1)); n = n * nk
    if rough is not None and r is not None: r = np.clip((r - r.mean()) * rough[1] + rough[0], .03, 1)
    if neutral: g = lin(c); m = g.mean((0, 1)); c = srgb(np.clip(g / m * .5 * (.35 + .65), 0, 1)) if neutral == 1 else srgb(np.clip(g / m * neutral, 0, 1))
    return Tile(c, n, r, tint)


def grey(c, mean=.5):
    """Keeps the pattern, drops the hue, and centres it so a paint colour comes out as chosen."""
    g = lin(c) @ np.array([.2126, .7152, .0722]); g = g / g.mean() * mean; return srgb(np.clip(np.repeat(g[..., None], 3, -1), 0, 1))


def grime(n, seed, amount=.35):
    """Rain marks: narrow streaks that start at ledges and fade downwards, plus blotches."""
    s = noise(n, .035, seed, 1, 45, .5); s = np.clip(s - .1, 0, 2.6) / 2.6; b = np.clip(noise(n, .2, seed + 1, 1.3, .8) * .5, 0, 1); return np.clip(s * .7 + b * .16, 0, 1) * amount * .8


# ---- painted building fronts ---------------------------------------------------------------------
class Front:
    """A bay of a facade, drawn at twice the final size. Units are metres, origin bottom left."""
    def __init__(s, w, h, wall=None, seed=1):
        s.m = (w, h); s.S = N * 2; s.seed = seed; q = s.S; p = wall if wall is not None else PLASTER
        s.c = np.kron(p.c, np.ones((2, 2, 1))) if p.c.shape[0] != q else p.c.copy(); s.h = noise(q, .06, seed) * .0006; s.r = np.full((q, q), .86) + noise(q, .1, seed + 3) * .03; s.t = np.ones((q, q)); s.pane = np.zeros((q, q, 2)); s.shade = np.ones((q, q)); s.src = [(0, w, h, 1.0)]
    def box(s, x0, y0, x1, y1):
        q = s.S; a, b = max(0, int(round(x0 / s.m[0] * q))), min(q, int(round(x1 / s.m[0] * q))); c, d = max(0, int(round(q - y1 / s.m[1] * q))), min(q, int(round(q - y0 / s.m[1] * q))); return slice(c, d), slice(a, b)
    def fill(s, x0, y0, x1, y1, col=None, z=None, rough=None, tint=0.0, var=.04):
        k = s.box(x0, y0, x1, y1); sh = s.c[k].shape[:2]
        if 0 in sh: return s
        if col is not None: s.c[k] = np.clip(hexc(col) * (1 + noise(s.S, .05, s.seed + 9)[k][..., None] * var), 0, 1)
        if z is not None: s.h[k] = z + noise(s.S, .05, s.seed + 5)[k] * .0003
        if rough is not None: s.r[k] = rough
        s.t[k] = tint; return s
    def glass(s, x0, y0, x1, y1, z=-.12, inside=0.5, blinds=0.0):
        """Dark glass with a slight tilt of its own, so neighbouring panes catch different bits of sky."""
        k = s.box(x0, y0, x1, y1); a, b = s.c[k].shape[:2]
        if not a or not b: return s
        v = np.linspace(1, 0, a)[:, None]; base = np.array([.115, .15, .165]) * (1 + .5 * inside * v[..., None]); s.c[k] = np.broadcast_to(base, (a, b, 3)) * (1 + noise(s.S, .2, s.seed + 21)[k][..., None] * .06)
        if blinds: n = int(a * blinds); s.c[k][:n] = np.array([.42, .41, .37]) * (.9 + .1 * np.sign(np.sin(np.arange(n) / 3.2)))[:, None, None]
        s.h[k] = z; s.r[k] = .055; s.t[k] = 0; tilt = rng.normal(0, .012, 2); s.pane[k] = tilt + np.stack([noise(s.S, .3, s.seed + 31)[k], noise(s.S, .3, s.seed + 32)[k]], -1) * .004; s.under(x0, y1, x1, .16, .55); return s
    def window(s, x0, y0, x1, y1, cols=2, rows=1, frame='#e9ebe8', t=.05, z=-.1, blinds=(0, .35), bars=False, fr=.4):
        s.src.append((x0 - .08, x1 + .08, y0, 1.25)); s.fill(x0, y0, x1, y1, frame, z + .05, fr); w = (x1 - x0 - t) / cols; h = (y1 - y0 - t) / rows
        for i in range(cols):
            for j in range(rows): s.glass(x0 + t + i * w, y0 + t + j * h, x0 + (i + 1) * w, y0 + (j + 1) * h, z, rng.uniform(.2, 1), rng.uniform(*blinds) if rng.random() < .55 else 0)
        if bars:                                                      # the iron grille most houses here have
            for x in np.arange(x0 + .12, x1 - .04, .13): s.fill(x, y0 + .03, x + .018, y1 - .03, '#2d3130', z + .09, .5)
            for y in (y0 + (y1 - y0) * .33, y0 + (y1 - y0) * .66): s.fill(x0 + .03, y, x1 - .03, y + .02, '#2d3130', z + .09, .5)
        return s
    def under(s, x0, y1, x1, d, k):
        """Soft shade below something that sticks out."""
        b = s.box(x0, y1 - d, x1, y1); a = s.shade[b].shape[0]
        if a: s.shade[b] *= (1 - k * np.linspace(1, 0, a) ** 1.3)[:, None]
        return s
    def ledge(s, x0, y0, x1, th=.12, z=.18, col=None, d=.3, k=.5):
        s.fill(x0, y0, x1, y0 + th, col, z, .85, 0 if col else 1); s.under(x0, y0, x1, d, k); s.src.append((x0, x1, y0, .8)); return s
    def ac(s, x, y, w=.82, h=.56):
        s.fill(x, y, x + w, y + h, '#d9dad4', .28, .5); q = s.S; cx, cy, r = (x + w * .36) / s.m[0] * q, q - (y + h * .5) / s.m[1] * q, h * .4 / s.m[1] * q; Y, X = np.mgrid[0:q, 0:q]; d = np.hypot((X - cx) * (s.m[0] / s.m[1]), Y - cy); m = d < r
        s.c[m] = np.array([.2, .21, .21]) * (1 + .5 * np.sign(np.sin(d[m] * .9)))[:, None] * .8 + .03; s.h[m] = .25; s.under(x, y, x + w, .45, .5); s.fill(x + .1, y - .1, x + .16, y, '#7d7f7b', .2, .6).fill(x + w - .16, y - .1, x + w - .1, y, '#7d7f7b', .2, .6); return s
    def pipe(s, x, r=.05, col='#c9cac4'): s.fill(x - r, 0, x + r, s.m[1], col, .07, .55); s.under(x + r, s.m[1], x + r + .06, s.m[1], .0); return s
    def stain(s, amount=.3, seed=0):
        """Rain marks: they start where water drips off a ledge or a sill and fade on the way down."""
        q = s.S; g = grime(q, s.seed + 50 + seed, amount * .5); r = np.random.default_rng(s.seed + 77 + seed); X = np.arange(q) / q * s.m[0]; Y = (1 - (np.arange(q) + .5) / q) * s.m[1]
        for n, (x0, x1, y, k) in enumerate(s.src):
            w = np.repeat(r.random(q // 5 + 2), 5)[:q]; w = ndi.gaussian_filter1d(w, 2.2); w = np.clip((w - w.mean()) / (w.std() + 1e-9) * .4 + .25, 0, 1); ln = .12 + .75 * np.repeat(r.random(q // 9 + 2), 9)[:q]; ln = ndi.gaussian_filter1d(ln, 4) * k
            on = (X > x0) & (X < x1); d = y - Y[:, None]; g += np.where((d > 0) & on[None], w[None] * np.exp(-d / ln[None]) * amount * 1.15, 0)
        g = np.clip(g, 0, .8); wall = s.r > .3; s.c *= np.where(wall, 1 - g, 1 - g * .12)[..., None] * np.where(wall[..., None], 1 - g[..., None] * np.array([0, .02, .07]), 1); s.r = np.where(wall, np.clip(s.r + g * .2, 0, 1), s.r); return s
    def done(s, ao=1.0, nk=1.0):
        blur = ndi.gaussian_filter(s.h, s.S * .012, mode='wrap'); occ = np.clip((blur - s.h) / .12, 0, 1); c = s.c * (1 - .55 * ao * occ)[..., None] * s.shade[..., None]; n = slopes(ndi.gaussian_filter(s.h, .8, mode='wrap'), s.m, nk); n = np.clip(n, -.9, .9) + s.pane
        f = lambda a: a.reshape(N, 2, N, 2, *a.shape[2:]).mean((1, 3)); return Tile(srgb(f(lin(np.clip(c, 0, 1)))), f(n), f(s.r), f(s.t))


STONE = scan(OW + 'Bricks008', tint=0); WOOD = scan(FC + 'wood_planks', tint=0)
def inlay(f, x0, y0, x1, y1, t, z, metres, col=None, rough=.8):
    k = f.box(x0, y0, x1, y1); q = f.S; yy, xx = np.mgrid[0:q, 0:q]; i = (yy / q * f.m[1] / metres * N).astype(int) % N; j = (xx / q * f.m[0] / metres * N).astype(int) % N
    c = t.c[i, j]; f.c[k] = (c if col is None else np.clip(lin(c).mean(-1, keepdims=True) / lin(c).mean() * hexc(col), 0, 1))[k]; f.h[k] = z + (lin(c).mean(-1)[k] - .3) * .02; f.r[k] = rough; f.t[k] = 0; return f


# ---- the list ------------------------------------------------------------------------------------
L = []                                                               # name, tile, size in metres (w, h), windows per tile (cols, rows)
def add(name, tile, size, cells=None): L.append((name, tile, size if isinstance(size, tuple) else (size, size), cells))

PL = scan(FC + 'plaster_modern', nk=.7); PL.c = grey(PL.c, .8); PLASTER = PL
def big(c): return np.repeat(np.repeat(c, 2, 0), 2, 1)
PLASTER2 = Tile(big(PL.c))

asp = scan(FC + 'asphalt', nk=1.1, rough=(.86, 1)); lite = scan(FC + 'asphalt_light', nk=.8, rough=(.9, 1)); g = lin(asp.c).mean(-1); g2 = lin(lite.c).mean(-1); worn = np.clip(noise(N, .3, 5) * .5 + .4, 0, 1)
a = (g / g.mean() * .55 + g2 / g2.mean() * .45) * .5 * (1 + .035 * noise(N, .2, 6)); add('asphalt', Tile(srgb(np.clip(np.stack([a, a, a * 1.01], -1), 0, 1)), asp.n * .5 + lite.n * .7, asp.r * .6 + lite.r * .4 - .05 * worn), 5)
crack = np.abs(noise(N, .16, 8)); crack = np.clip(1 - crack / .035, 0, 1) * np.clip(noise(N, .4, 9), 0, 1); b = g2 / g2.mean() * .5 * (1 + .06 * noise(N, .2, 10)) * (1 - .6 * crack); add('asphaltOld', Tile(srgb(np.clip(np.stack([b * 1.02, b, b * .97], -1), 0, 1)), lite.n + slopes(-crack * .012, (6, 6)), lite.r), 6)
con = scan(OW + 'Concrete034', nk=1.0, rough=(.82, 1)); con.c = grey(con.c, .5); con.c = srgb(lin(con.c) * (1 - grime(N, 12, .35))[..., None]); add('concrete', con, 5)
j = np.zeros((N, N)); j[:5] = j[:, :5] = 1; slab = scan(OW + 'Concrete034', nk=.8, rough=(.8, 1)); slab.c = srgb(lin(grey(slab.c, .5)) * (1 - .55 * j - .08 * np.clip(noise(N, .12, 14), 0, 2) * .5)[..., None]); slab.n = slab.n + slopes(-ndi.gaussian_filter(j, 1.2, mode='wrap') * .02, (6, 6)); add('slab', slab, 6)
cw = scan(FC + 'concrete_wall_008', nk=1.0); cw.c = srgb(lin(grey(cw.c, .5)) * (1 - grime(N, 15, .5))[..., None]); add('cast', cw, 4)
pv = scan(OW + 'PavingStones072', nk=1.2, rough=(.8, 1)); pv.c = grey(pv.c, .5); add('paving', pv, 1.7)
gb = scan(OW + 'PavingStones053', nk=1, tint=0, rough=(.9, .6)); add('grassblock', gb, 2.6)
pw = Tile(srgb(lin(PL.c) * (1 - grime(N, 17, .32))[..., None]), PL.n, np.clip(PL.r, .6, 1)); add('plaster', pw, 4)
pr = scan(FC + 'plaster_rough', nk=1.0, rough=(.9, .6)); pr.c = srgb(lin(grey(pr.c, .62)) * (1 - grime(N, 18, .75))[..., None]); add('oldwall', pr, 4)
rt = scan(OW + 'RoofingTiles010', nk=1.0); moss = np.clip((rt.c[..., 1] - rt.c[..., 2]) * 3, 0, 1); q = lin(rt.c) @ np.array([.3, .5, .2]); q = q / q.mean() * .5 * (1 + .07 * noise(N, .03, 20)); rt.c = srgb(np.clip(np.stack([q * (1 - .35 * moss), q * (1 - .15 * moss), q * (1 - .4 * moss)], -1), 0, 1)); rt.r = np.clip(rt.r * .4 + .5, 0, 1); add('tiles', rt, 2.6)
mt = scan(OW + 'Metal002', nk=.35); mg = lin(mt.c).mean(-1); mg = mg / mg.mean()
x = np.linspace(0, 1, N, False); cor = np.broadcast_to(np.sin(x * 2 * np.pi * 26), (N, N)); rust = np.clip((noise(N, .012, 23, 1, 22, .5) - 1.3) * .8, 0, .7) * np.clip(noise(N, .3, 123) * .6 + .5, 0, 1) + np.clip(noise(N, .25, 124) - 1.2, 0, 1) * .25; RUST = np.array([.17, .075, .035]); sh = .5 * (.75 + .25 * mg) * (1 + .1 * cor); cs = sh[..., None] * (1 - rust[..., None]) + RUST * rust[..., None]; add('zinc', Tile(srgb(np.clip(cs, 0, 1)), slopes(cor * .009, (2, 2)) + mt.n * .3, np.clip(.42 + .1 * noise(N, .1, 24) * .4 + .4 * rust, .2, 1)), 2)
scr = np.clip(noise(N, .006, 26, 16, 1, .2) - 2.2, 0, 1); pt = .5 * (1 + .03 * noise(N, .2, 25) - .12 * scr); add('paint', Tile(srgb(np.repeat(pt[..., None], 3, -1)), mt.n * .12, np.clip(.32 + .035 * noise(N, .12, 27) + .25 * scr, .12, 1)), 2)
per = .29; u = (x * 2.61 / per) % 1; rib = np.clip(np.minimum((u - .12) / .1, (.62 - u) / .1), 0, 1); rib = np.broadcast_to(rib, (N, N)); rs = np.clip((noise(N, .012, 28, 1, 2.2) - 2.4) * 1.6, 0, 1) + .6 * np.clip((noise(N, .01, 29, 1, 40, .5) - 1.9) * 1.0, 0, 1); rs = np.clip(rs, 0, .9); bx = .5 * (1 + .05 * noise(N, .3, 30)) * (.93 + .07 * rib) * (1 - grime(N, 33, .3)); bc = bx[..., None] * (1 - rs[..., None]) + RUST * rs[..., None]; add('box', Tile(srgb(np.clip(bc, 0, 1)), slopes(ndi.gaussian_filter1d(rib, 1.2, axis=1, mode='wrap') * .036, (2.61, 2.61)) + mt.n * .1, np.clip(.46 + .3 * rs, 0, 1), 1 - .9 * rs), 2.61)
pl = np.zeros((N, N)); pl[:3] = 1; pl[N // 2:N // 2 + 3] = 1; pl[:N // 2, :3] = 1; pl[N // 2:, N // 2:N // 2 + 3] = 1; ha = .5 * (1 + .05 * noise(N, .3, 34)) * (1 - grime(N, 35, .45)) * (1 - .12 * pl); r2 = np.clip((noise(N, .012, 36, 1, 40, .5) - 1.7) * .9, 0, .7); add('plate', Tile(srgb(np.clip(ha[..., None] * (1 - r2[..., None]) + RUST * r2[..., None], 0, 1)), slopes(noise(N, .35, 37) * .003 + ndi.gaussian_filter(pl, 1, mode='wrap') * .004, (6, 6)) + mt.n * .15, np.clip(.5 + .3 * r2, 0, 1), 1 - .8 * r2), 6)
gr = scan(FC + 'grass', nk=.9, tint=0, rough=(.93, .4)); gr2 = scan(FC + 'Grass003', nk=.9, tint=0); m = np.clip(noise(N, .1, 38) * .12 + .6, 0, 1)[..., None]; add('grass', Tile(gr.c * m + gr2.c * (1 - m), gr.n, gr.r), 3.4); L[-1][1].t[:] = 0
gd = scan(OW + 'Ground003', nk=1, tint=0, rough=(.94, .4)); add('ground', gd, 4.5)
dt = scan(OW + 'Gravel020', nk=.8, tint=1, rough=(.9, .6)); dt.c = grey(dt.c, .5); add('gravel', dt, 3)
rk = scan(FC + 'Rock030', nk=1.2); rk.c = grey(rk.c, .5); add('rock', rk, 5)
wd = scan(FC + 'wood_planks', nk=1, rough=(.72, 1)); wd.c = grey(wd.c, .5); add('wood', wd, 2.2)
bk = Tile(load(EZ + 'willow_color_1k.jpg'), load(EZ + 'willow_normal_1k.jpg')[..., :2] * 2 - 1, np.full((N, N), .9), 0); add('bark', bk, 1.6)
z = np.zeros((N, N)); add('glass', Tile(np.stack([z + .13, z + .16, z + .17], -1), np.stack([noise(N, .4, 40), noise(N, .4, 41)], -1) * .004, z + .045, 0), 3)
rb = .055 * (1 + .25 * noise(N, .02, 42)); add('rubber', Tile(np.repeat(np.clip(rb, 0, 1)[..., None], 3, -1), slopes(np.sign(np.sin(x * 2 * np.pi * 12))[None] * .004 * np.ones((N, 1)), (.5, .5)), z + .9, 0), .5)
add('lamp', Tile(np.ones((N, N, 3)), None, z + .3, 1), 1)

fg = scan(FC + 'facade_glass', crop=(0, 0, .5, .5), nk=.6, tint=.0); fg.r = np.clip(fg.r * .35, .05, .5); fg.c = srgb(np.clip(lin(fg.c) * 1.25, 0, 1)); add('curtain', fg, (12, 9), (8, 5))

f = Front(4, 3.6, PLASTER2, 101); f.ledge(0, 3.42, 4, .18, .1).window(.75, 1.0, 3.25, 2.5, 3, 1, t=.05).ledge(.6, 2.56, 3.4, .1, .34).fill(.65, .9, 3.35, 1.0, None, .1, .85, 1).ac(2.95, .22).pipe(.18).stain(.42); add('rukoA', f.done(), (4, 3.6), (1, 1))
f = Front(4, 3.6, PLASTER2, 102); f.ledge(0, 3.4, 4, .2, .08); [f.window(a, .85, a + 1.1, 2.65, 2, 2, '#3a4042', .05, bars=True) for a in (.55, 2.35)]; [f.ledge(a - .12, 2.7, a + 1.22, .09, .4) for a in (.55, 2.35)]; f.fill(1.86, 0, 2.14, 3.4, None, .12, .85, 1).stain(.6); add('rukoB', f.done(), (4, 3.6), (2, 1))
f = Front(4, 3.6, PLASTER2, 103); f.window(.12, .75, 3.88, 3.0, 4, 1, '#565d60', .06, -.18, (0, .4)).ledge(0, 3.05, 4, .55, .06).fill(0, 0, 4, .72, None, .06, .85, 1); [f.fill(a, 0, a + .1, 3.6, '#d7d8d3', .3, .6) for a in (0, 1.95, 3.9)]; f.stain(.3); add('rukoC', f.done(), (4, 3.6), (2, 1))
f = Front(4, 3.6, PLASTER2, 104); f.fill(.22, 0, 3.78, 2.85, '#8d9498', -.12, .45, .75)
k = f.box(.22, 0, 3.78, 2.85); yy = np.arange(f.S)[:, None] / f.S * 3.6; f.h[k] += (np.abs(((yy * 11) % 1) - .5) * .05 * np.ones((1, f.S)))[k]; f.c[k] *= (1 - .3 * ((yy * 11) % 1 < .12) * np.ones((1, f.S)))[k][..., None]; f.under(.22, 2.85, 3.78, .5, .6).fill(0, 2.85, 4, 3.6, None, .14, .5, 1).fill(1.75, .75, 2.25, .84, '#2b2f30', -.06, .4).stain(.4); add('shutter', f.done(), (4, 3.6))
f = Front(4, 3.6, PLASTER2, 105); f.fill(.1, 0, 3.9, 2.8, '#c9cdcc', -.05, .4)
for a, b in ((.16, 1.36), (1.42, 2.6), (2.66, 3.84)): f.glass(a, .28, b, 2.72, -.1, 1)
for y in np.arange(.34, 2.2, .3):                                   # goods on the shelves behind the glass
    f.c[f.box(.18, y - .03, 1.34, y)] = f.c[f.box(2.68, y - .03, 3.82, y)] = .42
    for a in np.concatenate([np.arange(.2, 1.3, .055), np.arange(2.7, 3.8, .055)]):
        col = hexc(['#b8322a', '#e0a51f', '#2d6ea8', '#3f8a4c', '#e6e2d6', '#8a4a2a', '#d9722a'][rng.integers(7)]); kk = f.box(a, y, a + .05, y + rng.uniform(.12, .22)); f.c[kk] = f.c[kk] * .5 + col * rng.uniform(.22, .5)
f.c[f.box(.16, 2.35, 3.84, 2.45)] += .34                               # the strip lights inside
f.under(.1, 2.8, 3.9, .6, .45).fill(0, 2.8, 4, 3.6, None, .16, .45, 1); add('shopfront', f.done(), (4, 3.6), (1, 1))
f = Front(4, 3.2, PLASTER2, 106); inlay(f, 0, 0, 4, .62, STONE, .04, 1.6).window(1.15, .95, 2.85, 2.35, 3, 1, '#6d4a2e', .06, -.08, (0, .6), True).ledge(1.0, 2.42, 3.0, .08, .3).fill(1.05, .86, 2.95, .95, None, .08, .85, 1).stain(.45); add('house', f.done(), (4, 3.2), (1, 1))
f = Front(4, 3.2, PLASTER2, 107); inlay(inlay(inlay(inlay(f, 0, 0, 4, .62, STONE, .04, 1.6), .5, 0, 1.55, 2.25, WOOD, -.06, 2, '#4a2f1c', .45), .62, .15, 1.0, 2.1, WOOD, -.02, 1.4, '#60402a', .45), 1.06, .15, 1.44, 2.1, WOOD, -.02, 1.4, '#60402a', .45).window(2.1, .95, 3.5, 2.25, 2, 1, '#6d4a2e', .06, -.08, (0, .6), True).ledge(.2, 2.45, 3.8, .08, .45).stain(.45); add('houseDoor', f.done(), (4, 3.2), (1, 1))
f = Front(3.6, 3.1, PLASTER2, 108); f.fill(.35, .12, 2.75, 2.75, '#50585a', -.75, .7).window(.45, .15, 2.65, 2.5, 3, 1, '#d4d7d5', .05, -.8, (0, .5)).under(.35, 2.75, 2.75, 1.6, .75).ledge(0, 0, 3.6, .14, .2, None, .1, .3)
for a in np.arange(.38, 2.75, .12): f.fill(a, .14, a + .02, 1.05, '#c3c8c8', .1, .4)
f.fill(.35, 1.03, 2.75, 1.1, '#c3c8c8', .12, .4).ac(2.68, .3, .74, .52).stain(.38); add('balcony', f.done(), (3.6, 3.1), (1, 1))
f = Front(3.6, 3.6, PLASTER2, 109); f.window(0, 1.0, 3.6, 2.75, 3, 1, '#7d8688', .06, -.14, (0, .45)).ledge(0, 2.78, 3.6, .1, .22).fill(0, .9, 3.6, 1.0, None, .05, .8, 1).stain(.28); add('ribbon', f.done(), (3.6, 3.6), (3, 1))
f = Front(4, 3.4, PLASTER2, 110); [f.window(a, 1.0, a + .95, 2.35, 1, 3, '#7a6a55', .05, -.1, (.2, .9)) for a in (.5, 2.0)]; f.ac(3.05, 1.15).ac(3.05, .35, .8, .54).ledge(0, 3.2, 4, .2, .12).ledge(.35, 2.42, 3.1, .1, .45).pipe(3.86, .06, '#8c8d86').stain(.8); add('oldblock', f.done(), (4, 3.4), (2, 1))
f = Front(3.6, 3.4, PLASTER2, 111); f.fill(.34, .5, 3.26, 3.0, '#444c4f', -.4, .7).window(.4, .55, 3.2, 2.95, 2, 1, '#aeb5b6', .06, -.42, (0, .4)).under(.34, 3.0, 3.26, .7, .55).stain(.35); add('grid', f.done(), (3.6, 3.4), (2, 1))
wl = Tile(big(L[[n for n, *_ in L].index('zinc')][1].c)); f = Front(6, 6, wl, 112); rb6 = np.sin(np.linspace(0, 1, f.S, False) * 2 * np.pi * 24)[None]; f.h = f.h * 0 + rb6 * .012 * np.ones((f.S, 1)); f.r[:] = .5; f.fill(0, 0, 6, 1.1, '#a3a49d', .04, .9, .25).window(1.4, 4.5, 4.6, 5.2, 4, 1, '#9aa3a4', .05, -.05, (0, .1)).fill(0, 5.9, 6, 6, '#8b9294', .05, .5).stain(.45); add('siding', f.done(.5), (6, 6), (1, 1))
f = Front(4.6, 5, wl, 113); f.h = f.h * 0 + np.sin(np.linspace(0, 1, f.S, False) * 2 * np.pi * 18)[None] * .012 * np.ones((f.S, 1)); f.r[:] = .5; f.fill(.55, 1.05, 4.05, 4.3, '#25292a', .35, .9).fill(.9, 1.15, 3.7, 3.95, '#b9bfbf', -.1, .5)
k = f.box(.9, 1.15, 3.7, 3.95); yy = np.arange(f.S)[:, None] / f.S * 5; f.h[k] += (((yy * 2.1) % 1 < .06) * -.02 * np.ones((1, f.S)))[k]; f.c[k] *= (1 - .35 * ((yy * 2.1) % 1 < .06) * np.ones((1, f.S)))[k][..., None]; f.under(.9, 3.95, 3.7, .6, .5).fill(.5, .55, 4.1, 1.05, '#1f2223', .4, .9)
for a in np.arange(.55, 4.05, .36): f.fill(a, .6, a + .18, 1.0, '#e0a81c', .4, .7)
f.fill(0, 0, 4.6, .55, '#9d9e98', .05, .9).stain(.35); add('dockdoor', f.done(.7), (4.6, 5))
f = Front(3.6, 3.6, PLASTER2, 114); f.c[:] = .73; f.r[:] = .32; f.h[:] = 0
for a in (0, 1.2, 2.4): f.fill(a, 0, a + .022, 3.6, '#30353a', -.02, .7)
for a in (0, 1.8): f.fill(0, a, 3.6, a + .022, '#30353a', -.02, .7)
f.stain(.14); add('panel', f.done(.3), (3.6, 3.6))
f = Front(4.8, 4.8, PLASTER2, 115); f.fill(0, 0, 4.8, 4.8, '#6e7679', -.02, .4)
for i in range(3):
    for q_ in range(2): f.glass(.05 + i * 1.6, .06 + q_ * 2.4, 1.55 + i * 1.6, 2.34 + q_ * 2.4, -.08, 1)
add('lobby', f.done(.4), (4.8, 4.8), (3, 2))
f = Front(2, 2, PLASTER2, 116); f.c[:] = .8; f.r[:] = .7; f.h[:] = 0; [f.fill(a, 0, a + .16, 2, '#4a4f50', -.12, .8) for a in np.arange(.02, 2, .25)]; add('louvre', f.done(.6), (2, 2))

# a few more: painted kerbs, warning stripes, cartons, brick, awnings, truck grilles
cn = L[2][1]; hf = (x < .5)[None] * np.ones((N, 1)); kb = lin(cn.c).mean(-1) * 2 * (np.where(hf > .5, .8, .035)) * (1 - .5 * np.clip(noise(N, .05, 201) - .6, 0, 1)); add('kerb', Tile(srgb(np.clip(np.stack([kb, kb, kb * .96], -1), 0, 1)), cn.n, cn.r, 0), (2, 2))
yy, xx = np.mgrid[0:N, 0:N] / N; dg = (((xx + yy) * 4) % 1 < .5); hz = np.where(dg[..., None], np.array([.72, .42, .015]), np.array([.02, .02, .022])) * (1 - .4 * np.clip(noise(N, .04, 202) - .8, 0, 1))[..., None]; add('hazard', Tile(srgb(hz), None, z + .6, 0), 1.6)
ct = np.array([.42, .26, .13]) * (1 + .05 * noise(N, .02, 203, 12, 1) + .05 * noise(N, .3, 204))[..., None]; tp = np.abs(xx - .5) < .06; ct[tp] = np.array([.55, .4, .24]); ed = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)) < .012; ct[ed] *= .45; ct[(np.abs(xx - .74) < .13) & (np.abs(yy - .3) < .08)] = .72; add('carton', Tile(srgb(np.clip(ct, 0, 1)), slopes(ed * -.004, (.5, .5)), z + .85, 0), .5)
br = scan(FC + 'bricks_red', nk=.9, tint=0); add('brick', br, 1.7)
fold = noise(N, .12, 205, 1, 6); tc = .5 * (1 + .1 * fold) * (1 - grime(N, 206, .4)); add('tarp', Tile(srgb(np.repeat(np.clip(tc, 0, 1)[..., None], 3, -1)), slopes(fold * .02, (3, 3)), z + .55, 1), 3)
sl = ((yy * 9) % 1 < .42); gl = np.where(sl, .012, .16) * (1 + .1 * noise(N, .1, 207)); add('grille', Tile(srgb(np.repeat(gl[..., None], 3, -1)), slopes(ndi.gaussian_filter(sl * -.02, 1.2, mode='wrap'), (1, 1)), np.where(sl, .7, .3), 0), 1)
kp = .5 * (1 + .1 * noise(N, .06, 208, 1, 5) + .04 * noise(N, .01, 209)); add('hull', Tile(srgb(np.clip((kp * (1 - grime(N, 210, .55)))[..., None] * (1 - np.clip(noise(N, .012, 211, 1, 30, .5) - 1.5, 0, .7)[..., None]) + RUST * np.clip(noise(N, .012, 211, 1, 30, .5) - 1.5, 0, .7)[..., None], 0, 1)), slopes(noise(N, .3, 212) * .006 + ndi.gaussian_filter(pl, 1, mode='wrap') * .006, (8, 8)), z + .52, 1), 8)
gw = np.clip(noise(N, .07, 213, 1.6, 1) * .5 + .55, 0, 1)[..., None]; add('hedge', Tile(srgb(np.clip(lin(gr.c) * (.35 + .9 * gw), 0, 1)), gr.n * 1.3 + slopes(noise(N, .07, 213) * .05, (2, 2)), z + .9, 0), 2)
# street surfaces: one driving lane with polished tracks and an oil line, worn road paint, guiding blocks, old roofs, shop shelves
ap = L[0][1]; half = lambda q: np.concatenate([q[::2], q[::2]], 0); la = lin(half(ap.c)); trk = np.exp(-((x - .25) / .075) ** 2) + np.exp(-((x - .75) / .075) ** 2); oil = np.exp(-((x - .5) / .06) ** 2) * (1 + .35 * noise(N, .05, 301, 1, 8)[:, :1].repeat(N, 1)); mott = noise(N, .16, 302)
crk = np.zeros((N, N)); r9 = np.random.default_rng(77)
for cx_, am in ((.12, .05), (.61, .07)):
    ph = r9.uniform(0, 6.28, 5); py = np.arange(N) / N * 2 * np.pi; px_ = cx_ + am * sum(np.sin(py * (k + 1) + ph[k]) / (k + 1) for k in range(5)) + .004 * noise(N, .01, 303)[:, 0]; on = np.clip(noise(N, .2, 304)[:, 1] * .8 + .2, 0, 1)
    crk = np.maximum(crk, np.exp(-((x - px_[:, None]) / .0045) ** 2) * on[:, None])
la = la * (1 + .1 * trk - .3 * np.clip(oil, 0, 1.4) + .06 * mott)[..., None] * (1 - .55 * crk)[..., None]; add('lane', Tile(srgb(np.clip(la, 0, 1)), half(ap.n) * (1 - .35 * trk)[..., None], np.clip(half(ap.r) - .13 * trk - .06 * oil - .2 * crk, .2, 1), 1), (3.4, 6.8))
wr = noise(N, .05, 311) * .5 + noise(N, .014, 312) * .8; msk = np.clip((1.35 - wr) * 3, 0, 1); mc = lin(ap.c) * (1 - msk)[..., None] + (.5 * (1 + .05 * noise(N, .1, 313)))[..., None] * msk[..., None]; add('mark', Tile(srgb(np.clip(mc, 0, 1)), ap.n * (.45 + .55 * (1 - msk))[..., None], ap.r * .8, msk), 2)
du = (xx * 5) % 1 - .5; dv = (yy * 5) % 1 - .5; dm = np.clip(1 - np.hypot(du, dv) / .3, 0, 1); tb = np.array([.62, .42, .05]) * (1 - .35 * grime(N, 321, .6)[..., None]) * (.86 + .3 * dm[..., None]); add('tactile', Tile(srgb(np.clip(tb, 0, 1)), slopes(np.minimum(dm, .5) * .02, (.4, .4)), z + .75, 0), .4)
zc = next(t for n, t, *_ in L if n == 'zinc'); rz = np.clip(noise(N, .22, 331, 1.6, 1) * .8 + noise(N, .03, 332) * .35 + .25, 0, 1)[..., None]; rl = lin(zc.c) * (1 - rz) + np.array([.17, .072, .032]) * (1 + .22 * noise(N, .02, 333))[..., None] * rz; add('rust', Tile(srgb(np.clip(rl, 0, 1)), zc.n, np.clip(zc.r + .3 * rz[..., 0], 0, 1), 0), 2)
st = ((x * 4) % 1 < .5)[None] * np.ones((N, 1)); sc_ = .5 * (1 - .3 * grime(N, 341, .5)); add('stripes', Tile(srgb(np.repeat(np.where(st > .5, sc_, sc_ * 1.5)[..., None], 3, -1)), slopes(noise(N, .2, 342) * .01, (2, 2)), z + .7, st), 1.6)
cc_ = L[2][1]; fr_ = lin(cc_.c) * (1 - .55 * np.clip(noise(N, .14, 351) * .7 + .2, 0, 1))[..., None] * (1 - .4 * np.clip(noise(N, .03, 352) - .7, 0, 1))[..., None]; add('flatroof', Tile(srgb(np.clip(fr_, 0, 1)), cc_.n * .7, np.clip(cc_.r + .1, 0, 1), 1), 7)
sh = np.zeros((N, N, 3)) + .02; r8 = np.random.default_rng(88)
for q in range(5):
    y0_, y1_ = int(q * N / 5), int((q + 1) * N / 5); xx0 = 0; sh[y1_ - 7:y1_] = .55
    while xx0 < N: ww = int(r8.integers(9, 26)); hh = int(r8.integers(58, 90)); cl = hexc(['#c0392b', '#f1c40f', '#27ae60', '#2980b9', '#ecf0f1', '#e67e22', '#8e44ad', '#16a085', '#f5b7b1', '#34495e'][r8.integers(10)]); sh[y1_ - 7 - hh:y1_ - 7, xx0:xx0 + ww - 1] = lin(cl) * r8.uniform(.6, 1.05); sh[y1_ - 7 - int(hh * .62):y1_ - 7 - int(hh * .34), xx0 + 1:xx0 + ww - 2] = lin(hexc(['#ffffff', '#fdf2d0', '#1b2631', '#f9e79f'][r8.integers(4)])); xx0 += ww
add('shelf', Tile(srgb(np.clip(sh, 0, 1)), None, z + .45, 0), (4, 2.6))
NAMES = [n for n, *_ in L]; print(len(L), 'tiles')
COLSN, ROWSN = 8, -(-len(L) // 8)


def sheet(size):
    k = N // size; A = np.zeros((ROWSN * size, COLSN * size, 4), np.uint8); D = [np.zeros((ROWSN * size, COLSN * size), np.uint8) for _ in range(3)]; ds = lambda a: a.reshape(size, k, size, k, *a.shape[2:]).mean((1, 3))
    for i, (n, t, s, c) in enumerate(L):
        y, x_ = (i // COLSN) * size, (i % COLSN) * size; w = slice(y, y + size), slice(x_, x_ + size)
        A[w][..., :3] = np.round(srgb(ds(lin(np.clip(t.c, 0, 1)))) * 255); A[w][..., 3] = np.round(np.clip(ds(t.t), 0, 1) * 255); D[0][w] = np.round(np.clip(ds(t.n[..., 0]) * .5 + .5, 0, 1) * 255); D[1][w] = np.round(np.clip(ds(t.n[..., 1]) * .5 + .5, 0, 1) * 255); D[2][w] = np.round(np.clip(ds(t.r), 0, 1) * 255)
    return A, D


os.makedirs('site/assets/hi', exist_ok=True); os.makedirs('site/assets/lo', exist_ok=True)
for size, d, qa in ((512, 'site/assets/hi/', 82), (256, 'site/assets/lo/', 80)):
    A, D = sheet(size); Image.fromarray(A[..., :3]).save(d + 'colour.webp', quality=qa, method=6); Image.fromarray(A[..., 3]).save(d + 'paint.webp', quality=70, method=6)
    for nm, im in zip(('nx', 'ny', 'rough'), D): Image.fromarray(im).save(d + nm + '.webp', quality=qa - 4 if nm != 'rough' else 66, method=6)
    if size == 512: Image.fromarray(A[..., :3]).resize((2048, 256 * ROWSN)).save('/tmp/sheet.jpg', quality=88); Image.fromarray(np.stack([D[0], D[1], D[2]], -1)).resize((2048, 256 * ROWSN)).save('/tmp/sheet_n.jpg', quality=85)
mean = [[round(float(v), 4) for v in lin(np.clip(t.c, 0, 1))[t.t > .5].mean(0)] if (t.t > .5).any() else [1, 1, 1] for _, t, *_ in L]
gain = [round(float(1 / max(.02, np.dot(m, [.2126, .7152, .0722]))), 3) if (t.t > .5).any() else 1 for m, (_, t, *_) in zip(mean, L)]
json.dump({'cols': COLSN, 'rows': ROWSN, 'names': NAMES, 'size': [s for _, _, s, _ in L], 'cells': [c or [0, 0] for *_, c in L], 'gain': gain}, open('/tmp/layers.json', 'w'))
open('site/js/gfx/layers.js', 'w').write('// Written by art/textures.py. One entry per tile: size in metres, windows per tile, and the gain that makes a paint colour come out as chosen.\nexport const TILES = ' + json.dumps({'cols': COLSN, 'rows': ROWSN}) + ';\nexport const LAYERS = {\n' + ''.join(f"  {n}: {{ i: {i}, w: {s[0]}, h: {s[1]}, cells: {json.dumps(list(c or (0, 0)))}, gain: {gain[i]} }},\n" for i, (n, _, s, c) in enumerate(L)) + '};\n')
print({n: g for n, g in zip(NAMES, gain)}); print({f: os.path.getsize(f) // 1024 for f in sorted(glob.glob('site/assets/*/*.webp'))})
