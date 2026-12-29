"""Build the hat (felt shell, wool fibres, stitch line, satin wordmark) and save work/hat.blend.
blender -b --factory-startup -P build_hat.py -- [fibre_scale] [out.blend]
Blender units: 1 = 100 mm. Object origin sits at the hat's balance point (Z = +20 mm in CAD)."""
import bpy, sys, os, numpy as np, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import hatgeo as H
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
FS = float(argv[0]) if argv else 1.0
OUT = argv[1] if len(argv) > 1 else os.path.join(HERE, '../work/hat.blend')
U = .01; ZO = 20.
rng = np.random.default_rng(7528)
bpy.ops.wm.read_factory_settings(use_empty=True)
t0 = time.time(); say = lambda *a: print('[hat %5.1fs]' % (time.time() - t0), *a, flush=True)

import hashlib, pickle
KEY = hashlib.md5(open(os.path.join(HERE, 'hatgeo.py'), 'rb').read()).hexdigest()[:10]; CACHE = os.path.join(HERE, '../work/grid_%s.pkl' % KEY)
C = pickle.load(open(CACHE, 'rb')) if os.path.exists(CACHE) else None
if C: g = C['g']
else: g = H.build_grid(2800); g['uv'] = H.logo_uv(g)
polys, w = H.parse_svg(os.path.join(HERE, 'woolen_logo.svg'))
sdf_raw = lambda q: H.seg_dist(q, polys)
# tabulated signed distance for speed
gx, gy = np.linspace(-20, 20, 1601), np.linspace(-3, 11, 561)
SD = os.path.join(HERE, '../work/logo_sdf.npy')
if os.path.exists(SD): tab = np.load(SD)
else: tab = sdf_raw(np.stack(np.meshgrid(gx, gy, indexing='ij'), -1)); np.save(SD, tab)
def sdf(q):
    x = np.clip((q[..., 0] + 20) / 40 * 1600, 0, 1599.999); y = np.clip((q[..., 1] + 3) / 14 * 560, 0, 559.999)
    i, j = x.astype(int), y.astype(int); a, b = x - i, y - j
    d = (tab[i, j] * (1 - a) + tab[i + 1, j] * a) * (1 - b) + (tab[i, j + 1] * (1 - a) + tab[i + 1, j + 1] * a) * b
    far = np.maximum(np.maximum(np.abs(q[..., 0]) - 20, 0), np.maximum(np.maximum(-3 - q[..., 1], q[..., 1] - 11), 0)); return d + far
V, st = C['V'] if C else H.deform(g, sdf)
if not C:
    import glob
    for f in glob.glob(os.path.join(HERE, '../work/grid_*.pkl')): os.remove(f)
    pickle.dump(dict(g=g, V=(V, st)), open(CACHE, 'wb'), protocol=4)
say('grid', V.shape, 'size mm', np.ptp(V, axis=(0, 1)).round(2), 'stitches', st['count'], 'pitch %.2f' % st['pitch'])
nt, nr = V.shape[:2]
dT = np.roll(V, -1, 0) - np.roll(V, 1, 0); dR = np.gradient(V, axis=1)
Nn = np.cross(dR, dT); Nn /= np.maximum(np.linalg.norm(Nn, axis=-1, keepdims=True), 1e-12)
if (Nn[:, 340] * g['N'][:, 340]).sum(-1).mean() < 0: Nn = -Nn
for j in (0, 1, 2): Nn[:, j] = [0, 0, 1]
for j in (nr - 1, nr - 2, nr - 3): Nn[:, j] = [0, 0, -1]

def mat(name): m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); return m, m.node_tree.nodes, m.node_tree.links
def obj(name, data, m): o = bpy.data.objects.new(name, data); data.materials.append(m); bpy.context.scene.collection.objects.link(o); return o
SW = np.array([0.5583, 0.4851, 0.4125])      # #C5B9AC in linear light
SW = SW * [.935, 1, 1.075]                    # light bouncing between fibres warms the wool; this brings it back to the swatch

# ------------------------------------------------ materials
def wool(name, gain, fibre=True, spec=.10):
    m, n, l = mat(name); out = n.new('ShaderNodeOutputMaterial')
    base = n.new('ShaderNodeRGB'); base.outputs[0].default_value = (*(np.clip(SW * gain, 0, .93)), 1); base.label = 'base'
    mul = n.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
    l.new(base.outputs[0], mul.inputs[6])
    if fibre:
        at = n.new('ShaderNodeAttribute'); at.attribute_name = 'tint'; l.new(at.outputs['Color'], mul.inputs[7])
    else:
        tc = n.new('ShaderNodeTexCoord'); no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 90; no.inputs['Detail'].default_value = 6
        l.new(tc.outputs['Object'], no.inputs['Vector']); cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = .32; cr.color_ramp.elements[1].position = .7
        cr.color_ramp.elements[0].color = (.80, .79, .78, 1); cr.color_ramp.elements[1].color = (1, 1, 1, 1); l.new(no.outputs[0], cr.inputs[0]); l.new(cr.outputs[0], mul.inputs[7])
    di = n.new('ShaderNodeBsdfDiffuse'); tr = n.new('ShaderNodeBsdfTranslucent'); gl = n.new('ShaderNodeBsdfAnisotropic'); gl.inputs['Roughness'].default_value = .42; gl.inputs['Color'].default_value = (1, .97, .93, 1)
    for s in (di, tr): l.new(mul.outputs[2], s.inputs['Color'])
    m1 = n.new('ShaderNodeMixShader'); m1.inputs[0].default_value = .42 if fibre else 0
    l.new(di.outputs[0], m1.inputs[1]); l.new(tr.outputs[0], m1.inputs[2])
    m2 = n.new('ShaderNodeMixShader'); m2.inputs[0].default_value = spec if fibre else 0; l.new(m1.outputs[0], m2.inputs[1]); l.new(gl.outputs[0], m2.inputs[2])
    if not fibre:
        b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .5; b.inputs['Distance'].default_value = .0012
        n2 = n.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 160; n2.inputs['Detail'].default_value = 5; l.new(tc.outputs['Object'], n2.inputs['Vector']); l.new(n2.outputs[0], b.inputs['Height']); l.new(b.outputs[0], di.inputs['Normal'])
    l.new(m2.outputs[0], out.inputs[0]); return m
FELT, FIB, THR, STI = wool('felt', 1.32, False), wool('fibre', 1.50), wool('thread', 1.42, spec=.30), wool('stitch', 1.38, spec=.20)

# ------------------------------------------------ shell mesh
i, j = np.meshgrid(np.arange(nt), np.arange(nr - 1), indexing='ij'); a = i * nr + j; b = ((i + 1) % nt) * nr + j
q = np.stack([a, b, b + 1, a + 1], -1).reshape(-1, 4)
co = V.copy(); co[..., 2] -= ZO; co *= U
me = bpy.data.meshes.new('felt'); me.vertices.add(nt * nr); me.vertices.foreach_set('co', co.astype('f').ravel())
me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.ravel().astype('i')); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype='i'))
me.polygons.foreach_set('use_smooth', np.ones(len(q), bool)); me.update(); me.validate()
felt = obj('hat_felt', me, FELT); say('mesh', len(q))

# ------------------------------------------------ curves helper
def curves(name, pts, rad, m, tint=None):
    N, k = pts.shape[:2]; cu = bpy.data.hair_curves.new(name); cu.add_curves([k] * N)
    p = pts.copy(); p[..., 2] -= ZO; cu.points.foreach_set('position', (p * U).astype('f').ravel())
    at = cu.attributes.get('radius') or cu.attributes.new('radius', 'FLOAT', 'POINT'); at.data.foreach_set('value', (np.broadcast_to(rad, (N, k)) * U).astype('f').ravel())
    if tint is None: tint = np.ones((N, 3))
    at = cu.attributes.new('tint', 'FLOAT_COLOR', 'CURVE'); at.data.foreach_set('color', np.concatenate([tint, np.ones((N, 1))], 1).astype('f').ravel())
    o = obj(name, cu, m); o.parent = felt; return o

# ------------------------------------------------ fibres
A = g['A']; part = g['part']; phi = g['phi']
cell = np.linalg.norm(np.cross(np.roll(V, -1, 0)[:, :-1] - V[:, :-1], V[:, 1:] - V[:, :-1]), axis=-1)
pc = part[:-1]; Ac = A[:, :-1]
front = np.exp(-np.clip(np.abs(phi)[:, None] - .40, 0, None) ** 2 / .16 ** 2) * 1 / (1 + np.exp((Ac - 62) / 7))
dens = np.where(pc <= 1, 18 + 30 * front, np.where(pc <= 3, 14, 6.5 * np.clip(1.15 - Ac / 160, .45, 1)))
dens[:, pc <= 1] = np.where(True, dens[:, pc <= 1], 0)
def sample(weight, n):
    c = np.cumsum((cell * weight).ravel()); r = rng.random(n) * c[-1]; k = np.searchsorted(c, r); ii, jj = np.divmod(np.minimum(k, cell.size - 1), nr - 1)
    x, y = rng.random(n), rng.random(n); i2 = (ii + 1) % nt; W = [(1 - x) * (1 - y), x * (1 - y), (1 - x) * y, x * y]
    bl = lambda F: sum(w_[(...,) + (None,) * (F.ndim - 2)] * F[a_, b_] for w_, a_, b_ in zip(W, (ii, i2, ii, i2), (jj, jj, jj + 1, jj + 1)))
    P = bl(V); N = bl(Nn); N /= np.linalg.norm(N, axis=1, keepdims=True); return P, N, ii, jj, x, y, bl
def grow(P, N, L, Hh, kind, k, curl):
    n = len(P); t = np.cross(N, rng.normal(size=(n, 3))); t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(N, t)
    u = np.linspace(0, 1, k); kap = rng.normal(0, curl, n)[:, None]; w1 = rng.normal(0, 1.1, n)[:, None]; f1 = rng.uniform(2, 6, n)[:, None]; p1 = rng.uniform(0, 6.3, n)[:, None]
    ang = kap * u + w1 * np.sin(f1 * u + p1); du = L[:, None] / (k - 1)
    x = np.concatenate([np.zeros((n, 1)), np.cumsum(np.cos((ang[:, 1:] + ang[:, :-1]) / 2) * du, 1)], 1); y = np.concatenate([np.zeros((n, 1)), np.cumsum(np.sin((ang[:, 1:] + ang[:, :-1]) / 2) * du, 1)], 1)
    x -= x.mean(1, keepdims=True) * (kind == 'mat'); y -= y.mean(1, keepdims=True) * (kind == 'mat')
    if kind == 'mat': h = -.07 + (Hh[:, None] + .07) * np.sin(np.pi * np.clip(u * 1.0, 0, 1)) ** .8 + .03 * np.sin(9 * u + p1)
    else: h = -.05 + Hh[:, None] * (u ** .75) * (1 - .35 * u ** 3) + .10 * Hh[:, None] * np.sin(7 * u + p1)
    return P[:, None] + x[..., None] * t[:, None] + y[..., None] * b[:, None] + h[..., None] * N[:, None]
def tint(P, n, spread=.13):
    m = 1 + .045 * H.noise(P, 6.5, 31) + .06 * H.noise(P, 1.9, 32) + rng.normal(0, spread, n)
    r = rng.random(n); m = np.where(r < .05, m * .62, m); m = np.where(r > .94, m * 1.22, m); warm = rng.normal(0, .02, n)
    return np.clip(np.stack([m * (1 + warm), m, m * (1 - warm * 1.4)], -1), .25, 1.5)
def clear(P, N, bl, hgt):
    """Lower or drop fibres over the embroidery and in the stitch groove."""
    uv = bl(np.where(np.abs(g['uv']) > 900, 60, g['uv'])); s = sdf(uv); a_ = bl(A[..., None])[:, 0]
    keep = s > .03; sc = np.clip(.35 + s / .9, .35, 1); da = np.abs(a_ - H.STITCH_A); sc = np.where(da < 1.0, sc * np.clip(.08 + da / .9, .08, 1), sc); keep &= ~((da < .24) & (rng.random(len(s)) < .85))
    return keep, hgt * sc, a_
total = (cell * dens).sum() * FS; say('area out/in mm2', int((cell * (pc <= 1)).sum()), int((cell * (pc > 1)).sum()), 'mat fibres', int(total))
def population(name, weight, n, L, hh, kind, k, r, curl, sp=.13):
    n = int(n); P, N, ii, jj, x, y, bl = sample(weight, n); hgt = hh(n); clump = .75 + .6 * H.noise(P, 1.3, 41, 2); hgt = hgt * np.clip(clump, .25, 1.5)
    keep, hgt, a_ = clear(P, N, bl, hgt); P, N, hgt = P[keep], N[keep], hgt[keep]; l = L(n)[keep]; m = len(P)
    pts = grow(P, N, l, hgt, kind, k, curl); taper = np.array([.75] + [1] * (k - 2) + [.45]); curves(name, pts, r(m)[:, None] * taper, FIB, tint(P, m, sp)); say(name, m)
ln = lambda m, s, lo, hi: (lambda n: np.clip(rng.lognormal(np.log(m), s, n), lo, hi))
population('fib_mat', dens, total, ln(1.10, .38, .4, 3.0), ln(.085, .55, .02, .30), 'mat', 5, ln(.0112, .24, .007, .019), 1.7, .085)
d2 = np.where(pc <= 1, 2.3 + 2.6 * front, 1.2)
population('fib_fuzz', d2, (cell * d2).sum() * FS, ln(1.05, .4, .4, 2.8), ln(.30, .42, .08, .85), 'free', 5, ln(.0098, .22, .006, .016), 1.8, .09)
population('fib_stray', np.where(pc <= 1, 1., .3), 2600, ln(3.6, .35, 1.8, 8), ln(1.15, .4, .4, 2.6), 'free', 9, ln(.0095, .2, .006, .014), 3.4)

# ------------------------------------------------ threads
def rope(path, up, r, plies, fil, twist, k):
    """path (M,k,3), up (M,k,3) → filaments (M*plies*fil, k, 3)."""
    tg = np.gradient(path, axis=1); tg /= np.linalg.norm(tg, axis=-1, keepdims=True); up = up - (up * tg).sum(-1, keepdims=True) * tg; up /= np.linalg.norm(up, axis=-1, keepdims=True); sd = np.cross(tg, up)
    s = np.concatenate([np.zeros((len(path), 1)), np.cumsum(np.linalg.norm(np.diff(path, axis=1), axis=-1), 1)], 1); out = []; ph0 = rng.uniform(0, 6.28, (len(path), 1))
    for p in range(plies):
        pa = 2 * np.pi * p / plies + s * twist + ph0; R = r * (.50 if plies > 1 else 0); rp = r - R
        for f in range(fil):
            q = np.sqrt((f + .5) / fil); fa = f * 2.39996 + s * twist * (1.7 if plies > 1 else 1) + ph0; rr = rp * q * .92; j = rng.normal(0, r * .05, (len(path), 1))
            out.append(path + ((R * np.cos(pa) + rr * np.cos(fa) + j)[..., None] * sd + (R * np.sin(pa) + rr * np.sin(fa))[..., None] * up))
    return np.concatenate(out)

# satin wordmark
uvj = np.where(part == 0)[0]; ii = np.where(np.abs(phi) < .30)[0]; Ug = g['uv'][ii][:, uvj]; ub = Ug[:, 0, 0]
def on_surface(q):
    """logo mm → point, normal on the undeformed-by-logo outer face."""
    sh = q.shape[:-1]; q = q.reshape(-1, 2); x = np.interp(q[:, 0], ub, np.arange(len(ub))); i0 = np.clip(x.astype(int), 0, len(ub) - 2); f = x - i0; P = 0; N = 0
    for o, w_ in ((0, 1 - f), (1, f)):
        r = Ug[i0 + o, :, 1]; jx = np.array([np.interp(-v, -r_, np.arange(r.shape[1])) for v, r_ in zip(q[:, 1], r)]); j0 = np.clip(jx.astype(int), 0, r.shape[1] - 2); e = jx - j0
        for c, w2 in ((0, 1 - e), (1, e)): P = P + (w_ * w2)[:, None] * SB[ii[i0 + o], uvj[j0 + c]]; N = N + (w_ * w2)[:, None] * g['N'][ii[i0 + o], uvj[j0 + c]]
    return P.reshape(sh + (3,)), (N / np.linalg.norm(N, axis=1, keepdims=True)).reshape(sh + (3,))
SB = g["P"] + H.D_OUT * g["N"]
low = H.noise(SB, 62., 3) * .42 + H.noise(SB, 26., 5) * .20 + H.noise(SB, 9., 8) * .075; SB = SB + low[..., None] * g['N']
rungs = H.satin_rungs(polys, .108); M = len(rungs); k = 11; u = np.linspace(0, 1, k)
p0 = np.array([r[0] for r in rungs]); p1 = np.array([r[1] for r in rungs]); d = p1 - p0; ln_ = np.linalg.norm(d, axis=1, keepdims=True); d /= ln_
flip = (np.arange(M) % 2 == 0)[:, None]; over = .05 + rng.normal(0, .035, (M, 1)); p0 = p0 - d * over; p1 = p1 + d * (over + rng.normal(0, .03, (M, 1))); slant = np.stack([-d[:, 1], d[:, 0]], 1) * .04
p0 = np.where(flip, p0 + slant, p0 - slant)
line = p0[:, None] * (1 - u)[None, :, None] + p1[:, None] * u[None, :, None]; P, N = on_surface(line)
prof = np.clip(np.sin(np.pi * u), 0, 1) ** .42; hgt = -.34 + (.34 + .150 + .018 * rng.normal(size=(M, 1))) * prof
satin = rope(P + hgt[..., None] * N, N, .066, 1, 8, 1.6, k); m = len(satin)
tn = np.clip(1 + np.tile(rng.normal(0, .025, M), 8) + rng.normal(0, .05, m), .6, 1.3)[:, None] * np.array([1, 1, 1.]); curves('logo_satin', satin, np.full(k, .0185), THR, tn); say('satin threads', M, 'filaments', m)
# padding under the satin so felt never shows between threads
under = []
for s0 in np.linspace(.15, .85, 5):
    under.append(p0 * (1 - s0) + p1 * s0)
# stitch line: one thread per stitch, diving into the felt at both ends
def stitch(face, a_line, name, lift):
    js = np.where(np.isin(part, [face]))[0]; jx = js[np.argmin(np.abs(A[0, js] - a_line))]; X = g['P'][:, jx] + g['D'][jx] * g['N'][:, jx] + low[:, jx][:, None] * g['N'][:, jx]
    wob = -.10 * H.noise(np.stack([st_X[:, 0], st_X[:, 1], st_X[:, 2] * 0], -1), 23., 21) if face == 0 else 0
    Nx = g['N'][:, jx] * (1 if face == 0 else -1); L = st['length']; n = st['count']; pitch = st['pitch']; k = 13; u = np.linspace(0, 1, k); fill = .985 if face == 0 else .90
    s = (np.arange(n)[:, None] + .5 + (u - .5) * fill + rng.normal(0, .018, (n, 1))) * pitch; s = s % L[-1]
    Xc = np.concatenate([X, X[:1]]); Nc = np.concatenate([Nx, Nx[:1]]); it = lambda F: np.stack([np.interp(s, L, F[:, c]) for c in range(3)], -1); P, N = it(Xc), it(Nc)
    tg = np.gradient(P, axis=1); tg /= np.linalg.norm(tg, axis=-1, keepdims=True); sd = np.cross(N, tg); prof = np.clip(np.sin(np.pi * u), 0, 1) ** .38
    h = -.8 + (.8 + lift + rng.normal(0, .02, (n, 1))) * prof; side = ((u - .5) * .16 + rng.normal(0, .02, (n, 1)))
    f = rope(P + h[..., None] * N + side[..., None] * sd, N, .170, 3, 9, 5.2, k); m = len(f); t_ = np.clip(np.tile(1 + rng.normal(0, .04, n), 27) + rng.normal(0, .05, m), .6, 1.3)[:, None] * np.ones(3)
    curves(name, f, np.full(k, .021), STI, t_); say(name, n)
st_X, _, _ = H.stitch_length(g)
stitch(0, H.STITCH_A, 'stitch_out', -.20); stitch(2, H.STITCH_A, 'stitch_in', .05)
np.savez(os.path.join(HERE, '../work/hat_meta.npz'), logo=on_surface(np.array([[0., 2.7]]))[0][0], stitch=st_X[np.argmin(abs(phi))], size=np.ptp(V, axis=(0, 1)))
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT), compress=False); say('saved', os.path.getsize(OUT) // 2 ** 20, 'MB')
