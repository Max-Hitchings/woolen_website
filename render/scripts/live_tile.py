"""The wool for the live hat: a square of felt that repeats, made from the same fibres as build_hat.py.
python live_tile.py [mm] [px]   (needs `pip install bpy numpy scipy pillow`) -> work/live/tile_height.npy, tile_shade.npy"""
import bpy, os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../work/live'); os.makedirs(OUT, exist_ok=True)
S = float(sys.argv[1]) if len(sys.argv) > 1 else 40.; PX = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
rng = np.random.default_rng(7528); U = .1
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

def periodic(cells, seed):
    """Smooth noise that repeats over the tile, as a function of position in mm."""
    t = np.random.default_rng(seed).normal(size=(cells, cells)) * .6
    def f(P):
        x, y = P[:, 0] / S * cells, P[:, 1] / S * cells; i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); q = lambda a, b: t[a % cells, b % cells]
        return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v
    return f
clump, mott, fine = periodic(round(S / 1.3), 41), periodic(round(S / 6.5), 31), periodic(round(S / 1.9), 32)

def grow(n, L, Hh, mat, k, curl):
    P = np.concatenate([rng.random((n, 2)) * S, np.zeros((n, 1))], 1); Hh = Hh * np.clip(.75 + .6 * clump(P), .25, 1.5)
    a0 = rng.uniform(0, 2 * np.pi, n)[:, None]; u = np.linspace(0, 1, k)
    kap = rng.normal(0, curl, n)[:, None]; w1 = rng.normal(0, 1.1, n)[:, None]; f1 = rng.uniform(2, 6, n)[:, None]; p1 = rng.uniform(0, 6.3, n)[:, None]
    ang = a0 + kap * u + w1 * np.sin(f1 * u + p1); du = L[:, None] / (k - 1); mid = (ang[:, 1:] + ang[:, :-1]) / 2; z = np.zeros((n, 1))
    x = np.concatenate([z, np.cumsum(np.cos(mid) * du, 1)], 1); y = np.concatenate([z, np.cumsum(np.sin(mid) * du, 1)], 1)
    if mat: x -= x.mean(1, keepdims=True); y -= y.mean(1, keepdims=True); h = -.07 + (Hh[:, None] + .07) * np.sin(np.pi * u) ** .8 + .03 * np.sin(9 * u + p1)
    else: h = -.05 + Hh[:, None] * (u ** .75) * (1 - .35 * u ** 3) + .10 * Hh[:, None] * np.sin(7 * u + p1)
    m = 1 + .045 * mott(P) + .06 * fine(P) + rng.normal(0, .085, n); r = rng.random(n); m = np.where(r < .05, m * .62, m); m = np.where(r > .94, m * 1.22, m)
    return np.stack([P[:, :1] + x, P[:, 1:2] + y, h], -1), np.clip(m, .25, 1.5)

def wrap(pts, *more):
    """Repeat whatever reaches over an edge on the other side."""
    out = [(pts, *more)]
    for dx in (-S, 0, S):
        for dy in (-S, 0, S):
            if dx or dy:
                q = pts + [dx, dy, 0]; k = ((q[..., 0] > -2) & (q[..., 0] < S + 2) & (q[..., 1] > -2) & (q[..., 1] < S + 2)).any(1); out.append((q[k], *[m[k] for m in more]))
    return [np.concatenate(c) for c in zip(*out)]

def material(name, fibre):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); out = n.new('ShaderNodeOutputMaterial')
    at = n.new('ShaderNodeAttribute'); at.attribute_name = 'tint'; g = n.new('ShaderNodeMix'); g.data_type = 'RGBA'; g.blend_type = 'MULTIPLY'; g.inputs[0].default_value = 1; g.inputs[6].default_value = (.72, .72, .72, 1)
    if fibre: l.new(at.outputs['Color'], g.inputs[7])
    else: g.inputs[7].default_value = (.85, .85, .85, 1)
    di, tr, mx = n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeBsdfTranslucent'), n.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .42 if fibre else 0
    l.new(g.outputs[2], di.inputs[0]); l.new(g.outputs[2], tr.inputs[0]); l.new(di.outputs[0], mx.inputs[1]); l.new(tr.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], out.inputs[0]); return m
FIB, FELT = material('fib', True), material('felt', False)

def curves(name, pts, rad, tint):
    N, k = pts.shape[:2]; cu = bpy.data.hair_curves.new(name); cu.add_curves([k] * N); cu.points.foreach_set('position', (pts * U).astype('f').ravel())
    at = cu.attributes.get('radius') or cu.attributes.new('radius', 'FLOAT', 'POINT'); at.data.foreach_set('value', (rad * U).astype('f').ravel())
    at = cu.attributes.new('tint', 'FLOAT_COLOR', 'CURVE'); at.data.foreach_set('color', np.stack([tint, tint, tint, tint * 0 + 1], 1).astype('f').ravel())
    o = bpy.data.objects.new(name, cu); cu.materials.append(FIB); sc.collection.objects.link(o)
ln = lambda m, s, lo, hi, n: np.clip(rng.lognormal(np.log(m), s, n), lo, hi)
for name, dens, L, hh, mat, r in (('mat', 40, (1.10, .38, .4, 3.), (.085, .55, .02, .30), True, (.0112, .24, .007, .019)), ('fuzz', 4.2, (1.05, .4, .4, 2.8), (.30, .42, .08, .85), False, (.0098, .22, .006, .016))):
    n = int(S * S * dens); pts, t = grow(n, ln(*L, n), ln(*hh, n), mat, 5, 1.75); rad = ln(*r, n); pts, t, rad = wrap(pts, t, rad)
    curves(name, pts, rad[:, None] * np.array([.75, 1, 1, 1, .45]) * 1.25, t); print(name, n, flush=True)
bpy.ops.mesh.primitive_grid_add(x_subdivisions=2, y_subdivisions=2, size=S * U * 1.2, location=(S * U / 2, S * U / 2, 0)); bpy.context.object.data.materials.append(FELT)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (S * U / 2, S * U / 2, 2); cam.data.type = 'ORTHO'; cam.data.ortho_scale = S * U
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
sc.render.engine = 'CYCLES'; sc.render.resolution_x = sc.render.resolution_y = PX; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGB'
sc.cycles.use_denoising = False; sc.cycles.max_bounces = 6; sc.cycles.use_adaptive_sampling = False
def shoot(name, spp):
    f = os.path.join(OUT, name + '.exr'); sc.cycles.samples = spp; sc.render.filepath = f; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'; a = np.empty(PX * PX * 4, 'f'); im.pixels.foreach_get(a); np.save(os.path.join(OUT, name + '.npy'), a.reshape(PX, PX, 4)[..., 0]); print(name, a.min(), a.max(), flush=True)
shoot('tile_shade', 40)
for m in (FIB, FELT):                       # the same view again, with every fibre as bright as it is high
    n, l = m.node_tree.nodes, m.node_tree.links; e, p, s, mr = n.new('ShaderNodeEmission'), n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeMapRange')
    l.new(p.outputs['Position'], s.inputs[0]); l.new(s.outputs[2], mr.inputs[0]); mr.inputs[1].default_value = 0; mr.inputs[2].default_value = .7 * U; l.new(mr.outputs[0], e.inputs[0]); l.new(e.outputs[0], n['Material Output'].inputs[0])
sc.cycles.max_bounces = 0; shoot('tile_height', 24)
