"""The live hat (components/pick-up.tsx): shape, light and threads, from the same pattern as the renders.
python live_hat.py -> public/hat/hat.bin wool.avif and press.webp   (after live_tile.py; needs `pip install bpy numpy scipy pillow`)
The page's axes: x to the viewer's right, y up, z towards the viewer, in mm. The hat is the same on all four sides,
so a quarter of it is stored and lib/hat-model.ts mirrors the rest."""
import json, os, sys, numpy as np
import bpy                                                  # mathutils only exists once bpy is loaded
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import hatgeo as H
WORK, PUB = os.path.join(HERE, '../work/live'), os.path.join(HERE, '../../public/hat'); os.makedirs(PUB, exist_ok=True); os.makedirs(WORK, exist_ok=True)
Q, QL = 64, 16                                              # columns to a quarter turn: shape, light
MID = 30.                                                   # CAD height that becomes y = 0
page = lambda P: np.stack([-P[..., 0], P[..., 2] - MID, P[..., 1]], -1); turn = lambda N: np.stack([-N[..., 0], N[..., 2], N[..., 1]], -1)

# ---------------------------------------------------------------- shape
g = H.build_grid(1600); A, part, D = g['A'], g['part'], g['D']; a0 = A[0]
def pick():
    keep = []
    want = lambda p, vals: [int(np.where(part == p)[0][np.argmin(abs(a0[part == p] - v))]) for v in vals]
    top = np.where((part == 0) & (a0 >= 45))[0]; keep += list(top[np.unique(np.linspace(0, len(top) - 1, 40).round().astype(int))])
    keep += want(0, [41, 37, 33, 29, 25, 21, 18, 15.5, 13, 11, 9.4, 8.4, 7.9, 7.5, 7.2, 6.95, 6.75, 6.6, 6.45, 6.25, 6.0, 5.7, 5.3, 4.8, 4, 3.3, 2.8])
    f = np.where(part == 1)[0]; keep += list(f[np.linspace(0, len(f) - 1, 12).round().astype(int)])
    keep += want(2, [3.4, 4.6, 5.4, 6, 6.4, 6.8, 7.2, 7.8, 9, 10.4]); s = np.where(part == 3)[0]; keep += list(s[::3])
    i = np.where(part == 4)[0]; keep += list(i[[0, 1, 2]]); lo = i[(a0[i] > 12.5) & (a0[i] < 45)]; keep += list(lo[np.linspace(2, len(lo) - 1, 8).round().astype(int)])
    hi = i[a0[i] >= 45]; keep += list(hi[np.linspace(1, len(hi) - 1, 30).round().astype(int)]); return np.unique(keep)
rows = pick(); R = len(rows)
da = A - H.STITCH_A; groove = np.exp(-(da / .55) ** 2) * .36 + np.exp(-(da / 1.7) ** 2) * .24
roll = np.where(A < H.STITCH_A, np.sin(np.clip(A / H.STITCH_A, 0, 1) * np.pi), 0) * .22
inner = np.arange(len(part)) > np.where(part == 1)[0].mean()
disp = (part == 0) * (roll - groove) + ((part == 1) & ~inner) * roll - ((part == 1) & inner) * roll * .5 + (part == 2) * (groove * 1.35 - roll * .5)
V = g['P'] + (D[None] + disp)[..., None] * g['N']
phi = g['phi']; ref = int(np.argmin(abs(a0 - 30) + 99 * (part != 0)))
def quarter(n):
    """Columns from the front (0) to the side (n), evenly spaced along the hat."""
    m = (phi >= 0) & (phi <= np.pi / 2 + .02); X = V[m][:, ref]; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]); end = np.interp(np.pi / 2, phi[m], s)
    return np.interp(np.linspace(0, end, n + 1), s, phi[m]), end * 4
at = lambda F, p: np.stack([[np.interp(p, phi, F[:, r, c]) for c in range(3)] for r in rows]).transpose(0, 2, 1)     # rows, cols, xyz
pq, girth = quarter(Q); X = page(at(V, pq)); X[:, 0, 0] = 0; X[:, -1, 2] = 0; X[0, :, [0, 2]] = 0; X[-1, :, [0, 2]] = 0
def full(F, odd=(0, 2), n=Q):
    """Mirror a quarter to the whole way round, starting at the front and turning to the right."""
    c = np.arange(4 * n); k = c % (2 * n); q = np.where(k <= n, k, 2 * n - k); sz = np.where((c > n) & (c < 3 * n), -1, 1); sx = np.where(c > 2 * n, -1, 1)
    G = F[:, q].copy(); G[..., odd[0]] *= sx; G[..., odd[1]] *= sz; return G
W = full(X); C = 4 * Q
du = np.roll(W, -1, 1) - np.roll(W, 1, 1); dv = np.gradient(W, axis=0); N = np.cross(dv, du); N[0] = [0, 1, 0]; N[-1] = [0, -1, 0]; N[-2] = [0, -1, 0]; N[1] = [0, 1, 0]
N /= np.linalg.norm(N, axis=-1, keepdims=True); print('rows', R, 'size', np.ptp(W, axis=(0, 1)), 'outward', N[10, 0], N[40, 0])

# ---------------------------------------------------------------- light: how much of the sky every spot sees, and what the wool passes on
def sh(d):
    x, y, z = d[..., 0], d[..., 1], d[..., 2]; o = np.ones_like(x)
    return np.stack([.282095 * o, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y),
                     .590044 * y * (3 * x * x - y * y), 2.890611 * x * y * z, .457046 * y * (5 * z * z - 1), .373176 * z * (5 * z * z - 3), .457046 * x * (5 * z * z - 1), 1.445306 * z * (x * x - y * y), .590044 * x * (x * x - 3 * y * y)], -1)
PX = np.array([1, 1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1, 1, -1, 1, -1]); PZ = np.array([1, 1, -1, 1, 1, -1, 1, -1, 1, 1, -1, 1, -1, 1, -1, 1])
i, j = np.meshgrid(np.arange(R - 1), np.arange(C), indexing='ij'); a = i * C + j; b = i * C + (j + 1) % C
F = np.concatenate([np.stack([a, a + C, b], -1).reshape(-1, 3), np.stack([b, a + C, b + C], -1).reshape(-1, 3)])
tree = BVHTree.FromPolygons(W.reshape(-1, 3).tolist(), F.tolist()); owner = np.concatenate([a.ravel(), a.ravel()])
S = 768; u = (np.arange(S) + .5) / S; z = 1 - 2 * u; th = np.arange(S) * 2.399963; dirs = np.stack([np.sqrt(1 - z * z) * np.cos(th), z, np.sqrt(1 - z * z) * np.sin(th)], -1); Y = sh(dirs)
WRAP, ALB = .22, .58
cols = np.arange(QL + 1) * (Q // QL); P0, N0 = W[:, cols], N[:, cols]; T0 = np.zeros((R, QL + 1, 16)); hits = {}
for r in range(R):
    for c in range(QL + 1):
        n = N0[r, c]; w = np.clip((dirs @ n + WRAP) / (1 + WRAP), 0, None) * 4 * np.pi / S; w /= w.sum() ; o = Vector(P0[r, c] + n * .35); seen = np.zeros(S); h = []
        for k in np.where(w > 0)[0]:
            q = tree.ray_cast(o, Vector(dirs[k]))
            if q[0] is None: seen[k] = 1
            else: h.append((k, owner[q[2]]))
        T0[r, c] = (w * seen) @ Y; hits[r, c] = (w, h)
def spread(T):
    """Light coefficients for every column, from a quarter."""
    c = np.arange(C); k = c % (2 * Q); q = np.where(k <= Q, k, 2 * Q - k) / (Q // QL); lo = np.minimum(q.astype(int), QL - 1); f = (q - lo)[None, :, None]; G = T[:, lo] * (1 - f) + T[:, lo + 1] * f
    return G * np.where(((c > Q) & (c < 3 * Q))[None, :, None], PZ, 1) * np.where((c > 2 * Q)[None, :, None], PX, 1)
T = T0.copy()
for _ in range(3):
    G = spread(T).reshape(-1, 16); T = T0.copy()
    for (r, c), (w, h) in hits.items():
        if h: k, v = np.array(h).T; T[r, c] += ALB * w[k] @ G[v]
G0 = 1 - T0[..., 0] / T[..., 0]; T *= 1 - .5 * np.exp(-((a0[rows] - H.STITCH_A) / .55) ** 2)[:, None, None] * np.isin(part[rows], (0, 2))[:, None, None]      # the stitch line lies in a hollow
glow = np.clip(G0, 0, 1); T[0] = T[1]; T[-1] = T[-2]
print('light', T[..., 0].min(), T[..., 0].max(), 'glow', glow.max())

# ---------------------------------------------------------------- threads
polys, width = H.parse_svg(os.path.join(HERE, 'woolen_logo.svg')); g['uv'] = H.logo_uv(g); js = np.where(part == 0)[0]
base = g['P'] + H.D_OUT * g['N']; front = np.where(abs(phi) < .3)[0]; ub = g['uv'][front][:, js[0], 0]; rowpos = np.arange(R)
def on(q):
    out = []
    for s, v in q:
        x = np.interp(s, ub, np.arange(len(ub))); k = min(int(x), len(ub) - 2); f = x - k; p = 0; n = 0; aa = 0
        for o, w in ((k, 1 - f), (k + 1, f)):
            t = front[o]; vs = g['uv'][t, js, 1]; e = np.interp(-v, -vs, np.arange(len(js))); e0 = min(int(e), len(js) - 2)
            for m, w2 in ((e0, 1 - e + e0), (e0 + 1, e - e0)): p = p + w * w2 * base[t, js[m]]; n = n + w * w2 * g['N'][t, js[m]]; aa += w * w2 * A[t, js[m]]
        out.append(np.concatenate([page(p), turn(n) / np.linalg.norm(n), [aa]]))
    return np.array(out)
rng = np.random.default_rng(7528); arow = a0[rows]; outer = part[rows] == 0
row_of = lambda aa: np.interp(-aa, -arow[outer], rowpos[outer])
rungs = H.satin_rungs(polys, .17); p0, p1 = np.array([r[0] for r in rungs]), np.array([r[1] for r in rungs]); d = p1 - p0; d /= np.linalg.norm(d, axis=1, keepdims=True)
over = .05 + rng.normal(0, .03, (len(d), 1)); s0, s1 = on(p0 - d * over), on(p1 + d * over); M = len(s0)
satin = np.concatenate([s0[:, :3], s1[:, :3], (s0[:, 3:6] + s1[:, 3:6]) / 2], 1); srow = row_of((s0[:, 6] + s1[:, 6]) / 2)
def stitches(face, lift):
    k = js[np.argmin(abs(a0[js] - H.STITCH_A))] if face == 0 else np.where(part == 2)[0][np.argmin(abs(a0[part == 2] - H.STITCH_A))]
    P = page(V[:, k]); Nn = turn(g['N'][:, k]) * (1 if face == 0 else -1); P = np.concatenate([P, P[:1]]); Nn = np.concatenate([Nn, Nn[:1]]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    n = 299; s = np.arange(n)[:, None] + np.array([.03, .97, .5]) + rng.normal(0, .012, (n, 3)); s = s * L[-1] / n; at = lambda F, x: np.stack([np.interp(x, L, F[:, c]) for c in range(3)], -1)
    nn = at(Nn, s[:, 2]); return np.concatenate([at(P, s[:, 0]) + nn * lift, at(P, s[:, 1]) + nn * lift, nn], 1), np.full(n, float(np.argmin(abs(rows - k)) - 7)), n
so, ro, n0 = stitches(0, .02); si, ri, n1 = stitches(2, .02); print('threads', M, n0, n1)
TH = np.concatenate([satin, so, si]); TR = np.concatenate([srow, ro, ri]); shade = np.clip(rng.normal(1, .035, len(TH)), .85, 1.15)

# ---------------------------------------------------------------- pack
sc = np.abs(T).max((0, 1)); head = dict(rows=R, quarter=Q, light=QL, girth=round(float(girth), 2), satin=M, stitches=len(TH) - M, scale=[round(float(v), 5) for v in sc], logo=[round(float(v), 3) for v in (ub[0], ub[-1])])
i16 = lambda v, k: np.clip((v * k).round(), -32767, 32767).astype('<i2').tobytes(); i8 = lambda v: np.clip((v * 127).round(), -127, 127).astype('i1').tobytes()
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 2) % 4)
blob = np.uint16(len(h)).tobytes() + h + i16(X, 200) + i16(TH[:, :6], 200) + i8(TH[:, 6:]) + (shade * 128).round().astype('u1').tobytes() + (TR * 2).round().astype('u1').tobytes() + i8(T / sc) + (glow * 255).round().astype('u1').tobytes()
open(os.path.join(PUB, 'hat.bin'), 'wb').write(blob); print('hat.bin', len(blob), head)
np.savez(os.path.join(WORK, 'hat.npz'), W=W, N=N, L=spread(T), glow=glow, TH=TH, TR=TR, shade=shade, M=M, arow=arow, part=part[rows], girth=girth)

# the wool, and the hollow that the embroidery presses
a, b = np.load(os.path.join(WORK, 'tile_shade.npy')), np.load(os.path.join(WORK, 'tile_height.npy'))
from scipy.ndimage import gaussian_filter
a = a / (.45 + .55 * gaussian_filter(a, 60, mode='wrap') / a.mean()); a = np.clip(.5 * a / a.mean(), 0, 1); b = np.clip(b * 1.45, 0, 1) ** .5
Image.fromarray((np.concatenate([a, b]) * 255).round().astype('u1')).convert('L').save(os.path.join(PUB, 'wool.avif'), quality=42)
gx, gy = np.meshgrid(np.linspace(-20, 20, 640), np.linspace(12, -4, 256)); sd = H.seg_dist(np.stack([gx, gy], -1), polys)
Image.fromarray((np.clip(sd / 2 * .5 + .5, 0, 1) * 255).round().astype('u1')).save(os.path.join(PUB, 'press.webp'), quality=70, method=6)
for f in sorted(os.listdir(PUB)): print(f, os.path.getsize(os.path.join(PUB, f)))
