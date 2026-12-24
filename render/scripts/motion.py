"""Frame schedule and motion field.
schedule(fmt) → u for every rendered frame, spaced so nothing moves further than a set distance between neighbours.
flow(fmt, u0, u1) → coarse fields (GH, GW, 2) of the hat, the set and the inside of the hat: movement in frame-width units from u0 to u1, at the midpoint.
layers(fmt, u, w, h) → where the picture shows the outside of the hat (1) or the inside (0)."""
import numpy as np, choreo as C, hatgeo as H
SIZE = dict(m=(1206, 2622), d=(2560, 1440)); GRID = dict(m=(36, 78), d=(80, 45)); ROOM = dict(m=(24, 52), d=(52, 30)); EDGE = 20; SEAM = 250
YAW = .0105
U_IN = .72       # by now the brim has turned to the camera and the inside is out of sight for good
_g = _seam = _kind = None
def hat():
    global _g
    if _g is None:
        g = H.build_grid(240); X = g['P'] + g['D'][None, :, None] * g['N']; n = np.cross(np.gradient(X, axis=1), np.roll(X, -1, 0) - np.roll(X, 1, 0)); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        if (n[:, 200] * g['N'][:, 200]).sum() < 0: n = -n
        j = np.r_[0:330:5, 330:X.shape[1]:4]; p = X[:, j].reshape(-1, 3).copy(); p[:, 2] -= 20; _g = p * .01, n[:, j].reshape(-1, 3); _g[0].flags.writeable = False
        global _seam, _kind; _kind = kind(g, j); _seam = (np.broadcast_to(g['part'][j] == 0, X[:, j].shape[:2]) & (np.abs(g['A'][:, j] - H.STITCH_A) < 1.2)).ravel()      # felt either side of the outer stitch line
    return _g
def kind(g, j=slice(None)):
    """(0 outside, 1 lip, 2 inside; which way each point faces round the hat), for the points of a grid"""
    q = np.broadcast_to(np.select([g['part'][j] == 0, g['part'][j] < 4], [0, 1], 2), (len(g['th']), len(g['part'][j]))).ravel(); a = np.repeat(g['th'], len(g['part'][j])); return q, np.stack([np.cos(a), np.sin(a), 0 * a], 1).astype('f4')
def outer(s, k, slack=0.):
    """(outside, inside). The near half of the lip goes with the outside: it hides the inside and turns the other way. slack lets both share the lip where they meet."""
    q, a = k; c = s['loc'] - s['pos']; d = a @ s['R'].T @ (c / np.linalg.norm(c)); return (q == 0) | (q == 1) & (d > -slack), (q == 2) | (q == 1) & (d < slack)
_solid = _skind = None
def solid():
    """The hat again as a closed sheet of points, with no gap at any size it is shown: what hides behind it is hidden."""
    global _solid, _skind
    if _solid is None: g = H.build_grid(1920); _skind = kind(g); p = (g['P'] + g['D'][None, :, None] * g['N']).reshape(-1, 3); p[:, 2] -= 20; _solid = (p * .01).astype('f4')
    return _solid
def depth(s, W, Hh, gx, gy):
    """distance to the nearest part of the hat in every cell"""
    q, z = project(s, world(s, solid()), W, Hh); ix = np.floor(q[:, 0] / W * gx).astype(int); iy = np.floor(q[:, 1] / Hh * gy).astype(int); k = (ix >= 0) & (ix < gx) & (iy >= 0) & (iy < gy); d = np.full((gy, gx), 1e9); np.minimum.at(d, (iy[k], ix[k]), z[k]); return d
def project(s, X, W, Hh):
    q = np.concatenate([X, np.ones((len(X), 1))], 1) @ C.camera_matrix(s, W, Hh).T; return q[:, :2] / q[:, 2:], q[:, 2]
def world(s, p): return p @ s['R'].T + s['pos']
def flow(fmt, u0, u1, grid=None):
    W, Hh = SIZE[fmt]; gw, gh = grid or GRID[fmt]; s0, s1, sm = C.state(fmt, u0), C.state(fmt, u1), C.state(fmt, (u0 + u1) / 2); p, n = hat(); X = world(sm, p); q, z = project(sm, X, W, Hh); N = n @ sm['R'].T
    vis = (N * (sm['loc'] - X)).sum(1) > 0; f = project(s1, world(s1, p), W, Hh)[0] - project(s0, world(s0, p), W, Hh)[0]
    k = 4; gx, gy = gw * k, gh * k; ix = np.floor(q[:, 0] / W * gx).astype(int); iy = np.floor(q[:, 1] / Hh * gy).astype(int); ok = vis & (ix >= 0) & (ix < gx) & (iy >= 0) & (iy < gy)
    zb = depth(sm, W, Hh, gx, gy); ok &= np.where(ok, z <= zb[np.clip(iy, 0, gy - 1), np.clip(ix, 0, gx - 1)] + .12, False)
    V = sm['loc'] - X; mu = np.abs((N * V).sum(1)) / np.linalg.norm(V, axis=1); far = project(sm, X + .02 * N, W, Hh)[0] - q; far = far / np.maximum(np.hypot(*far.T), 1e-6)[:, None]      # which way is across the outline
    def fit(ok):
        """The field for a set of visible points. The outline moves with the wool that is just turning out of sight there,
        not with the wool beside it, so those points count most; otherwise the hat's edge ghosts between frames."""
        cell = iy[ok] * gx + ix[ok]; acc = np.stack([np.bincount(cell, w, gx * gy) for w in (f[ok, 0], f[ok, 1], np.ones(ok.sum()))], 1).reshape(gy, gx, 3); solid = ~_grow(~_grow(acc[..., 2] > 0, 1), 1); rim = _grow(~solid, 2)[iy[ok], ix[ok]] & (mu[ok] < .3)
        base = _fill(acc).reshape(gh, k, gw, k, 2).mean((1, 3)) / W; pt = q[ok] / [W, Hh]; bx, wx = _basis(pt[:, 0], gw); by, wy = _basis(pt[:, 1], gh)      # start from the plain average, correct it where the hat is
        return base + _fit(pt, f[ok] / W - np.einsum('nj,njic,ni->nc', wy, base[by[:, :, None], bx[:, None]], wx), np.where(_seam[ok], SEAM, 1.) / np.bincount(cell, minlength=gx * gy)[cell], np.where(rim, EDGE, 0.)[:, None] ** .5 * far[ok], gw, gh)
    # Once the set is gone and the hat tips, its inside shows. It turns the other way, so it gets a field of its own.
    if u1 >= C.U_ROOM:
        a, b = outer(sm, _kind, .3); shown = lambda s: (layers(fmt, (s['u']), gw * 4, gh * 4) < .5).any()
        if u0 > U_IN or not (shown(s0) or shown(s1)): return fit(ok), None, None
        return fit(ok & a), None, fit((ok | (_kind[0] == 1) & (ix >= 0) & (ix < gx) & (iy >= 0) & (iy < gy)) & b)      # with the far lip even where the near one still covers it, so the first sliver has a motion
    out = fit(ok); gw, gh = ROOM[fmt] if grid is None else grid; gx, gy = gw * k, gh * k
    # the set moves with the camera, not the hat, so it gets a field of its own
    yy, xx = np.meshgrid((np.arange(gy) + .5) / gy * Hh, (np.arange(gx) + .5) / gx * W, indexing='ij'); P = C.camera_matrix(sm, W, Hh); A = np.linalg.inv(P[:, :3]); d = np.stack([xx, yy, np.ones_like(xx)], -1) @ A.T; o = sm['loc']
    with np.errstate(all='ignore'): t0 = -o[2] / d[..., 2]; t1 = (4.44 - o[1]) / d[..., 1]; t2 = (-1.78 - o[1]) / d[..., 1]
    pb = o + d * t0[..., None]; bench = (t0 > 0) & (pb[..., 1] > -1.78) & (pb[..., 1] < 4.44); front = (t0 > 0) & (pb[..., 1] <= -1.78); T = np.where(bench, t0, np.where(front, t2, t1)); Y = (o + d * T[..., None]).reshape(-1, 3)
    return out, (project(s1, Y, W, Hh)[0] - project(s0, Y, W, Hh)[0]).reshape(gh, k, gw, k, 2).mean((1, 3)) / W, None
_sheet = None
def sheet():
    """twice as fine again, so that at any size no far point shows through a gap in the near side"""
    global _sheet
    if _sheet is None:
        g = H.build_grid(1920); p = (g['P'] + g['D'][None, :, None] * g['N']) - [0, 0, 20]; q, a = (v.reshape(*p.shape[:2], -1) for v in kind(g)); half = lambda v: np.stack([v, (v + np.roll(v, -1, 0)) / 2], 1).reshape(-1, *v.shape[1:]); mid = lambda v: np.concatenate([v, (v[:, :-1] + v[:, 1:]) / 2], 1)
        n = np.repeat(q[:1], 2 * len(q), 0); _sheet = mid(half(p * .01)).reshape(-1, 3).astype('f4'), (np.concatenate([n, n[:, :-1]], 1).ravel(), mid(half(a)).reshape(-1, 3).astype('f4')), mid(half(g['N'])).reshape(-1, 3).astype('f4')
    return _sheet
def layers(fmt, u, w, h, k=3):
    W, Hh = SIZE[fmt]; s = C.state(fmt, u); p, kd, nn = sheet(); X = world(s, p); q, z = project(s, X, W, Hh); back = (kd[0] == 0) & (((nn @ s['R'].T) * (s['loc'] - X)).sum(1) < 0)      # the far side's outer face cannot be seen
    gx, gy = w * k, h * k; ix = np.floor(q[:, 0] / W * gx).astype(int); iy = np.floor(q[:, 1] / Hh * gy).astype(int); m = np.where((ix >= 0) & (ix < gx) & (iy >= 0) & (iy < gy) & ~back)[0]; m = m[np.argsort(-z[m], kind='stable')]
    a = np.zeros((gy, gx), int); a[iy[m], ix[m]] = 2 - outer(s, kd)[0][m]; out, ins = a == 1, a == 2
    if ins.any(): ins |= (np.cumsum((a > 0)[::-1], 0)[::-1] == 0) & (a > 0).any(0)      # under the hat it is always the inside that moves, so a sliver of it does not break up
    for _ in range(60): free = ~(out | ins); a, b = _grow(out, 1) & free, _grow(ins, 1) & free; out |= a & ~b; ins |= b      # the air beside the hat moves with the part it touches
    return (~ins).reshape(h, k, w, k).mean((1, 3))
def _grow(m, k):
    for _ in range(k): p = np.pad(m, 1); m = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return m
def _basis(x, n):
    """cubic B-spline weights as the shader samples them: (len(x), 4) indices and weights."""
    t = x * n - .5; i = np.floor(t).astype(int); t = t - i; w = np.stack([(1 - t) ** 3, 4 - 6 * t * t + 3 * t ** 3, 1 + 3 * t + 3 * t * t - 3 * t ** 3, t ** 3], 1) / 6; return np.clip(i[:, None] + np.arange(-1, 3), 0, n - 1), w
_reg = {}
def _smooth(gw, gh):
    """what bending the field costs, as a dense matrix"""
    if (gw, gh) not in _reg:
        d = lambda n: -2 * np.eye(n) + np.eye(n, k=1) + np.eye(n, k=-1) + np.diag(np.r_[1, np.zeros(n - 2), 1]); L = np.kron(np.eye(gh), d(gw)) + np.kron(d(gh), np.eye(gw)); g = lambda n: (np.eye(n) - np.eye(n, k=1))[:-1]; G = np.concatenate([np.kron(np.eye(gh), g(gw)), np.kron(g(gh), np.eye(gw))]); _reg[gw, gh] = L.T @ L + .15 * G.T @ G      # the second part stops it running away beyond the hat
    return _reg[gw, gh]
def _fit(p, f, w, e, gw, gh, smooth=.3, hold=.05):
    """least squares; w weighs every point (the stitch line most: the eye follows it), e adds weight to the movement across the outline only."""
    ix, wx = _basis(p[:, 0], gw); iy, wy = _basis(p[:, 1], gh); n = gw * gh; K = (iy[:, :, None] * gw + ix[:, None]).reshape(-1, 16); B = (wy[:, :, None] * wx[:, None]).reshape(-1, 16)
    P = lambda v, m=slice(None): np.bincount((K[m][:, :, None] * n + K[m][:, None]).ravel(), (B[m][:, :, None] * B[m][:, None] * v[m][:, None, None]).ravel(), n * n).reshape(n, n); R = lambda v: np.bincount(K.ravel(), (B * v[:, None]).ravel(), n)
    m = np.abs(e).sum(1) > 0; S = smooth * _smooth(gw, gh) + hold * np.eye(n); D = P(w) + S; g = (e * f).sum(1); x = P(w * e[:, 0] * e[:, 1], m); M = np.block([[D + P(w * e[:, 0] ** 2, m), x], [x, D + P(w * e[:, 1] ** 2, m)]])
    b = np.concatenate([R(w * (f[:, k] + e[:, k] * g)) for k in (0, 1)]); return np.linalg.solve(M, b).reshape(2, gh, gw).transpose(1, 2, 0)
def _fill(a):
    """push-pull: average known motion outward into empty cells."""
    h, w = a.shape[:2]
    if min(h, w) <= 2: s = a.sum((0, 1)); return np.broadcast_to(s[:2] / max(s[2], 1e-9), (h, w, 2)).copy()
    p = np.pad(a, ((0, h % 2), (0, w % 2), (0, 0)), mode='edge'); c = p[0::2, 0::2] + p[1::2, 0::2] + p[0::2, 1::2] + p[1::2, 1::2]; c = c / np.maximum(c[..., 2:], 1); lo = _fill(c)
    y = np.clip((np.arange(h) + .5) / 2 - .5, 0, lo.shape[0] - 1.001); x = np.clip((np.arange(w) + .5) / 2 - .5, 0, lo.shape[1] - 1.001); i, j = y.astype(int), x.astype(int); f, g = (y - i)[:, None, None], (x - j)[None, :, None]; i1, j1 = np.minimum(i + 1, lo.shape[0] - 1), np.minimum(j + 1, lo.shape[1] - 1)
    u = (lo[i][:, j] * (1 - g) + lo[i][:, j1] * g) * (1 - f) + (lo[i1][:, j] * (1 - g) + lo[i1][:, j1] * g) * f; k = np.minimum(a[..., 2:], 1); return np.where(a[..., 2:] > 1e-6, a[..., :2] / np.maximum(a[..., 2:], 1e-6), 0) * k + u * (1 - k)
def speed(fmt, n=400):
    W, Hh = SIZE[fmt]; p, nn = hat(); u = np.linspace(0, 1, n + 1); v = []
    for a, b in zip(u[:-1], u[1:]):
        s0, s1 = C.state(fmt, a), C.state(fmt, b); X = world(s0, p); q, _ = project(s0, X, W, Hh); r, _ = project(s1, world(s1, p), W, Hh); m = ((nn @ s0['R'].T) * (s0['loc'] - X)).sum(1) > .15; m &= (q[:, 0] > 0) & (q[:, 0] < W) & (q[:, 1] > 0) & (q[:, 1] < Hh)
        v.append(np.percentile(np.hypot(*(r - q)[m].T), 90) / W + .0020 * 400 / n); v[-1] = max(v[-1], (s1['yaw'] - s0['yaw']) * YAW)     # floors keep light changes and the turn well sampled
    return u, np.array(v)
def schedule(fmt, step):
    u, v = speed(fmt); c = np.concatenate([[0], np.cumsum(v)]); n = int(np.ceil(c[-1] / step)) + 1; return np.interp(np.linspace(0, c[-1], n), c, u), u, c
if __name__ == '__main__':
    import sys, time
    for fmt in 'md':
        t = time.time(); W = SIZE[fmt][0]
        for st in (.028, .036, .045): us, u, c = schedule(fmt, st); print(fmt, 'step', st, 'frames', len(us), 'total travel in widths %.2f' % c[-1])
        f, cov = flow(fmt, us[60], us[61]); print('flow', f.shape, np.abs(f).max(), 'max yaw/frame', max(np.diff([C.state(fmt, x)['yaw'] for x in us])).round(2), '%.1fs' % (time.time() - t))
