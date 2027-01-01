"""Woolen BXC2-R02 hat as analytic geometry (numpy only, millimetres).

CAD frame: +Y front, -X is the viewer's right when facing the logo, +Z up.
The STEP file is a single 5 mm wall: an elliptical spline "master" (inside face)
offset 5 mm along its normal, trimmed level at Z = -30. The poles below are read
from that STEP. The folded, stitched brim is built here inside the same outer shape.
"""
import numpy as np, re, os

RX = np.array([0, 36.98, 61.92, 82.56, 79.12, 92.88, 114.817, 134.817])
RY = np.array([0, 44.72, 74.88, 99.84, 95.68, 112.32, 125.3069, 145.3069])
RZ = np.array([85, 85, 78.2, 30.6, 17.1, -17.1, -37.0, -65.0])
KN = np.array([0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 3], float)

STITCH_A = 6.6      # mm of felt between brim edge and stitch line
BAND_A = 11.5       # width of the turned-under band
ROLL_A = 2.7        # how far the rounded fold takes to turn
D_OUT, D_BAND = 5.0, -2.3
D_MID = (D_OUT + D_BAND) / 2
STITCH_PITCH = 2.45
SHEAR = .85          # how level the underside of the fold sits (1 = the STEP's flat trim)


def _basis(t, p, kn):
    t = np.asarray(t, float); n = len(kn) - p - 1
    B = [((t >= kn[i]) & ((t < kn[i + 1]) | ((kn[i + 1] == kn[-1]) & (t <= kn[i + 1]) & (kn[i] < kn[i + 1])))).astype(float)
         for i in range(len(kn) - 1)]
    for k in range(1, p + 1):
        N = []
        for i in range(len(kn) - 1 - k):
            a = kn[i + k] - kn[i]; b = kn[i + k + 1] - kn[i + 1]
            v = 0
            if a > 0: v = v + (t - kn[i]) / a * B[i]
            if b > 0: v = v + (kn[i + k + 1] - t) / b * B[i + 1]
            N.append(v if not np.isscalar(v) else np.zeros_like(t))
        B = N
    return np.stack(B[:n], -1)


_T = np.linspace(0, 3, 60001)
_B = _basis(_T, 3, KN); _TAB = [_B @ R for R in (RX, RY, RZ)]; _DT = [np.gradient(v, _T) for v in _TAB]


def master(th, t):
    """Inside face and outward unit normal (profile read from a fine table)."""
    x = np.clip(np.asarray(t, float), 0, 3) * 20000; i = np.minimum(x.astype(np.int32), 59999); f = x - i
    tab = lambda v: v[i] + (v[i + 1] - v[i]) * f
    c, s = np.cos(th), np.sin(th)
    rx, ry, z = (tab(v) for v in _TAB); dx, dy, dz = (tab(v) for v in _DT)
    P = np.stack([rx * c, ry * s, z], -1)
    n = np.stack([-dz * ry * c, -dz * rx * s, (dx * ry * c * c + dy * rx * s * s)], -1)
    l = np.sqrt((n * n).sum(-1, keepdims=True))
    n = np.where(l > 1e-6, n / np.maximum(l, 1e-9), np.array([0, 0, 1.0]))
    return P, n


def _hash_noise(p, seed):
    """Smooth 3D value noise in [-1,1]."""
    i = np.floor(p).astype(np.int64); f = p - i; f = f * f * f * (f * (f * 6 - 15) + 10)
    def h(a, b, c):
        n = (a * 374761393 + b * 668265263 + c * 2147483647 + seed * 1274126177) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
        n = (n ^ (n >> 16)) & 0xffffffff
        return n / 2147483648.0 - 1
    x, y, z = i[..., 0], i[..., 1], i[..., 2]; u, v, w = f[..., 0], f[..., 1], f[..., 2]
    L = lambda a, b, t: a + (b - a) * t
    return L(L(L(h(x, y, z), h(x + 1, y, z), u), L(h(x, y + 1, z), h(x + 1, y + 1, z), u), v),
             L(L(h(x, y, z + 1), h(x + 1, y, z + 1), u), L(h(x, y + 1, z + 1), h(x + 1, y + 1, z + 1), u), v), w)


def noise(p, scale, seed=0, octaves=1):
    out = 0; a = 1; tot = 0
    for o in range(octaves):
        out = out + a * _hash_noise(p / scale * 2 ** o + 17.3 * o, seed + o); tot += a; a *= .5
    return out / tot


# ---------------------------------------------------------------- section
def section():
    """Cross-section samples (a, d, part). a = mm of arc above the edge, d = offset from inside face.
    part 0 outside, 1 fold, 2 band, 3 step, 4 inside."""
    rows = []
    a = np.concatenate([np.linspace(1, 0, 330, endpoint=False) ** 1.0])       # crown → a=45, fraction
    for f in a: rows.append((('t', f), D_OUT, 0))
    for v in np.arange(45, 14, -.38): rows.append((v, D_OUT, 0))
    for v in np.arange(14, ROLL_A, -.13): rows.append((v, D_OUT, 0))
    for ph in np.linspace(0, np.pi, 46)[0:]:
        # superellipse: soft, slightly full fold
        c, s = np.cos(ph), np.sin(ph); e = .86
        rows.append((ROLL_A * (1 - abs(s) ** e), D_MID + (D_OUT - D_MID) * np.sign(c) * abs(c) ** e, 1))
    for v in np.arange(ROLL_A + .13, BAND_A - .8, .13): rows.append((v, D_BAND, 2))
    for ph in np.linspace(0, np.pi / 2, 12):                                    # soft cut edge of the turned felt
        rows.append((BAND_A - .8 + .8 * np.sin(ph), D_BAND + .8 * (1 - np.cos(ph)), 3))
    for v in np.linspace(D_BAND + .95, .30, 8): rows.append((BAND_A + .02 + .10 * (v - D_BAND), v, 3))
    for v, d in [(BAND_A + .38, .36), (BAND_A + .6, .2), (BAND_A + .85, .06)]: rows.append((v, d, 4))
    for v in np.arange(BAND_A + 1.1, 45, .4): rows.append((v, 0, 4))
    for f in np.linspace(0, 1, 230): rows.append((('t', f), 0, 4))
    return rows


def build_grid(ntheta=2600):
    # finer columns across the front, where the camera ends up close
    u = np.linspace(-1, 1, 20001); w = 1 + 2.6 * np.exp(-(u / .075) ** 2 / 2) ; c = np.cumsum(w); c = (c - c[0]) / (c[-1] - c[0])
    phi = np.interp(np.linspace(0, 1, ntheta, endpoint=False), c, u) * np.pi      # 0 = front centre
    th = np.pi / 2 + phi
    rows = section()
    # arc-length table on the outside face for each column
    T = np.linspace(0, 2.99, 1400)
    TH, TT = np.meshgrid(th, T, indexing='ij')
    P, n = master(TH, TT); O = P + D_OUT * n
    seg = np.linalg.norm(np.diff(O, axis=1), axis=-1)
    S = np.concatenate([np.zeros((ntheta, 1)), np.cumsum(seg, 1)], 1)
    Sh = np.empty(ntheta)
    for i in range(ntheta):                       # arc length where the plain outer face reaches the trim plane
        z = O[i, :, 2]; k = np.argmax(z < -30); f = (z[k - 1] + 30) / (z[k - 1] - z[k]); Sh[i] = S[i, k - 1] + f * (S[i, k] - S[i, k - 1])
    ed = np.array([[np.interp(Sh[i] - k, S[i], O[i, :, 2]) for k in (4., 0.)] for i in range(ntheta)])
    sn = (ed[:, 0] - ed[:, 1]) / 4; slope = np.sqrt(np.clip(1 - sn ** 2, 0, 1)) / sn     # brim flare
    nr = len(rows)
    A = np.empty((ntheta, nr)); D = np.empty(nr); part = np.empty(nr, int)
    S45 = 45.
    def fill(shift):
        for j, (a, d, p) in enumerate(rows):
            D[j] = d; part[j] = p
            if isinstance(a, tuple):
                f = a[1]; A[:, j] = S45 + f ** 1.0 * (Sh + shift - S45)
            else: A[:, j] = a
        # lean the fold towards the STEP's level trim so the finished edge keeps its size
        B = A + (np.where((part >= 1) & (part <= 3), D_OUT - np.minimum(D, D_OUT), 0) + (part == 4) * (D_OUT - D_BAND) * np.clip(1 - (A - BAND_A) / 20, 0, 1)) * SHEAR * slope[:, None]
        s = np.clip((Sh + shift)[:, None] - B, 0, None)
        t = np.stack([np.interp(s[i], S[i], T) for i in range(ntheta)])
        t = np.clip(t, 0, 2.9899)
        P, n = master(np.broadcast_to(th[:, None], t.shape), t)
        return P, n
    shift = np.zeros(ntheta)
    ring = [j for j, r in enumerate(rows) if r[2] in (1, 2)]
    for _ in range(4):                             # level the finished edge at Z = -30
        P, n = fill(shift); X = P + D[None, :, None] * n
        lo = X[:, ring, 2].min(1); shift += (lo + 30) * 1.12
    P, n = fill(shift)
    # rounding a corner loses about a millimetre of reach; ease the last of the brim out to the spec size
    fl = .95 * np.clip(1 - np.where(part == 4, 60, A) / 24, 0, 1) ** 2
    P = P + (n * np.array([1, 1, 0])) * fl[..., None] * 1.35
    arc = np.where(part[None, :] <= 3, A, A)
    return dict(phi=phi, th=th, P=P, N=n, A=A, D=D.copy(), part=part)


def stitch_length(g):
    j = int(np.argmin(abs(g['A'][0] - STITCH_A) + 99 * (g['part'] != 0)))
    X = g['P'][:, j] + D_OUT * g['N'][:, j]
    seg = np.linalg.norm(np.roll(X, -1, 0) - X, axis=-1)
    return X, np.concatenate([[0], np.cumsum(seg)]), j


def deform(g, logo_sdf=None):
    """Hand-made irregularity, stitch groove, needle dimples, logo pull-in. Returns vertex positions."""
    P, N, A, D, part = g['P'], g['N'], g['A'], g['D'], g['part']
    X = P + D[None, :, None] * N
    low = noise(X, 62., 3) * .42 + noise(X, 26., 5) * .20 + noise(X, 9., 8) * .075
    fine = noise(X, 2.4, 11) * .055 + noise(X, 1.1, 12) * .040
    Xs, L, jst = stitch_length(g); per = L[-1]; ns = round(per / STITCH_PITCH); pitch = per / ns
    s = L[:-1][:, None]
    ph = (s / pitch) % 1.0; near = np.minimum(ph, 1 - ph)              # 0 at needle hole
    hole = np.exp(-(near * pitch / .42) ** 2)
    da = A - STITCH_A - .10 * noise(np.stack([Xs[:, 0], Xs[:, 1], Xs[:, 2] * 0], -1), 23., 21)[:, None]
    groove = np.exp(-(da / .42) ** 2) * (.28 + .10 * hole) + np.exp(-(da / 1.6) ** 2) * .22
    roll = np.where(A < STITCH_A, np.sin(np.clip(A / STITCH_A, 0, 1) * np.pi), 0) * .22
    pucker = np.exp(-np.abs(da) / 1.6) * np.cos(2 * np.pi * ph) * -.045
    out = np.where(part == 0, 1., 0.) + np.where(part == 1, 1., 0.)
    ins = np.where((part == 2), 1., 0.)
    disp = low * np.where(part == 4, .8, 1.) + fine
    disp = disp + (part == 0) * (-groove + roll + pucker)
    # displacement on the band faces the other way (towards the wearer)
    inner = np.arange(len(part)) > np.where(part == 1)[0].mean()
    disp = disp + ((part == 1) & ~inner) * roll - ((part == 1) & inner) * roll * .5
    disp = disp + (part == 2) * (groove * 1.35 - roll * .5)
    edge_w = np.clip(1 - A / 14, 0, 1)
    disp = disp * 1.0
    if logo_sdf is not None:
        m = (part == 0) & (np.abs(A.mean(0) - 18) < 22)
        j = np.where(m)[0]; i = np.where(np.abs(g['phi']) < .32)[0]
        uv = g['uv'][np.ix_(i, j)]
        q = logo_sdf(uv)                                             # mm, negative inside letters
        d = -.26 * 1 / (1 + np.exp((q - .10) / .13)) - .12 * np.exp(-np.clip(q, 0, None) / .8)
        disp[np.ix_(i, j)] += d
    X = X + disp[..., None] * N
    # keep the resting edge honest: finished edge stays level to within a few tenths
    z0 = X[:, :, 2].min(1); X[..., 2] -= ((z0 + 30) * np.clip(1 - A.T / 26, 0, 1)).T * .82
    return X, dict(pitch=pitch, count=ns, jst=jst, length=L)


def logo_uv(g):
    """mm coordinates on the outside face: u to the viewer's right, v up from the baseline (z=-12)."""
    X = g['P'] + g['D'][None, :, None] * g['N']; part = g['part']; nt = len(g['phi']); uv = np.full(X.shape[:2] + (2,), 1e3)
    js = np.where(part == 0)[0]
    O = X[:, js]
    k = np.array([np.interp(12., -O[i, :, 2], np.arange(len(js))) for i in range(nt)])     # baseline z=-12
    k0 = int(round(k[np.argmin(abs(g['phi']))]))
    seg = np.linalg.norm(np.diff(O, axis=1), axis=-1); S = np.concatenate([np.zeros((nt, 1)), np.cumsum(seg, 1)], 1)
    Sb = np.array([np.interp(k[i], np.arange(len(js)), S[i]) for i in range(nt)])
    base = np.array([[np.interp(k[i], np.arange(len(js)), O[i, :, c]) for c in range(3)] for i in range(nt)])
    d = np.linalg.norm(np.diff(base, axis=0), axis=-1); U = np.concatenate([[0], np.cumsum(d)])
    U = U - np.interp(0, g['phi'], U)
    # phi increases towards -X, which is the viewer's right
    uv[:, js, 0] = U[:, None]; uv[:, js, 1] = Sb[:, None] - S
    return uv


# ---------------------------------------------------------------- logo
def parse_svg(path):
    src = open(path).read(); polys = []
    for d in re.findall(r'\sd="([^"]+)"', src):
        tok = re.findall(r'[MmCcLlHhVvZz]|-?\d*\.?\d+(?:e-?\d+)?', d); i = 0; cur = np.zeros(2); cmd = None; sub = []; subs = []
        def num():
            nonlocal i; i += 1; return float(tok[i - 1])
        while i < len(tok):
            if tok[i].isalpha(): cmd = tok[i]; i += 1
            if cmd in 'Zz': subs.append(sub); cur = sub[0].copy(); sub = []; cmd = None; continue
            if cmd in 'Mm':
                p = np.array([num(), num()]); 
                if sub: subs.append(sub)
                cur = cur + p if cmd == 'm' else p; sub = [cur.copy()]; cmd = 'l' if cmd == 'm' else 'L'
            elif cmd in 'Ll':
                p = np.array([num(), num()]); cur = cur + p if cmd == 'l' else p; sub.append(cur.copy())
            elif cmd in 'Cc':
                q = [np.array([num(), num()]) for _ in range(3)]
                if cmd == 'c': q = [cur + x for x in q]
                for t in np.linspace(0, 1, 13)[1:]:
                    sub.append((1 - t) ** 3 * cur + 3 * (1 - t) ** 2 * t * q[0] + 3 * (1 - t) * t * t * q[1] + t ** 3 * q[2])
                cur = q[2]
            else: raise ValueError(cmd)
        if sub: subs.append(sub)
        polys.append([np.array(s) for s in subs if len(s) > 2])
    allp = np.concatenate([s for p in polys for s in p]); lo, hi = allp.min(0), allp.max(0)
    k = 8.0 / (hi[1] - lo[1]); base = 513.9        # typographic baseline: foot of the n and l
    base = max(s[:, 1].max() for s in polys[4])
    cx = (lo[0] + hi[0]) / 2
    return [[np.stack([(s[:, 0] - cx) * k, (base - s[:, 1]) * k], -1) for s in p] for p in polys], (hi[0] - lo[0]) * k


def seg_dist(q, polys):
    """Signed distance (negative inside, even-odd) from points q (...,2) to letter outlines."""
    sh = q.shape[:-1]; q = q.reshape(-1, 2); best = np.full(len(q), 1e9); inside = np.zeros(len(q), bool)
    for p in polys:
        for s in p:
            a = s; b = np.roll(s, -1, 0)
            for x0, x1 in zip(a, b):
                e = x1 - x0; L = e @ e
                if L < 1e-12: continue
                t = np.clip(((q - x0) @ e) / L, 0, 1); d = np.hypot(*(q - x0 - t[:, None] * e).T); best = np.minimum(best, d)
                c = (x0[1] > q[:, 1]) != (x1[1] > q[:, 1])
                with np.errstate(all='ignore'):
                    xi = x0[0] + (q[:, 1] - x0[1]) / (x1[1] - x0[1]) * e[0]
                inside ^= c & (q[:, 0] < xi)
    return np.where(inside, -best, best).reshape(sh)


def ray(p, d, segs):
    a, b = segs; e = b - a; den = d[0] * e[:, 1] - d[1] * e[:, 0]
    w = a - p
    with np.errstate(all='ignore'):
        t = (w[:, 0] * e[:, 1] - w[:, 1] * e[:, 0]) / den; u = (w[:, 0] * d[1] - w[:, 1] * d[0]) / den
    ok = (t > 1e-6) & (u >= 0) & (u <= 1); return t[ok].min() if ok.any() else np.nan


def satin_rungs(polys, pitch=.165):
    """Straight satin stitches laid across every stroke of the wordmark. Returns [(p0,p1)] in logo mm."""
    out = []
    order = sorted(range(len(polys)), key=lambda i: min(s[:, 0].min() for s in polys[i]))
    names = dict(zip(order, ['w', 'o', 'o', 'l', 'e', 'n']))
    for i in order:
        p = polys[i]; nm = names[i]; segs = (np.concatenate(p), np.concatenate([np.roll(s, -1, 0) for s in p]))
        lo = np.min([s.min(0) for s in p], 0); hi = np.max([s.max(0) for s in p], 0)
        def walk(line, tilt=0., cap=.95, trim0=0, trim1=0, horiz=None):
            line = np.array(line); sg = np.linalg.norm(np.diff(line, axis=0), axis=1); S = np.concatenate([[0], np.cumsum(sg)])
            for s in np.arange(trim0 + pitch / 2, S[-1] - trim1, pitch):
                c = np.array([np.interp(s, S, line[:, k]) for k in (0, 1)]); e = .12
                tn = np.array([np.interp(min(s + e, S[-1]), S, line[:, k]) - np.interp(max(s - e, 0), S, line[:, k]) for k in (0, 1)]); tn /= np.linalg.norm(tn)
                nn = np.array([-tn[1], tn[0]]); nn = nn + tilt * tn; nn /= np.linalg.norm(nn)
                if horiz is not None: nn = np.array([1., horiz]) / np.hypot(1, horiz)
                r, l = ray(c, nn, segs), ray(c, -nn, segs)
                if np.isnan(r) or np.isnan(l): continue
                r, l = min(r, cap), min(l, cap)
                if r + l < .25: continue
                out.append((c - nn * l, c + nn * r, nm))
        if nm == 'l':
            x = (lo[0] + hi[0]) / 2; walk([(x, lo[1]), (x, hi[1])], .10)
        elif nm == 'o':
            c = (lo + hi) / 2; ang = np.linspace(0, 2 * np.pi, 361); ro = (hi - lo) / 2; r = ro - .53
            walk(np.stack([c[0] + r[0] * np.cos(ang), c[1] + r[1] * np.sin(ang)], -1), .08)
        elif nm == 'w':
            y0, y1 = lo[1], hi[1]
            def spans(y):
                a, b = segs; m = (a[:, 1] > y) != (b[:, 1] > y); x = np.sort(a[m, 0] + (y - a[m, 1]) / (b[m, 1] - a[m, 1]) * (b[m, 0] - a[m, 0])); return x
            ys = np.linspace(y0 + .36 * (y1 - y0), y0 + .74 * (y1 - y0), 7); C = []
            for y in ys:
                x = spans(y)
                if len(x) == 8: C.append((y, x[0::2] / 2 + x[1::2] / 2))
            Y = np.array([c[0] for c in C]); XX = np.array([c[1] for c in C])
            for k in range(4):
                m, b = np.polyfit(Y, XX[:, k], 1); lx = lambda y: m * y + b
                ya, yb = y0 + .02, y1 - .02
                walk([(lx(ya), ya), (lx(yb), yb)] if k % 2 else [(lx(yb), yb), (lx(ya), ya)], 0, .72, horiz=.05 if k % 2 else -.05)
        elif nm == 'e':
            c = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2]); ro = (hi - lo) / 2; r = ro - .53
            bar = 0.0
            a0 = -.13; ang = np.linspace(a0, 2 * np.pi - .50, 330)
            walk(np.stack([c[0] + r[0] * np.cos(ang), c[1] + r[1] * np.sin(ang)], -1), .08)
            y = c[1] - .06; hits = []
            for yy in np.linspace(lo[1] + 1.2, hi[1] - 1.2, 200):
                if seg_dist(np.array([[c[0], yy]]), [p])[0] < 0: hits.append(yy)
            y = np.mean(hits); walk([(lo[0] + 1.02, y), (hi[0] - .92, y)], .10, .55)
        elif nm == 'n':
            xs = lo[0] + .51; walk([(xs, lo[1]), (xs, hi[1] - .08)], .10, .62)
            xr = hi[0] - .52; yt = hi[1] - .50; cx = (xs + xr) / 2 + .12; R = xr - cx; ang = np.linspace(np.pi * .80, 0, 80); cy = yt - R * .95
            arch = np.stack([cx + R * np.cos(ang), cy + R * .95 * np.sin(ang)], -1)
            walk(np.concatenate([arch, [(xr, lo[1])]]), .08, .70, trim0=.15)
    return out
