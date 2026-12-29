"""Quick look at the hat. blender -b work/hat.blend -P test_macro.py -- view out.png W H spp"""
import bpy, sys, os, math, numpy as np, time
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]; view, out, W, Hh, spp = a[0], a[1], int(a[2]), int(a[3]), int(a[4])
S = bpy.context.scene; S.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'METAL'
S.cycles.device = 'GPU'; S.cycles.samples = spp; S.cycles.use_denoising = False; S.cycles.max_bounces = 6; S.cycles.diffuse_bounces = 4; S.cycles.transmission_bounces = 4; S.cycles.use_adaptive_sampling = False
S.cycles_curves.shape = 'RIBBONS'; S.render.hair_type = 'STRIP'; S.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; S.cycles.filter_width = 1.4
S.render.resolution_x, S.render.resolution_y = W, Hh; S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .97, .94, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .32
def area(loc, size, e, col=(1, .96, .9), at=(0, 0, 0)):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = e; l.color = col; o = bpy.data.objects.new('a', l); S.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
M = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../work/hat_meta.npz')); lg = M['logo'].reshape(-1); L = Vector((lg[0] * .01, lg[1] * .01, (lg[2] - 20) * .01))
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; cam.clip_start = .01
def look(loc, at, mmw=None, lens=85, roll=0):
    co.location = loc; co.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens; cam.sensor_fit = 'HORIZONTAL'
if view == 'logo': look(L + Vector((.1, 3.2, .95)), L + Vector((0, 0, -.02)), lens=36 * 3.34 / .46); area((4.5, 3.0, 3.2), 1.0, 330)
if view == 'edge': look(L + Vector((-1.2, 2.6, .35)), L + Vector((-.45, 0, -.12)), lens=36 * 2.9 / .34); area((4.5, 3.0, 3.2), 1.0, 330)
if view == 'full': look(Vector((2.0, 7.5, 1.7)), (0, 0, -.02), lens=36 * 7.9 / 2.9); area((5, 2.5, 3.5), 1.6, 420)
if view == 'under': look(Vector((-1.5, -6.5, -4.2)), (0, 0, -.1), lens=36 * 7.9 / 3.1); area((4, -3.5, 1.5), 1.8, 420)
t = time.time(); S.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True); print('RENDER %s %.1fs' % (view, time.time() - t), flush=True)
