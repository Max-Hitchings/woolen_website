"""Transparent Cycles shadow receiver in the bench plane of the opening shot."""

from math import cos, radians, sin
from pathlib import Path

import bpy as b
import numpy as np
from mathutils import Vector

b.ops.wm.read_factory_settings(use_empty=True)
s = b.context.scene


def obj(name, data):
    ob = b.data.objects.new(name, data)
    s.collection.objects.link(ob)
    return ob


data = np.load("fold.npz")
mesh = b.data.meshes.new("R02")
mesh.from_pydata(data["v"].tolist(), [], data["f"].tolist())
mesh.update()
hat = obj("R02", mesh)
hat.visible_camera = False
cam = obj("Camera", b.data.cameras.new("Lens"))
s.camera = cam
cam.data.type = "PERSP"
cam.data.lens = 137 / 1.4
cam.data.clip_end = 2600
angle = radians(-25)
el = radians(5.05)
cam.location = (
    1000 * sin(angle) * cos(el),
    1000 * cos(angle) * cos(el),
    30 + 1000 * sin(el),
)
cam.rotation_euler = (
    (Vector((0, 0, 30)) - cam.location).to_track_quat("-Z", "Y").to_euler()
)
s.world = b.data.worlds.new("Room")
s.world.use_nodes = True
s.world.node_tree.nodes["Background"].inputs[1].default_value = 0.56
b.ops.mesh.primitive_plane_add(size=3000, location=(0, 0, -30.1))
b.context.object.is_shadow_catcher = True
for loc, energy, size in [
    ((305, 162, 204), 1500, 155),
    ((-240, 170, 40), 90, 245),
    ((50, -230, 245), 490, 145),
]:
    light = b.data.lights.new("Light", "AREA")
    light.energy = energy * 1000
    light.size = size
    light.shape = "DISK"
    ob = obj("Light", light)
    ob.location = loc
    ob.rotation_euler = (
        (Vector((0, 0, 30)) - ob.location).to_track_quat("-Z", "Y").to_euler()
    )
s.render.engine = "CYCLES"
s.cycles.samples = 18
s.cycles.max_bounces = 1
s.cycles.use_denoising = True
s.render.resolution_percentage = 100
s.render.resolution_x = 1288
s.render.resolution_y = 966
s.render.film_transparent = True
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGBA"
s.render.filepath = str(Path.cwd() / "shadow.png")
b.ops.render.render(write_still=True)
