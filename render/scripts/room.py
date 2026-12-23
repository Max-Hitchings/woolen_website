"""Sauna set + lights + camera. World: 1 unit = 100 mm, bench top z=0, camera looks along +Y."""
import bpy, os, math, numpy as np
from mathutils import Vector, Matrix, Euler
HERE = '/Users/maxhitchings/Projects/woolen_website/render/scripts'; TEX = HERE + '/../work/tex/'

def coll(name):
    c = bpy.data.collections.get(name)
    if c:
        for o in list(c.objects): bpy.data.objects.remove(o)
    else: c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    return c

def wood(name, gain=1.0, sat=1.0, rough=.5, cherry=.55, bump=.35, tone=(1, 1, 1)):
    m = bpy.data.materials.get(name)
    if m: bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; bs = n['Principled BSDF']
    uv = n.new('ShaderNodeUVMap'); info = n.new('ShaderNodeObjectInfo')
    def img(f, cs, sc):
        mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (sc, sc, 1); l.new(uv.outputs[0], mp.inputs[0])
        t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + f, check_existing=True); t.image.colorspace_settings.name = cs; l.new(mp.outputs[0], t.inputs[0]); return t
    a = img('cherry_veneer_Diffuse.jpg', 'sRGB', .125); b = img('red_oak_veneer_Diffuse.jpg', 'sRGB', .14)
    # oak pores laid over cherry colour gives the tight, warm grain of sauna hemlock/cedar
    hs = n.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = 0; hs.inputs['Value'].default_value = 1.9; l.new(b.outputs[0], hs.inputs['Color'])
    gm = n.new('ShaderNodeGamma'); gm.inputs[1].default_value = 1.9; l.new(hs.outputs[0], gm.inputs[0])
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .85; l.new(a.outputs[0], mx.inputs[6]); l.new(gm.outputs[0], mx.inputs[7])
    h2 = n.new('ShaderNodeHueSaturation'); h2.inputs['Saturation'].default_value = sat; l.new(mx.outputs[2], h2.inputs['Color'])
    r = n.new('ShaderNodeMapRange'); r.inputs[3].default_value = .74 * gain; r.inputs[4].default_value = 1.16 * gain; l.new(info.outputs['Random'], r.inputs[0]); l.new(r.outputs[0], h2.inputs['Value'])
    tn = n.new('ShaderNodeMix'); tn.data_type = 'RGBA'; tn.blend_type = 'MULTIPLY'; tn.inputs[0].default_value = 1; tn.inputs[7].default_value = (*tone, 1); l.new(h2.outputs[0], tn.inputs[6]); l.new(tn.outputs[2], bs.inputs['Base Color'])
    rg = img('red_oak_veneer_Rough.jpg', 'Non-Color', .14); mr = n.new('ShaderNodeMapRange'); mr.inputs[3].default_value = rough - .1; mr.inputs[4].default_value = rough + .16; l.new(rg.outputs[0], mr.inputs[0]); l.new(mr.outputs[0], bs.inputs['Roughness'])
    nm = img('red_oak_veneer_Displacement.jpg', 'Non-Color', .14); bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .004; l.new(nm.outputs[0], bp.inputs['Height']); l.new(bp.outputs[0], bs.inputs['Normal'])
    bs.inputs['Specular IOR Level'].default_value = .35; return m

def board(c, size, loc, m, axis, rng, bev=.035, rot=0):
    """Box with rounded edges; UV u runs along the grain axis."""
    sx, sy, sz = [s / 2 for s in size]
    v = [(x * sx, y * sy, z * sz) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]; f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new('board'); me.from_pydata(v, [], f); o = bpy.data.objects.new('board', me); c.objects.link(o); o.location = loc; o.rotation_euler[2] = rot; me.materials.append(m)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 4; b.limit_method = 'NONE'
    ul = me.uv_layers.new(name='UVMap'); ou, ov = rng.uniform(0, 60, 2)
    for p in me.polygons:
        nrm = p.normal; ax = [i for i in range(3) if abs(nrm[i]) < .5]; g_ = axis if axis in ax else ax[0]; h_ = [i for i in ax if i != g_][0]
        for li in p.loop_indices:
            q = me.vertices[me.loops[li].vertex_index].co; ul.data[li].uv = (q[g_] + ou, q[h_] + ov + abs(nrm[0]) * 3 + abs(nrm[1]) * 1.7)
    for p in me.polygons: p.use_smooth = True
    return o

def area(c, name, loc, at, size, e, col, link=None, spread=180, sy=None, shape=None):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = e; l.color = col; l.size = size; l.spread = math.radians(spread)
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new(name, l); c.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o['e'] = e; o.visible_camera = False
    if link:
        o.light_linking.receiver_collection = link; o.light_linking.blocker_collection = link
    return o

def build(fmt):
    S = bpy.context.scene; rng = np.random.default_rng(11 if fmt == 'm' else 23)
    room, sl, tl = coll('room'), coll('sauna_lights'), coll('studio_lights'); hc = bpy.data.collections.get('hat') or bpy.data.collections.new('hat')
    if hc.name not in S.collection.children: S.collection.children.link(hc)
    for o in bpy.data.objects:
        if o.name.startswith(('hat_', 'fib_', 'logo_', 'stitch_')) and o.name not in hc.objects:
            for c in list(o.users_collection): c.objects.unlink(o)
            hc.objects.link(o)
    top = wood('w_bench', 1.0, .92, .46, bump=.5, tone=(1, .93, .84)); wall = wood('w_wall', .72, .98, .55, tone=(1, .86, .70)); under = wood('w_under', .5, .95, .6, tone=(1, .85, .7))
    # bench: three-metre boards, 9 cm deep, 9 mm gaps
    y = -1.78; W = 34
    for k in range(6):
        d = .92; board(room, (W, d, .30), (rng.uniform(-1, 1), y + d / 2, -.15 + rng.uniform(-.004, .004)), top, 0, rng, .045); y += d + .095
    board(room, (W, .30, .80), (.4, -.75, -.86), under, 0, rng, .04)                       # front rail, set back under the lip
    for x in (-9.5, 9.5): board(room, (.9, 5, .5), (x, .8, -.56), under, 1, rng)
    # wall cladding, vertical
    x = -18 + rng.uniform(0, .5)
    while x < 18:
        w = .84; board(room, (w, .22, 26), (x + w / 2, 4.55 + rng.uniform(-.006, .006), 4), wall, 2, rng, .05); x += w + .055
    board(room, (40, .1, 30), (0, 4.75, 4), under, 0, rng)
    board(room, (40, .22, 9), (0, 2.2, -5.2), under, 0, rng); board(room, (40, 12, .2), (0, -2, -8.6), under, 0, rng)
    warm, amber, cool = (1, .82, .62), (1, .58, .28), (1, .965, .915)
    area(sl, 'S_key', (-6.4, -1.6, 5.6), (0, 0, .55), 1.7, 185, cool, spread=60)
    area(sl, 'S_fill', (3.5, -8, 3.4), (0, 0, .6), 5, 11, warm, spread=70)
    area(sl, 'S_top', (.5, 1.6, 9.5), (0, .6, 0), 3.4, 16, warm, spread=110)
    area(sl, 'S_strip', (0.6, 4.12, -.12), (.6, 4.55, 3.2), 6.5 if fmt == 'm' else 9, 62, amber, sy=.10, spread=170)
    area(sl, 'S_under', (0, -.6, -4.0), (0, 2, -6), 3, 1.5, amber)
    w = bpy.data.worlds.get('world') or bpy.data.worlds.new('world'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .86, .70, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .012
    cam = bpy.data.objects.get('cam')
    if not cam: cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam)
    S.camera = cam; cam.data.clip_start = .05; cam.data.clip_end = 200; cam.data.sensor_width = 36; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.dof.use_dof = True; cam.data.dof.aperture_blades = 9
    return dict(room=room, sauna=sl, studio=tl, hat=hc, cam=cam)

def settings(W, H, spp, pct=100, dn=False):
    S = bpy.context.scene; S.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'METAL'
    c = S.cycles; c.device = 'GPU'; c.samples = spp; c.use_adaptive_sampling = False; c.max_bounces = 6; c.diffuse_bounces = 4; c.glossy_bounces = 2; c.transmission_bounces = 4; c.transparent_max_bounces = 4; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 4; c.sample_clamp_direct = 12
    S.cycles_curves.shape = 'RIBBONS'; S.render.hair_type = 'STRIP'; c.pixel_filter_type = 'BLACKMAN_HARRIS'; c.filter_width = 1.35; S.render.use_persistent_data = True
    S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = W, H, pct
    S.render.use_border = False; c.use_denoising = dn; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'
    i = S.render.image_settings; i.file_format = 'OPEN_EXR_MULTILAYER'; bpy.context.view_layer.cycles.denoising_store_passes = dn; i.color_depth = '16'; i.exr_codec = 'ZIP'; i.color_mode = 'RGBA'

def pose(cam, loc, at, width, dist=None, shift=(0, 0), D=.2, focus=None, roll=0):
    """width = scene units spanned by the frame at the target; shift in frame fractions (x of width, y of width)."""
    loc, at = Vector(loc), Vector(at); d = (at - loc).length; cam.location = loc
    cam.rotation_euler = (at - loc).to_track_quat('-Z', 'Y').to_euler(); c = cam.data; c.lens = 36 * d / width; c.shift_x, c.shift_y = shift
    c.dof.focus_distance = focus if focus else d; c.dof.aperture_fstop = c.lens * 1e-3 / max(D, 1e-4)

def place_hat(pos, yaw, tilt=0, roll=0, axis_yaw=0):
    """yaw about the hat's own axis (0 = logo to camera), tilt = opening towards the camera, roll = lean in frame."""
    h = bpy.data.objects['hat_felt']; h.rotation_mode = 'QUATERNION'
    M = Matrix.Rotation(roll, 3, 'Y') @ Matrix.Rotation(tilt, 3, 'X') @ Matrix.Rotation(math.pi + yaw, 3, 'Z'); h.rotation_quaternion = M.to_quaternion(); h.location = pos

RAW = .45      # share of undenoised fibre detail kept in the final image
def grade(rgb, ev=0., wb=(1, 1, 1), sh=.62):
    x = np.clip(rgb * 2 ** ev * np.array(wb), 0, None); x = np.where(x < sh, x, sh + (1 - sh) * (1 - np.exp(-(x - sh) / (1 - sh)))); 
    return np.where(x <= .0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - .055)

def load(path):
    import OpenImageIO as oiio
    i = oiio.ImageInput.open(path); s = i.spec(); a = np.array(i.read_image(0, s.nchannels, 'float')).reshape(s.height, s.width, s.nchannels); i.close(); n = list(s.channelnames)
    get = lambda p: a[..., [n.index(k) for c in p[1] for k in n if k.endswith(p[0] + '.' + c)][:len(p[1])]]
    if s.nchannels <= 4: return a
    c = get(('Combined', 'RGBA')) if any(k.endswith('Combined.A') for k in n) else get(('Combined', 'RGB'))
    if any('Noisy Image' in k for k in n): c = c.copy(); c[..., :3] = c[..., :3] * (1 - RAW) + get(('Noisy Image', 'RGB')) * RAW
    return c

def save(path, a):
    import OpenImageIO as oiio
    a = np.clip(a, 0, 1); a = (a * 255 + .5).astype(np.uint8); o = oiio.ImageOutput.create(path); o.open(path, oiio.ImageSpec(a.shape[1], a.shape[0], a.shape[2], 'uint8')); o.write_image(np.ascontiguousarray(a)); o.close()

def shoot(png, ev=0, wb=(1, 1, 1)):
    S = bpy.context.scene; S.render.filepath = os.path.abspath(HERE + '/../work/tmp.exr'); bpy.ops.render.render(write_still=True); a = load(S.render.filepath); save(png, grade(a[..., :3], ev, wb)); return a
