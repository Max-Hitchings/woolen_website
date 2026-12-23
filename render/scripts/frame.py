"""Set the scene for one moment and render its passes."""
import bpy, os, time, math, numpy as np, importlib
from mathutils import Matrix, Vector
import room as R, choreo as C
importlib.reload(R); importlib.reload(C)
WORK = R.HERE + '/../work/'
SIZE = dict(m=(1206, 2622), d=(2560, 1440)); REF = {}
def setup(fmt, spp=64, pct=100, dn=True, fibres=True):
    REF.update(R.build(fmt)); R.settings(*SIZE[fmt], spp, pct, dn); tl = REF['studio']; hc = REF['hat']
    # Studio light: same direction as the sauna key so the wool never changes character, with a broad cream fill.
    for nm, loc, size, e, col in (('T_key', (-5.6, -3.2, 5.8), 2.0, 1000, (1, .985, .965)), ('T_fill', (5.5, -6.5, 1.5), 6, 300, (1, .978, .945)), ('T_under', (0, -4, -6), 5, 520, (1, .975, .935)), ('T_back', (4.5, 5.5, 4), 4, 380, (1, .985, .96)), ('T_top', (0, 0, 8), 5, 120, (1, .985, .965))):
        o = R.area(tl, nm, loc, (0, 0, .4), size, e, col); o['loc'] = loc; o['e0'] = e
    REF['fibres'] = fibres; REF['fmt'] = fmt; REF['pct'] = pct; REF['spp'] = spp; REF['dn'] = dn
    # The hat stays put and the world moves around it: same picture, but Cycles never has to re-index 2.5 M fibres.
    rig = bpy.data.objects.get('rig') or bpy.data.objects.new('rig', None)
    if rig.name not in bpy.context.scene.collection.objects: bpy.context.scene.collection.objects.link(rig)
    h = bpy.data.objects['hat_felt']; h.rotation_mode = 'QUATERNION'; h.rotation_quaternion = (1, 0, 0, 0); h.location = (0, 0, 0)
    for o in [REF['cam'], *REF['room'].objects, *REF['sauna'].objects, *tl.objects]: o.parent = rig
    # A second user of every hat mesh, far out of sight, makes Cycles index each one once and only move it afterwards.
    far = R.coll('far')
    for o in list(hc.objects): t = bpy.data.objects.new('far_' + o.name, o.data); far.objects.link(t); t.location = (0, 0, -4000); t.visible_camera = t.visible_shadow = False; t['twin'] = o.name
    REF['far'] = far; REF['rig'] = rig; REF['mode'] = None
def apply(u):
    s = C.state(REF['fmt'], u); R.pose(REF['cam'], s['loc'], s['at'], s['w'], shift=s['shift'], D=s['ap'], focus=s['focus'])
    M = Matrix(s['R'].tolist()).to_4x4(); M.translation = Vector(s['pos']); REF['rig'].matrix_world = M.inverted()
    soft = 1 - .25 * C.ss(u, .66, .94)      # let the key rake across the felt as the camera closes in
    for o in REF['studio'].objects:
        if o.name.startswith(('T_fill', 'T_under')): o.data.energy = o['e0'] * soft
        if o.name.startswith('T_key'): o.data.energy = o['e0'] * (1 + .60 * C.ss(u, .66, .94))
        o.location = Vector(o['loc']) + Vector((0, 0, s['pos'][2] - .5))
    return s
def mode(m):
    """T: studio light on the hat. H: sauna light on the hat (set lights it but is unseen). B: the set, with the hat only casting its shadow."""
    if REF['mode'] == m: return
    REF['mode'] = m; room = m != 'T'; hat = REF['hat']
    for o in REF['studio'].objects: o.hide_render = room
    for c in ('sauna', 'room'):
        for o in REF[c].objects: o.hide_render = not room
    for o in REF['room'].objects: o.visible_camera = m == 'B'
    for o in hat.objects: o.visible_camera = m != 'B'; o.hide_render = m == 'B' and o.name != 'hat_felt' or (o.name.startswith('fib_') and not REF['fibres'])
    for t in REF['far'].objects: t.hide_render = hat.objects[t['twin']].hide_render
    bpy.data.worlds['world'].node_tree.nodes['Background'].inputs[1].default_value = .012 if room else 0
    bpy.context.scene.render.film_transparent = m != 'B'
def bounds(s, W, H, pad=.035):
    import motion
    q, _ = motion.project(s, motion.world(s, motion.hat()[0]), W, H); lo, hi = q.min(0) / [W, H], q.max(0) / [W, H]; p = np.array([pad, pad * W / H]); lo, hi = np.clip(lo - p, 0, 1), np.clip(hi + p, 0, 1); return lo, hi
def one(m, u, spp, path=WORK + 'one.exr'):
    """Render one pass; returns a full-frame array."""
    S = bpy.context.scene; s = apply(u); mode(m); S.cycles.samples = spp; r = S.render; pct = REF['pct']; W, H = (d * pct // 100 for d in SIZE[REF['fmt']])
    r.resolution_percentage = pct if m != 'B' or u < .05 else max(pct // 2, 12)
    if m == 'B': r.use_border = False; r.filepath = path; bpy.ops.render.render(write_still=True); return R.load(path)[..., :3]
    lo, hi = bounds(s, W, H); r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = lo[0], hi[0], 1 - hi[1], 1 - lo[1]
    r.filepath = path; bpy.ops.render.render(write_still=True); a = R.load(path); r.use_border = False; out = np.zeros((H, W, 4), 'f4')
    x0, y0 = int(lo[0] * W), H - int((1 - lo[1]) * H); y0 = max(0, min(y0, H - a.shape[0])); x0 = max(0, min(x0, W - a.shape[1])); out[y0:y0 + a.shape[0], x0:x0 + a.shape[1]] = a[..., :4]; return out
def need(m, u):
    k = C.state(REF['fmt'], u)['studio']; return k > 0 if m == 'T' else u < C.U_ROOM and (m == 'B' or k < 1)
def join(u, got):
    s = C.state(REF['fmt'], u); k = s['studio']; o = {}
    if 'B' in got: o['b'] = got['B']
    o['h'] = got['H'] * (1 - k) + got['T'] * k if 'H' in got and 'T' in got else got.get('H', got.get('T')); return s, o
def passes(u, tag='tmp', spp=None, bspp=32): return join(u, {m: one(m, u, bspp if m == 'B' else spp or REF['spp']) for m in 'THB' if need(m, u)})
def crop(a):
    """Trim to the hat for storage: (y0, x0, H, W, half-float RGBA)."""
    m = a[..., 3] > 0; y, x = np.where(m.any(1))[0], np.where(m.any(0))[0]; return np.array([y[0], x[0], *a.shape[:2]]), a[y[0]:y[-1] + 1, x[0]:x[-1] + 1].astype('f2')
def batch(fmt, us, out, spp, pct, bspp, fibres=True, dn=True, log=print):
    """Resumable: every pass is its own file, and files that exist are skipped."""
    os.makedirs(out, exist_ok=True); np.save(out + '/us.npy', us); setup(fmt, spp, pct, dn, fibres); t0 = time.time(); done = 0
    jobs = [(m, i) for m in 'THB' for i, u in enumerate(us) if need(m, u) and not os.path.exists('%s/%s%03d.npz' % (out, m, i))]
    left = len(jobs); jobs = jobs[:int(os.environ.get('PASSES', left))]      # Blender's memory grows with every pass, so long runs restart it
    log('LEFT %d' % left)
    for m, i in jobs:
        a = one(m, us[i], bspp if m == 'B' else spp, out + '/_%s.exr' % m); f = '%s/%s%03d' % (out, m, i)
        if m == 'B': np.savez(f + '_.npz', b=a.astype('f2'))
        else: at, c = crop(a); np.savez(f + '_.npz', at=at, h=c)
        os.rename(f + '_.npz', f + '.npz'); done += 1; log('%s%03d %d/%d %.0fs' % (m, i, done, len(jobs), time.time() - t0))
