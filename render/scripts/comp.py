"""Composite and grade. numpy + PIL only, so it runs beside the renderer.
python3 comp.py <m|d> <pass dir> <frames dir> [workers]"""
import numpy as np, os, sys, hatgeo, choreo as C
from PIL import Image
CREAM = np.array([0.9131, 0.8714, 0.8308])          # #F5F0EB in linear light
WOOL = np.array([.925, .85, .795], 'f4')                # exposure and balance of the sauna light on the wool
def wood(b): l = b @ np.array([.2126, .7152, .0722], 'f4'); return (l[..., None] + (b - l[..., None]) * .93) * np.array([.95, .945, .925], 'f4')
MASK = dict(m=(150, 326), d=(320, 180)); BACK = dict(m=(48, 104), d=(96, 54))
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
    if x.max() > 1: x, y = x * .8, y * 1.25          # wide frame: rounder folds, or the wisps read as a curtain
    wx = fbm(x * 1.5, y * .9 + t, t * .5, 3, 3); wy = fbm(x * 1.4 + 9, y * .8 + t, t * .5, 5, 3); return smooth(fbm(x * 1.7 + 1.1 * wx, y * .75 + t * 1.4 + .8 * wy, t * .6, 9, 5), -.18, .62)
def backdrop(s, H, W):
    """Page cream with a faint pool of light and the last of the vapour, so the hat hangs in air rather than on a flat colour."""
    x, y, c = grid(s, H, W); e = 1 - C.ss(s['u'], .62, .92); g = np.exp(-((x - c[0]) ** 2 / .22 + (y - c[1] + .10) ** 2 / .30)); k = 1 - C.ss(s['u'], .34, .66)
    v = 1 + e * (.050 * g - .035 * (1 - g)) - .045 * k * (1 - vapour(x, y, s['u'] * 3.2)); return up(v[..., None], H, W) * CREAM
def clearing(s, H, W):
    """How far each pixel has turned to cream: vapour gathers behind the hat, then fills the frame."""
    m = 1 - s['room']; x, y, c = grid(s, H, W); n = vapour(x, y, s['u'] * 3.2); r = np.hypot((x - c[0]) * .8, (y - c[1] - .10) * .62)
    f = 1.80 * m ** 1.05 - .80 * r * (1 - .3 * m) + .85 * (n - .5) * np.sin(np.pi * np.clip(m, 0, 1)) ** .6; f = smooth(f, 0, 1); f = np.where(m > .985, f + (1 - f) * (m - .985) / .015, f); return up(f[..., None], H, W)
def compose(s, h, b=None, back=None):
    """back: a list that receives the graded background without the hat."""
    H, W = h.shape[:2]; a = np.clip(h[..., 3:4], 0, 1); bg = backdrop(s, H, W)
    if b is not None:
        b = up(b, H, W); x, y, c = grid(s, H, W); A = max(1, W / H); v = vapour(x, y, s['u'] * 3.2); side = np.exp(-((x / A - .16) / .36) ** 2) * smooth(-y, -(c[1] + .35), -(c[1] - .55)) * .9 + .12
        k = up(((.17 + .10 * (1 - smooth(s['u'], 0, .12))) * v * side * (1 - smooth(y, c[1] + .1, c[1] + .5)))[..., None], H, W); b = b + (SMOKE - b) * k; q = clearing(s, H, W); bg = (np.maximum(b, 0) ** .5 * (1 - q) + bg ** .5 * q) ** 2      # even steps to the eye
    if back is not None: back.append(grade(bg))
    return grade(h[..., :3] + (1 - a) * bg)
def unpack(f):
    d = np.load(f); y, x, H, W = d['at']; o = np.zeros((H, W, 4), 'f4'); c = d['h']; o[y:y + c.shape[0], x:x + c.shape[1]] = c; return o
def frame(a):
    fmt, src, dst, i, u = a; s = C.state(fmt, u); k = s['studio']; p = lambda m: '%s/%s%03d.npz' % (src, m, i); got = {m: unpack(p(m)) for m in 'TH' if os.path.exists(p(m))}
    if 'H' in got: got['H'][..., :3] *= WOOL
    h = got['H'] * (1 - k) + got['T'] * k if len(got) == 2 else (got.get('H') if 'H' in got else got['T']); b = wood(np.load(p('B'))['b'].astype('f4')) if os.path.exists(p('B')) else None
    if b is not None:       # hat outline, so the page can move hat and room separately between frames
        Image.fromarray((np.clip(h[..., 3], 0, 1) * 255).astype(np.uint8)).resize(MASK[fmt], Image.BOX).save('%s/a%03d.png' % (dst, i))
    back = [] if b is not None else None; im = compose(s, h, b, back)
    if back: Image.fromarray(np.clip(back[0] * 255 + .5, 0, 255).astype(np.uint8)).resize(BACK[fmt], Image.BOX).save('%s/b%03d.png' % (dst, i))
    rng = np.random.default_rng(i); Image.fromarray(np.clip(im * 255 + rng.random(im.shape), 0, 255).astype(np.uint8)).save('%s/%03d.png' % (dst, i), compress_level=1); return i
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    fmt, src, dst = sys.argv[1:4]; os.makedirs(dst, exist_ok=True); us = np.load(src + '/us.npy'); np.save(dst + '/us.npy', us); import time; t = time.time()
    with ProcessPoolExecutor(int(sys.argv[4]) if len(sys.argv) > 4 else 4) as ex: n = len(list(ex.map(frame, [(fmt, src, dst, i, u) for i, u in enumerate(us)])))
    print(n, 'frames %.0fs' % (time.time() - t))
