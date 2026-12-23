"""Frame schedule and motion field.
schedule(fmt) → u for every rendered frame, spaced so nothing moves further than a set distance between neighbours.
flow(fmt, u0, u1) → coarse field (GH, GW, 2): movement in frame-width units from u0 to u1, defined at the midpoint."""
import numpy as np, choreo as C, hatgeo as H
SIZE = dict(m=(1206, 2622), d=(2560, 1440)); GRID = dict(m=(18, 40), d=(40, 24))
YAW = .0105
_g = None
def hat():
    global _g
    if _g is None:
        g = H.build_grid(240); X = g['P'] + g['D'][None, :, None] * g['N']; n = np.cross(np.gradient(X, axis=1), np.roll(X, -1, 0) - np.roll(X, 1, 0)); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        if (n[:, 200] * g['N'][:, 200]).sum() < 0: n = -n
        j = np.r_[0:330:5, 330:X.shape[1]:4]; p = X[:, j].reshape(-1, 3).copy(); p[:, 2] -= 20; _g = p * .01, n[:, j].reshape(-1, 3)
    return _g
def project(s, X, W, Hh):
    q = np.concatenate([X, np.ones((len(X), 1))], 1) @ C.camera_matrix(s, W, Hh).T; return q[:, :2] / q[:, 2:], q[:, 2]
def world(s, p): return p @ s['R'].T + s['pos']
def flow(fmt, u0, u1, grid=None):
    W, Hh = SIZE[fmt]; gw, gh = grid or GRID[fmt]; s0, s1, sm = C.state(fmt, u0), C.state(fmt, u1), C.state(fmt, (u0 + u1) / 2); p, n = hat(); X = world(sm, p); q, z = project(sm, X, W, Hh); N = n @ sm['R'].T
    vis = (N * (sm['loc'] - X)).sum(1) > 0; f = project(s1, world(s1, p), W, Hh)[0] - project(s0, world(s0, p), W, Hh)[0]
    k = 4; gx, gy = gw * k, gh * k; ix = np.floor(q[:, 0] / W * gx).astype(int); iy = np.floor(q[:, 1] / Hh * gy).astype(int); ok = vis & (ix >= 0) & (ix < gx) & (iy >= 0) & (iy < gy)
    zb = np.full((gy, gx), 1e9); np.minimum.at(zb, (iy[ok], ix[ok]), z[ok]); ok &= np.where(ok, z <= zb[np.clip(iy, 0, gy - 1), np.clip(ix, 0, gx - 1)] + .12, False)
    acc = np.zeros((gy, gx, 3)); np.add.at(acc, (iy[ok], ix[ok]), np.concatenate([f[ok], np.ones((ok.sum(), 1))], 1)); cov = acc[..., 2] > 0
    if u0 < C.U_ROOM:                          # the set moves with the camera, not the hat
        yy, xx = np.meshgrid((np.arange(gy) + .5) / gy * Hh, (np.arange(gx) + .5) / gx * W, indexing='ij'); P = C.camera_matrix(sm, W, Hh); A = np.linalg.inv(P[:, :3]); d = np.stack([xx, yy, np.ones_like(xx)], -1) @ A.T; o = sm['loc']
        with np.errstate(all='ignore'): t0 = -o[2] / d[..., 2]; t1 = (4.44 - o[1]) / d[..., 1]; t2 = (-1.78 - o[1]) / d[..., 1]
        pb = o + d * t0[..., None]; bench = (t0 > 0) & (pb[..., 1] > -1.78) & (pb[..., 1] < 4.44); front = (t0 > 0) & (pb[..., 1] <= -1.78); T = np.where(bench, t0, np.where(front, t2, t1)); Y = (o + d * T[..., None]).reshape(-1, 3)
        fb = (project(s1, Y, W, Hh)[0] - project(s0, Y, W, Hh)[0]).reshape(gy, gx, 2); r = _near(cov, 5); w = np.where(cov, 0, np.clip(r - .15, 0, 1) * (1 if True else 0)) * 6; acc += np.concatenate([fb, np.ones((gy, gx, 1))], -1) * w[..., None]
    out = _fill(acc); out = out.reshape(gh, k, gw, k, 2).mean((1, 3)); return out / W, cov
def _near(m, r):
    d = np.where(m, 0., 1.); 
    for _ in range(r): e = np.pad(d, 1, mode='edge'); d = (e[1:-1, 1:-1] + e[:-2, 1:-1] + e[2:, 1:-1] + e[1:-1, :-2] + e[1:-1, 2:]) / 5; d = np.where(m, 0, d)
    return d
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
