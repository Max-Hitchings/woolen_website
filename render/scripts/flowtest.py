"""Predict a rendered frame from its neighbours as the shader does (without its background correction), and score it. python3 flowtest.py <m|d> <frames dir> <i,i,...> [out.png]"""
import sys, os, numpy as np, motion
from PIL import Image
def spline(f, H, W):
    """bicubic B-spline upsample of (gh,gw,2) to (H,W,2), as the shader samples it."""
    def ax(n, N):
        q = (np.arange(N) + .5) / N * n - .5; i = np.floor(q).astype(int); t = q - i; w = np.stack([(1 - t) ** 3 / 6, (4 - 6 * t * t + 3 * t ** 3) / 6, 0 * t, t ** 3 / 6]); w[2] = 1 - w.sum(0); M = np.zeros((N, n))
        for k in range(4): np.add.at(M, (np.arange(N), np.clip(i - 1 + k, 0, n - 1)), w[k])
        return M
    return np.einsum('yj,jic,xi->yxc', ax(f.shape[0], H), f, ax(f.shape[1], W))
def samp(a, x, y):
    H, W = a.shape[:2]; x = np.clip(x, 0, W - 1.001); y = np.clip(y, 0, H - 1.001); i, j = y.astype(int), x.astype(int); f, g = (y - i)[..., None], (x - j)[..., None]
    return (a[i, j] * (1 - g) + a[i, j + 1] * g) * (1 - f) + (a[i + 1, j] * (1 - g) + a[i + 1, j + 1] * g) * f
def st(x, a, b): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def within(p, H, W): x, y = (p[0] + .5) / W, (p[1] + .5) / H; return (st(x, 0, .015) * st(1 - x, 0, .015) * st(y, 0, .015) * st(1 - y, 0, .015) + 1e-3)[..., None]
def mid(A, B, f, t=.5, ma=None, mb=None):
    """f = (hat field, set field); ma, mb = low-res hat outlines of the two frames."""
    H, W = A.shape[:2]; yy, xx = np.mgrid[:H, :W].astype('f4'); d = spline(f[0], H, W) * W; pa, pb = (xx - d[..., 0] * t, yy - d[..., 1] * t), (xx + d[..., 0] * (1 - t), yy + d[..., 1] * (1 - t)); ia, ib = (1 - t) * within(pa, H, W), t * within(pb, H, W); hat = (samp(A, *pa) * ia + samp(B, *pb) * ib) / (ia + ib)
    if ma is None or f[1] is None: return hat
    h, w = ma.shape; M = lambda m, p: samp(m[..., None], (p[0] + .5) * w / W - .5, (p[1] + .5) * h / H - .5)
    d = spline(f[1], H, W) * W; qa, qb = (xx - d[..., 0] * t, yy - d[..., 1] * t), (xx + d[..., 0] * (1 - t), yy + d[..., 1] * (1 - t)); wa = (1 - t) * (1 - st(M(ma, qa), 0, .12)) + 1e-4; wb = t * (1 - st(M(mb, qb), 0, .12)) + 1e-4
    a = st(M(ma, pa) * (1 - t) + M(mb, pb) * t, .02, .35); return (samp(A, *qa) * wa + samp(B, *qb) * wb) / (wa + wb) * (1 - a) + hat * a
if __name__ == '__main__':
    fmt, d, ids = sys.argv[1:4]; us = np.load(d + '/us.npy'); rd = lambda i: np.asarray(Image.open(d + '/%03d.png' % i).convert('RGB').reduce(int(os.environ.get('REDUCE', 1))), 'f4'); rows = []; mp = lambda i: d + '/a%03d.png' % i; mk = lambda i: np.asarray(Image.open(mp(i)), 'f4') / 255 if os.path.exists(mp(i)) else None
    for i in map(int, ids.split(',')):
        t = (us[i] - us[i - 1]) / (us[i + 1] - us[i - 1]); P = mid(rd(i - 1), rd(i + 1), motion.flow(fmt, us[i - 1], us[i + 1]), t, mk(i - 1), mk(i + 1)); R = rd(i); e = np.abs(P - R).mean(-1); print(i, 'u %.3f' % us[i], 'mean err %.2f' % e.mean(), 'p99.5 %.1f' % np.percentile(e, 99.5)); rows.append(np.concatenate([R, P, np.repeat(np.clip(e * 4, 0, 255)[..., None], 3, -1)], 1))
    if len(sys.argv) > 4: Image.fromarray(np.concatenate(rows, 0).clip(0, 255).astype('u1')).save(sys.argv[4])
