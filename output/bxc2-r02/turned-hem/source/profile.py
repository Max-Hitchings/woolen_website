"""Render-only textile variant. Use the R02 master surface above the turn-under."""

import json
from math import pi
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline

root = Path.home() / "Documents/ChatGPT/woolen_astra_test/studies/bx0_core_fit"
poles = np.array(
    json.loads((root / "parameters/BXC2.json").read_text())["resolved_controls"][
        "poles"
    ]
)
# R02 uses this crown with a flat 30 mm drop instead of the original front lift.
s = np.linspace(0, 1, 801)[:, None]
b = np.hstack([(1 - s) ** 3, 3 * s * (1 - s) ** 2, 3 * s * s * (1 - s), s**3])
d = np.hstack(
    [-3 * (1 - s) ** 2, 3 * (1 - s) * (1 - 3 * s), 3 * s * (2 - 3 * s), 3 * s * s]
)
rings = 248
n = rings * 6
angle = np.arange(n) * 2 * pi / n
cs = np.cos(angle)
sn = np.sin(angle)


def evaluate(theta):
    c, t = np.cos(theta), np.sin(theta)
    p = np.vstack([(b @ poles[i : i + 4])[:-1] for i in [0, 3, 6]])
    v = np.vstack([(d @ poles[i : i + 4])[:-1] for i in [0, 3, 6]])
    a = np.stack([p[:, 0] * c, p[:, 1] * t, p[:, 2]], axis=-1)
    u = np.stack([-p[:, 0] * t, p[:, 1] * c, np.zeros(len(p))], axis=-1)
    w = np.stack([v[:, 0] * c, v[:, 1] * t, v[:, 2]], axis=-1)
    normal = np.cross(w, u)
    normal[0] = [0, 0, 1]
    return a, a + normal / np.linalg.norm(normal, axis=1)[:, None] * 5


# Parameterise with horizontal sections independently of CAD triangulation.
z1 = np.r_[
    np.linspace(90, 75, 37, endpoint=False),
    np.linspace(75, 6, 80, endpoint=False),
    np.linspace(6, -5, 36, endpoint=False),
    np.linspace(-5, -21, 22, endpoint=False),
    np.linspace(-21, -26, 41),
]
z2 = np.r_[
    np.linspace(-25, -19, 21, endpoint=False),
    np.linspace(-19, 6, 27, endpoint=False),
    np.linspace(6, 75, 60, endpoint=False),
    np.linspace(75, 85, 29),
]


def cross(z, r, a):
    return np.array([np.interp(z, a[::-1, 2], a[::-1, i]) for i in [0, 1]]).T


def sample(t):
    a, outer = evaluate(t)
    xy = cross(z1, t, outer)
    back = cross(z2, t, a)
    edge = cross([-30], t, outer)[0]
    e = edge / np.linalg.norm(edge)
    # Normalised seam profile measured from the projected edge of the level trim.
    start = (xy[-1] - edge) @ e
    end = (back[0] - edge) @ e
    # Front and side sections differ in slope. Turn the cloth under, up, and back
    # to the inside face with a shallow gap at the upper edge of the return.
    knots = np.array(
        [
            [start, -26],
            [start + 0.54, -26.76],
            [-0.92, -27.78],
            [-0.97, -28.7],
            [-1.51, -29.48],
            [-2.40, -29.96],
            [-3.42, -29.94],
            [-4.48, -29.56],
            [end + 0.65, -27.7],
            [end - 0.95, -25.65],
            [0, -23.9],
            [0, -22.95],
            [0, -22.42],
            [0, -21.93],
            [0, -21.44],
            [0, -21.68],
            [0, -22.34],
            [0, -23.05],
            [end - 0.5, -24.2],
            [end, -25],
        ]
    )
    slope = (back[0] - back[10]) @ e / (z2[10] - z2[0])
    # Keep the return tucked behind the inner shell at all azimuths.
    knots[14:18, 0] = (
        end - slope * (knots[14:18, 1] + 25) - np.array([1.12, 0.52, 0.49, 0.38])
    )
    knots[10:14, 0] = (
        end - slope * (knots[10:14, 1] + 25) - np.array([1.99, 2.16, 2.3, 2.12])
    )
    length = np.r_[0, np.cumsum(np.linalg.norm(np.diff(knots, axis=0), axis=1))]
    r, h = CubicSpline(length, knots)(np.linspace(0, length[-1], 92)[1:-1]).T
    join = edge + r[:, None] * e
    return np.vstack([np.c_[xy, z1], np.c_[join, h], np.c_[back, z2]])


angles = np.linspace(0, 2 * pi, 97)
v = CubicSpline(angles, np.array([sample(t) for t in angles]), axis=0)(angle)
# Independent sample of the master, before textile deformation, for the STEP check.
np.savez("reference.npz", v=v.reshape(-1, 3))
# Smooth low-amplitude hand forming and a pressed break at the brim.
x, y, z = v.transpose(2, 0, 1)
rho = np.hypot(x, y)
t = angle[:, None]
shape = np.clip(rho / 82, 0, 1) ** 2
rim = np.clip((-z - 9) / 19, 0, 1)
wave = (
    0.37 * np.sin(3 * t + 0.6)
    + 0.22 * np.sin(5 * t - 0.65)
    + 0.12 * np.cos(8 * t + 1.2)
)
warp = shape * (
    0.46 * np.sin(3 * t + z * 0.047)
    + 0.23 * np.cos(6 * t - z * 0.052)
    + 0.17 * np.cos(10 * t + z * 0.09)
)
crease = z + 0.22 * np.sin(3 * t) - 0.26
warp += 0.105 * np.sin(y * 0.15 + x * 0.08 + z * 0.093) + 0.085 * np.sin(
    x * 0.22 - y * 0.078 + z * 0.026
)
warp += shape * (
    -0.48 * np.exp(-((crease / 2.15) ** 2))
    - 1.19 * np.exp(-((crease / 8) ** 2))
    + 0.45 * np.exp(-(((z + 17) / 9) ** 2))
)
# Lockstitch path on the pressed underside and face of the folded brim.
stitch_phase = np.cos(rings * t)
line = z + 24.55 + 0.068 * np.cos(11 * t) + 0.06 * np.sin(25 * t)
dip = (0.38 + 0.148 * stitch_phase) * np.exp(-((line / 0.39) ** 2)) + 0.23 * np.exp(
    -((line / 1.27) ** 2)
)
warp[:, : len(z1)] -= dip[:, : len(z1)]
warp += 0.27 * np.exp(-(((z + 27.4) / 1.5) ** 2))
z += shape * wave * (0.3 + 0.91 * rim) + 0.16 * np.sin(x * 0.075 + y * 0.083) * shape
z += np.clip((z - 38) / 50, 0, 1) * (
    0.37 * np.sin(x * 0.046 + y * 0.011) + 0.235 * np.sin(y * 0.086 - x * 0.038)
)
x += cs[:, None] * warp * shape
y += sn[:, None] * warp * shape


def normals(v):
    q = np.cross(np.gradient(v, axis=1), np.roll(v, -1, axis=0) - np.roll(v, 1, axis=0))
    return q / np.maximum(np.linalg.norm(q, axis=-1, keepdims=True), 1e-10)


normal = normals(v)


def sewing(outside):
    j = (
        np.arange(len(z1) - 36, len(z1) - 3)
        if outside
        else np.arange(len(z1) + 31, len(z1) + 60)
    )
    score = np.abs(line[:, j]) if outside else np.abs(line[:, j] + 0.51)
    k = j[score.argmin(axis=1)]
    a = np.arange(n)
    pts = v[a, k]
    no = normal[a, k]
    # Smooth the thread path between dents.
    from scipy.ndimage import gaussian_filter1d

    p = gaussian_filter1d(pts, 1.14, axis=0, mode="wrap")
    npth = gaussian_filter1d(no, 2.4, axis=0, mode="wrap")
    thread = p + npth * np.array([-0.30, 0.03, 0.125, 0.152, 0.125, 0.03])[a % 6, None]
    return np.vstack((thread, thread[0])).reshape(-1, 3)


seam = sewing(True)
inside = sewing(False)
# Connected ring topology including a single vertex at each pole.
cols = v.shape[1]
g = np.arange(n * cols).reshape(n, cols)
g[:, 0] = 0
g[:, -1] = cols - 1
a = g[:, :-1]
b = g[:, 1:]
c = np.roll(b, -1, axis=0)
d = np.roll(a, -1, axis=0)
faces = np.vstack(
    [
        np.stack([a, b, c], axis=2)[:, :-1].reshape(-1, 3),
        np.stack([a, c, d], axis=2)[:, 1:].reshape(-1, 3),
    ]
)
used, idx = np.unique(faces, return_inverse=True)
vv = v.reshape(-1, 3)[used]
np.savez("fold.npz", v=vv, f=idx.reshape(-1, 3), seam=seam, inside=inside)
print(vv.min(0), vv.max(0), len(faces), seam[n // 4], inside[n // 4])
print(v[n // 4, len(z1) - 4 : len(z1) + 99 : 4, 1:].round(2))
