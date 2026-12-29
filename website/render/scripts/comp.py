"""Composite and grade. numpy + PIL only, so it runs beside the renderer.
python3 comp.py <m|d> <pass dir> <frames dir> [workers]"""
import numpy as np, os, sys, hatgeo, choreo as C
from PIL import Image, ImageDraw
CREAM = np.array([0.9131, 0.8714, 0.8308])          # #F5F0EB in linear light
WOOL = np.array([.925, .85, .795], 'f4')                # exposure and balance of the sauna light on the wool
def wood(b): l = b @ np.array([.2126, .7152, .0722], 'f4'); sat = .93 - .30 * (1 - smooth(l, .015, .15)); return (l[..., None] + (b - l[..., None]) * sat[..., None]) * np.array([.95, .945, .925], 'f4')
MASK = dict(m=(150, 326), d=(320, 180)); FINE = 3, .07      # outlines are this much finer up to this moment, for the crisp contact shadow
GATHER = .55                                       # how strongly steam gathers into wisps on a wide frame
SMOKE = np.array([.63, .455, .29])
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def grade(x, sh=.92):
    x = np.clip(x, 0, None); x = np.where(x < sh, x, sh + (1 - sh) * (1 - np.exp(-(x - sh) / (1 - sh)))); return np.where(x <= .0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - .055)
def up(a, H, W):
    h, w = a.shape[:2]
    if (h, w) == (H, W): return a
    y = np.clip((np.arange(H) + .5) * h / H - .5, 0, h - 1.001); x = np.clip((np.arange(W) + .5) * w / W - .5, 0, w - 1.001); i, j = y.astype(int), x.astype(int); f, g = (y - i)[:, None, None], (x - j)[None, :, None]
    return (a[i][:, j] * (1 - g) + a[i][:, j + 1] * g) * (1 - f) + (a[i + 1][:, j] * (1 - g) + a[i + 1][:, j + 1] * g) * f
def fbm(x, y, z, seed, oct=4): return hatgeo.noise(np.stack([x, y, np.full_like(x, z)], -1), 1., seed, oct)
def grid(s, H, W, n=240):
    A = max(1, W / H); y, x = np.meshgrid(np.linspace(0, H / W * A, int(n * H / W * A ** .5)), np.linspace(0, A, int(n * A ** .5)), indexing='ij'); c = C.camera_matrix(s, W, H) @ np.append(s['pos'], 1); c = c[:2] / c[2] / W * A; return x, y, c      # short side = 1
def vapour(x, y, t):
    """Rising, folded wisps, 0..1."""
    if x.max() > 1: x, y = x * .8 - .3, y * 1.25          # wide frame: rounder folds, or the wisps read as a curtain
    else: x = x + .42                                 # a stretch of the pattern with no plume right under the hat
    wx = fbm(x * 1.5, y * .9 + t, t * .5, 3, 3); wy = fbm(x * 1.4 + 9, y * .8 + t, t * .5, 5, 3); return smooth(fbm(x * 1.7 + 1.1 * wx, y * .75 + t * 1.4 + .8 * wy, t * .6, 9, 5), -.18, .62)
def backdrop(s, H, W):
    """Page cream with a faint pool of light and the last of the vapour, so the hat hangs in air rather than on a flat colour."""
    x, y, c = grid(s, H, W); e = 1 - C.ss(s['u'], .62, .92); g = np.exp(-((x - c[0]) ** 2 / .22 + (y - c[1] + .10) ** 2 / .30)); k = 1 - C.ss(s['u'], .34, .66)
    v = 1 + e * (.050 * g - .035 * (1 - g)) - .045 * k * (1 - vapour(x, y, s['u'] * 3.2)); return up(v[..., None], H, W) * CREAM
def clearing(s, H, W):
    """How far each pixel has turned to cream: vapour gathers behind the hat, then fills the frame."""
    m = 1 - s['room']; x, y, c = grid(s, H, W); n = vapour(x, y, s['u'] * 3.2); r = np.hypot((x - c[0]) * .8, (y - c[1] - .10) * .62)
    f = 1.80 * m ** 1.05 - .80 * r * (1 - .3 * m) + (.85 if W < H else GATHER) * (n - .5) * np.sin(np.pi * np.clip(m, 0, 1)) ** .6; f = smooth(f, 0, 1) * (1 - (1 - (smooth(y, .20, .60) if W < H else smooth(y, -.05, .45))) * (1 - smooth(m, .45 if W < H else .30, .75 if W < H else .62))); f = np.where(m > .985, f + (1 - f) * (m - .985) / .015, f); return up(f[..., None], H, W)
def compose(s, h, b=None, back=None):
    """back: a list that receives the graded background without the hat."""
    H, W = h.shape[:2]; a = np.clip(h[..., 3:4], 0, 1); bg = backdrop(s, H, W)
    if b is not None:
        b = up(b, H, W); x, y, c = grid(s, H, W); A = max(1, W / H); v = vapour(x + (.375 if W > H else 0), y, s['u'] * 3.2); side = np.exp(-((x / A - .16) / .36) ** 2) * smooth(-y, -(c[1] + .35), -(c[1] - .55)) * .9 + .12
        k = up(((.17 + .10 * (1 - smooth(s['u'], 0, .12))) * v * side * (1 - smooth(y, c[1] + .1, c[1] + .5)))[..., None], H, W); b = b + (SMOKE - b) * k; q = clearing(s, H, W); mx = 4 * q * (1 - q); bg = (np.maximum(b, 0) ** .5 * (1 - q) + bg ** .5 * q) ** 2 * (1 + mx * np.array([.03, -.005, -.10], 'f4'))      # steam in warm light goes from amber to cream, never grey
    if back is not None: back.append(grade(bg))
    out = h[..., :3] + (1 - a) * bg
    if b is not None:       # some of the steam passes in front of the hat, so it stands in the room and not on it
        m = 1 - s['room']; v2 = vapour(x * .9 + 3.1, y * .9, s['u'] * 3.2 + .7); low = smooth(y, c[1] - .55, c[1] + .25)
        w = up((np.sin(np.pi * np.clip(m, 0, 1)) ** 1.5 * (.05 + .42 * v2 ** 1.5 * (.35 + .65 * low)))[..., None], H, W); out = out + (CREAM * .92 - out) * w * a
    return grade(out)
def unpack(f):
    d = np.load(f); y, x, H, W = d['at']; o = np.zeros((H, W, 4), 'f4'); c = d['h']; o[y:y + c.shape[0], x:x + c.shape[1]] = c; return o
def box(a, k):
    """soft blur: three box passes, k = half width"""
    for _ in range(3):
        for ax in (0, 1): p = np.concatenate([np.repeat(np.take(a, [0], ax), k + 1, ax), a, np.repeat(np.take(a, [-1], ax), k, ax)], ax).cumsum(ax, dtype='f8'); n = a.shape[ax]; a = ((np.take(p, range(2 * k + 1, 2 * k + 1 + n), ax) - np.take(p, range(n), ax)) / (2 * k + 1)).astype('f4')
    return a
_logo = None
def logo():
    """Letter outlines on the hat's surface: ([[(n,3) points per contour] per letter], mean normal), in the choreography's units."""
    global _logo
    if _logo is None:
        g = hatgeo.build_grid(1400); uv = hatgeo.logo_uv(g); X = g['P'] + g['D'][None, :, None] * g['N']; js = np.where(g['part'] == 0)[0]; U = uv[:, js[0], 0]; polys, _ = hatgeo.parse_svg(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'woolen_logo.svg'))
        def at(q):
            f = np.interp(q[0], U, np.arange(len(U))); i = min(int(f), len(U) - 2); o = np.zeros(3)
            for k, w in ((i, 1 - f + i), (i + 1, f - i)): v = uv[k, js, 1]; m = np.argsort(v); o += w * np.array([np.interp(q[1], v[m], X[k, js, c][m]) for c in range(3)])
            return (o - [0, 0, 20]) * .01
        _logo = [[np.array([at(q) for q in c]) for c in L] for L in polys], at
    return _logo
def finish(h, s, u):
    """The last touches on the hat, on the full-range render: hold the highlights, bring out the felt, give the thread its sheen."""
    a = h[..., 3]; m = a > .004; y, x = np.where(m.any(1))[0], np.where(m.any(0))[0]; Y, X = slice(y[0], y[-1] + 1), slice(x[0], x[-1] + 1); c = h[Y, X]; H, W = h.shape[:2]; al = c[..., 3]; l = c[..., :3] @ np.array([.2126, .7152, .0722], 'f4') / np.maximum(al, .02); L = np.log(l + .004)
    # felt: more of its own mottling, most where the light is flattest, inside the hat
    ins = C.ss(u, .30, .42) - C.ss(u, .64, .74); amt = (.45 + 1.0 * ins) * (1 - .75 * C.ss(u, .74, .88)); f = W / 1206; w = (al > .98).astype('f4'); k1, k2 = max(1, round(1 * f)), max(3, round(9 * f)); sm = lambda k: box(L * w, k) / np.maximum(box(w, k), 1e-3); d = (sm(k1) - sm(k2)) * w; L = L + amt * .10 * np.tanh(d / .10) * box(w, 2); g = np.exp(L) - .004
    # logo: satin thread returns more light than felt, which the wide shots are too small to show by themselves
    P, _ = logo(); cam = C.camera_matrix(s, W, H); q = lambda p: (lambda z: z[:, :2] / z[:, 2:])(np.concatenate([p @ s['R'].T + s['pos'], np.ones((len(p), 1))], 1) @ cam.T); v = s['loc'] - (s['pos'] + s['R'] @ C.LOGO); face = float(smooth(np.array((s['R'] @ C.LOGO_N) @ v / np.linalg.norm(v)), .12, .40))
    sheen = 0
    if face > 0:
        im = Image.new('L', (c.shape[1] * 3, c.shape[0] * 3)); dr = ImageDraw.Draw(im); o = np.array([X.start, Y.start])
        for T in P:
            for k, t in enumerate(sorted((q(t) for t in T), key=lambda t: -np.ptp(t[:, 0]))): dr.polygon([tuple(z) for z in (t - o) * 3], fill=0 if k else 255)
        M = np.asarray(im.resize((c.shape[1], c.shape[0]), Image.BOX), 'f4') / 255; far = face * (1 - C.ss(u, .74, .90)); r = max(1, round(1.5 * f)); near = np.clip(box(M, 2 * r) * 3, 0, 1)
        g = g + (np.exp(sm(2 * r)) - .004 - g) * near * .22 * far * (1 - .7 * s['studio']); sheen = box(M, 1) * (.17 * far + .03 * face)      # and less of the dent round it, which reads as a stamp from afar
    # highlights roll off below the page's cream, so lit wool keeps its fibres
    t0, t1 = .47, .86; g = np.where(g > t0, t0 + (t1 - t0) * (1 - np.exp(-(g - t0) / (t1 - t0))), g) * (1 + sheen); o = h.copy()
    # one dye: colour follows the light, so speckle in it is only render noise, and costs the film its fibres
    hue = c[..., :3] / np.maximum(c[..., :3] @ np.array([.2126, .7152, .0722], 'f4'), 1e-4)[..., None]; kc = max(4, round(10 * f)); hue = np.where((box(w, kc) > .02)[..., None], np.stack([box(hue[..., k] * w, kc) for k in range(3)], -1) / np.maximum(box(w, kc), .02)[..., None], hue) * .85 + hue * .15
    o[Y, X, :3] = hue * (g * al)[..., None]; return o
def frame(a):
    fmt, src, dst, i, u = a; s = C.state(fmt, u); k = s['studio']; p = lambda m: '%s/%s%03d.npz' % (src, m, i); got = {m: unpack(p(m)) for m in 'TH' if os.path.exists(p(m))}
    if 'H' in got: got['H'][..., :3] *= WOOL
    h = got['H'] * (1 - k) + got['T'] * k if len(got) == 2 else (got.get('H') if 'H' in got else got['T']); b = wood(np.load(p('B'))['b'].astype('f4')) if os.path.exists(p('B')) else None
    size = tuple(n * (FINE[0] if u < FINE[1] else 1) for n in MASK[fmt])
    if b is not None:       # hat outline, so the page can move hat and room separately between frames
        Image.fromarray((np.clip(h[..., 3], 0, 1) * 255).astype(np.uint8)).resize(size, Image.BOX).save('%s/a%03d.png' % (dst, i))
    h = finish(h, s, u); back = [] if b is not None else None; im = compose(s, h, b, back)
    if back: Image.fromarray(np.clip(back[0] * 255 + .5, 0, 255).astype(np.uint8)).resize(size, Image.BOX).save('%s/b%03d.png' % (dst, i))
    rng = np.random.default_rng(i); Image.fromarray(np.clip(im * 255 + rng.random(im.shape), 0, 255).astype(np.uint8)).save('%s/%03d.png' % (dst, i), compress_level=1); return i
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    fmt, src, dst = sys.argv[1:4]; os.makedirs(dst, exist_ok=True); us = np.load(src + '/us.npy'); np.save(dst + '/us.npy', us); import time; t = time.time()
    with ProcessPoolExecutor(int(sys.argv[4]) if len(sys.argv) > 4 else 4) as ex: n = len(list(ex.map(frame, [(fmt, src, dst, i, u) for i, u in enumerate(us)])))
    print(n, 'frames %.0fs' % (time.time() - t))
