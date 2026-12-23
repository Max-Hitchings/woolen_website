import math
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy as b
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index("--") + 1 :]
resolution, samples, start, stop = map(int, args)
b.ops.wm.read_factory_settings(use_empty=True)
s = b.context.scene


def obj(name, data):
    ob = b.data.objects.new(name, data)
    s.collection.objects.link(ob)
    return ob


data = np.load("fold.npz")
v = data["v"]
f = data["f"]
mesh = b.data.meshes.new("BXC2 Rev02")
mesh.from_pydata(v.tolist(), [], f.tolist())
mesh.update()
mesh.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
hat = obj("R02", mesh)
tree = BVHTree.FromPolygons(v.tolist(), f.tolist(), all_triangles=True)


def material(name, color):
    mat = b.data.materials.new(name)
    mat.use_nodes = True
    bs = mat.node_tree.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Roughness"].default_value = 0.89
    bs.inputs["Specular IOR Level"].default_value = 0.17
    return mat, bs


color = (0.558, 0.485, 0.430)
felt, bs = material("Wool", color)
mesh.materials.append(felt)
bs.inputs["Sheen Weight"].default_value = 0.32
n = felt.node_tree.nodes
link = felt.node_tree.links.new


def node(t, **kw):
    no = n.new("ShaderNode" + t)
    for k, x in kw.items():
        no.inputs[k].default_value = x
    return no


tex = node("TexCoord")


def noise(scale, detail):
    o = node("TexNoise", Scale=scale, Detail=detail, Roughness=0.65)
    link(tex.outputs["Object"], o.inputs[0])
    return o.outputs[0]


a = noise(1.6, 3)
c = noise(0.23, 4)
d = noise(9, 1)


def calc(op, x, y):
    o = node("Math")
    o.operation = op
    link(x, o.inputs[0])
    if type(y) == float:
        o.inputs[1].default_value = y
    else:
        link(y, o.inputs[1])
    return o.outputs[0]


# Project the photographed merino into object space. Mirrored coordinates keep
# the sampled area inside the unbranded middle of the felt, including at seams.
def vmath(op, x, y):
    o = node("VectorMath")
    o.operation = op
    link(x, o.inputs[0])
    if isinstance(y, tuple):
        o.inputs[1].default_value = y
    else:
        link(y, o.inputs[1])
    return o.outputs[0]


def triplet(a):
    return (a, a, a)


disturb = node("TexNoise", Scale=0.078, Detail=3.0, Roughness=0.56)
link(tex.outputs["Object"], disturb.inputs[0])
coord = vmath(
    "ADD",
    tex.outputs["Object"],
    vmath("MULTIPLY", disturb.outputs["Color"], triplet(5.3)),
)


def felt_sample(co):
    co = vmath("MULTIPLY", co, triplet(0.0076))
    co = vmath(
        "ABSOLUTE",
        vmath(
            "SUBTRACT",
            vmath("MODULO", vmath("ADD", co, triplet(3.3)), triplet(0.56)),
            triplet(0.28),
        ),
        triplet(0),
    )
    co = vmath("ADD", co, triplet(0.336))
    photo = node("TexImage")
    photo.image = ref
    photo.projection = "BOX"
    photo.projection_blend = 0.38
    link(co, photo.inputs["Vector"])
    return photo.outputs[0]


ref = b.data.images.load(
    str(
        Path.home()
        / "Documents/ChatGPT/woolen_astra_test/blender_workflow/assets/manufactured_hat/reference.png"
    )
)
ref.colorspace_settings.name = "Non-Color"
feltmap = felt_sample(coord)
w = calc("ADD", calc("MULTIPLY", a, 0.42), calc("MULTIPLY", c, 0.58))
value = calc(
    "ADD",
    calc("MULTIPLY", calc("SUBTRACT", feltmap, 0.69), 1.31),
    calc("MULTIPLY", w, 0.88),
)
r = node("ValToRGB")
r.color_ramp.elements[0].position = 0.11
r.color_ramp.elements[0].color = (0.255, 0.21, 0.16, 1)
r.color_ramp.elements[1].position = 0.91
r.color_ramp.elements[1].color = (0.84, 0.78, 0.70, 1)
link(value, r.inputs[0])
link(r.outputs[0], bs.inputs["Base Color"])
bump = node("Bump", Strength=0.65, Distance=0.26)
link(calc("ADD", value, calc("MULTIPLY", d, 0.2)), bump.inputs["Height"])
link(bump.outputs[0], bs.inputs["Normal"])
stitch, th = material("Thread", (0.79, 0.717, 0.614))
th.inputs["Sheen Weight"].default_value = 0.43
th.inputs["Roughness"].default_value = 0.51
th.inputs["Specular IOR Level"].default_value = 0.39


def curves(name, mat, paths, rad):
    cu = b.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = rad
    cu.bevel_resolution = 1
    cu.materials.append(mat)
    for path in paths:
        spl = cu.splines.new("POLY")
        spl.points.add(len(path) - 1)
        spl.points.foreach_set(
            "co", np.c_[path, np.ones(len(path))].astype("f").ravel()
        )
    return obj(name, cu)


paths = np.load("yarn.npy")
rngthread = np.random.default_rng(45)
backing = []


def thread_points():
    for path in paths:
        # A pair of fine plies per pass, each sunk at the ends.
        phase = rngthread.uniform(0, 6.28)
        # Press the thread back into the felt at stroke ends.
        x0, z0 = path[5]
        margin = 1.0
        if 3.9 < x0 < 5.15:
            margin = min(4.0 - z0, z0 + 3.85)
        elif x0 > 12:
            margin = (
                min(z0 + 3.85, 1.36 - z0) if x0 < 13.65 and z0 > 0.87 else z0 + 3.85
            )
        elif x0 < -8.8:
            margin = min(z0 + 3.85, 1.36 - z0)
        tuck = max(0, min(1, margin / 0.26)) ** 0.54
        depth = rngthread.normal(0.346, 0.019) * tuck
        for j, (x, z) in enumerate(path):
            h = j / (len(path) - 1)
            p, normal, _, _ = tree.ray_cast(
                Vector((-x, 150, z - 8.15418)), Vector((0, -1, 0))
            )
            if j == 0:
                A = []
                B = []
                C = []
                dx, dz = path[-1] - path[0]
                tangent = Vector((dz, 0, dx)).normalized()
            theta = phase + 17 * h
            u = p + normal * (-0.05 + depth * sin(pi * h) ** 0.58)
            twist = 0.038 * (cos(theta) * tangent + sin(theta) * normal)
            C.append(tuple(p + normal * (-0.096 + 0.24 * tuck * sin(pi * h) ** 0.56)))
            A.append(tuple(u + twist))
            B.append(tuple(u - twist))
        backing.append(C)
        yield A
        yield B


thread = curves("Ply satin", stitch, thread_points(), 0.059)
curves("Stitch foundation", material("Underlay", (0.44, 0.362, 0.3))[0], backing, 0.098)
lock, lb = material("Tonal lockstitch", (0.345, 0.29, 0.235))
lb.inputs["Roughness"].default_value = 0.65
curves("Face stitch and underside return", lock, [data["seam"], data["inside"]], 0.147)
# Short curled surface nap, sampled by triangle area.
rng = np.random.default_rng(244)
tri = v[f]
norm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
area = np.linalg.norm(norm, axis=1)
N = 780000
centres = tri.mean(1)
outside = np.sum(norm * (centres - [0, 0, 20]), axis=1) > 0
prob = (
    area
    * np.where(outside, 1.0, 0.19)
    * (centres[:, 1] > -120)
    * np.where(centres[:, 2] < -21, 1.48, 1.0)
)
sel = rng.choice(len(f), N, p=prob / prob.sum())
p = np.einsum("ij,ijk->ik", rng.dirichlet([1, 1, 1], N), tri[sel])
normal = norm[sel] / area[sel, None]
tangent = np.cross(normal, rng.normal(size=(N, 3)))
tangent /= np.linalg.norm(tangent, axis=1)[:, None]
bend = np.cross(normal, tangent)
u = np.linspace(-0.5, 0.5, 7)[None, :, None]


def rand(a, d):
    return rng.uniform(a, d, (N, 1, 1))


span = rand(0.63, 2.35)
arc = rand(0.04, 0.17) * np.sin(u * rand(4, 11) + rand(-pi, pi))
loft = rand(0.06, 0.33) * np.cos(u * pi) + rand(0.0, 0.04)
fly = rand(0, 1) > 0.978
loft += fly * (u + 0.5) * rand(0.32, 1.43)
pts = (
    p[:, None, :]
    + tangent[:, None, :] * (span * u)
    + normal[:, None, :] * loft
    + bend[:, None, :] * arc
)
# Trim fibres where the needle has compressed the felt.
mask = np.zeros((2000, 900), bool)
for st in np.asarray(paths).reshape(-1, 2):
    x, z = np.rint((st + [20, 9]) * 50).astype(int)
    mask[x - 12 : x + 13, z - 12 : z + 13] = True
near = (abs(p[:, 0]) < 20) & (p[:, 1] > 100) & (abs(p[:, 2] + 8.154) < 8)
xz = ((pts[near][:, :, [0, 2]] * [-1, 1] + [20, 17.154]) * 50).astype(int)
hit = np.where(near)[0][
    np.any(mask[xz[:, :, 0].clip(0, 1999), xz[:, :, 1].clip(0, 899)], axis=1)
]
pts[hit] -= normal[hit, None, :] * 1.75
hair = b.data.hair_curves.new("Merino")
hair.add_curves([7] * N)
hair.position_data.foreach_set("vector", pts.astype("f").ravel())
rad = hair.attributes.new("radius", "FLOAT", "POINT")
radii = rng.uniform(0.011, 0.023, (N, 1)) * [0.36, 0.86, 0.98, 1, 0.94, 0.75, 0.23]
rad.data.foreach_set("value", radii.astype("f").ravel())
fibres = obj("Felt", hair)
wool, wb = material("Filament", (0.81, 0.74, 0.655))
wb.inputs["Sheen Weight"].default_value = 0.66
wb.inputs["Roughness"].default_value = 0.54
wb.inputs["Specular IOR Level"].default_value = 0.43
wb.inputs["Emission Color"].default_value = (0.88, 0.7, 0.48, 1)
wb.inputs["Emission Strength"].default_value = 0.032
hair.materials.append(wool)
del pts, radii, tri
s.world = b.data.worlds.new("Sauna")
s.world.use_nodes = True
bg = s.world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.61, 0.532, 0.426, 1)
bg.inputs[1].default_value = 0.38


def light(name, loc, power, size, c):
    l = b.data.lights.new(name, "AREA")
    l.energy = power * 1000
    l.shape = "DISK"
    l.size = size
    l.color = c
    ob = obj(name, l)
    ob.location = loc
    ob.rotation_euler = (
        (Vector((0, 0, 30)) - ob.location).to_track_quat("-Z", "Y").to_euler()
    )
    return l


key = light("Window", (305, 103, 203), 2440, 133, (1, 0.90, 0.76))
rim = light("Edge", (50, -230, 245), 2110, 92, (1, 0.935, 0.825))
fill = light("Bounce", (-284, 200, 104), 480, 355, (1, 0.93, 0.845))
edge = light("Skim", (210, -270, 80), 600, 110, (1, 0.9, 0.77))
under = light("Bench reflection", (186, 80, -182), 48, 240, (1, 0.86, 0.73))
cam = obj("Camera", b.data.cameras.new("Lens"))
s.camera = cam
cam.data.type = "PERSP"
cam.data.lens = 137
cam.data.ortho_scale = 256
cam.data.clip_end = 2600
s.render.engine = "CYCLES"
s.cycles.samples = samples
s.cycles.max_bounces = 1
s.cycles.use_denoising = True
s.cycles.denoising_prefilter = "ACCURATE"
s.render.film_transparent = True
s.render.resolution_percentage = 100
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGBA"
s.render.use_persistent_data = True
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - High Contrast"
s.view_settings.exposure = 0.41
s.render.resolution_x = resolution
s.render.resolution_y = round(resolution * 0.75)
prefs = b.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.refresh_devices()
for device in prefs.devices:
    device.use = device.type == "METAL"
s.cycles.device = "GPU"
for frame in range(start, stop + 1):
    if samples == 0:
        resolution, s.cycles.samples = {
            0: (2160, 22),
            18: (1728, 16),
            36: (1920, 16),
            37: (2304, 24),
        }.get(frame, (1152, 10))
    s.render.resolution_x = resolution
    s.render.resolution_y = round(resolution * 0.75)
    cam.data.ortho_scale = 256
    cam.data.lens = 137
    cam.data.shift_y = 0
    t = min(1, frame / 36)
    angle = math.radians(-25 + 25 * t - 29 * sin(pi * t))
    el = math.radians(5.05 - 20.85 * sin(pi * t) + 1.15 * t)
    fill.energy = (195 + 112 * sin(pi * t) - 39 * t**4) * 1000
    under.energy = (32 + 117 * sin(pi * t) + 29 * t) * 1000
    b.data.objects["Window"].location = (
        305,
        215 + 118 * sin(pi * t) - 21 * t**4,
        204 - 66 * t**4,
    )
    cam.location = (
        1000 * sin(angle) * cos(el),
        1000 * cos(angle) * cos(el),
        30 + 1000 * sin(el),
    )
    cam.rotation_euler = (
        (Vector((0, 0, 30)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    )
    if frame == 37:
        cam.data.lens = 274
        cam.data.shift_y = -0.375
    s.render.filepath = f"final-{frame}.png"
    b.ops.render.render(write_still=True)
prefs = b.context.preferences.addons["cycles"].preferences
prefs.refresh_devices()
print([(d.name, d.type) for d in prefs.devices])
