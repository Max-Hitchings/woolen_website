from pathlib import Path

import numpy as np
from svgpathtools import svg2paths

ps, _ = svg2paths(
    str(
        Path.home()
        / "Documents/ChatGPT/woolen_astra_test/blender_workflow/branding_update/woolen_source.svg"
    )
)
# Satin rails follow the user vector. Split at the actual stroke junctions,
# leaving enough overlap for the stitch to turn under at corners.
scale = 8 / (523.261760796 - 42.427782)
rng = np.random.default_rng(218)
yarn = []


def stitch(a, b):
    xy = np.linspace(a, b, 11)
    xy[:, 0] -= 1113.70976
    xy[:, 1] = 282.844771 - xy[:, 1]
    yarn.append(xy * scale)


def rail(l, r):
    def interp(v):
        v = np.array(v)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(v, axis=0), axis=1))]
        return s[-1], lambda t: np.array([np.interp(t * s[-1], s, x) for x in v.T])

    a, f = interp(l)
    b, g = interp(r)
    for t in np.linspace(0, 1, 1 + round(max(a, b) * scale / 0.133)):
        stitch(f(t), g(t))


def segment(p, i, j):
    a = np.array([p[k].point(t) for k in range(i, j) for t in np.linspace(0, 1, 51)])
    return np.c_[a.real, a.imag]


rail([[103, 202], [220, 514]], [[168, 202], [244, 419], [245, 513]])
rail([[244, 513], [245, 417], [315, 202]], [[269, 513], [342, 297], [342, 202]])
rail([[340, 202], [340, 300], [413, 514]], [[365, 202], [436, 419], [436, 514]])
rail([[436, 514], [436, 419], [514, 202]], [[462, 514], [577, 202]])


def radial(v, center, angles):
    v = v - center
    t = np.arctan2(v[:, 1], v[:, 0])
    return (
        np.stack([np.interp(angles, t, x, period=np.pi * 2) for x in v.T], axis=-1)
        + center
    )


for i in [2, 3]:
    p = ps[i]
    center = np.array([sum(p.bbox()[:2]) / 2, 357.3])
    t = np.linspace(0, 2 * np.pi, 130, endpoint=False)
    for a, b in zip(
        radial(segment(p, 0, 6), center, t), radial(segment(p, 6, 15), center, t)
    ):
        stitch(a, b)
rail([[1353, 42.5], [1353, 514]], [[1413.6, 42.5], [1413.6, 514]])
p = ps[1]
rail(
    np.vstack(([1788, 438], segment(p, 0, 3))),
    np.vstack(([1736, 417], segment(p, 9, 12)[::-1])),
)
outer = segment(p, 3, 8)
rail(outer, np.vstack(([1542, 372], segment(p, 17, 20)[::-1], [1730, 378])))
rail([[1540, 332], [1770, 332]], [[1540, 382], [1770, 382]])
p = ps[4]
rail([[1849, 202], [1849, 514]], [[1909, 202], [1909, 514]])
rail(np.vstack((segment(p, 18, 20), segment(p, 0, 4))), segment(p, 5, 12)[::-1])
np.save("yarn.npy", yarn)
print(len(yarn), np.asarray(yarn).min((0, 1)), np.asarray(yarn).max((0, 1)))
