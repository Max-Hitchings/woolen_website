import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

s = np.load("shell.npz")
a = BVHTree.FromPolygons(s["v"].tolist(), s["f"].tolist(), all_triangles=True)
for name in ("reference", "fold"):
    v = np.load(name + ".npz")["v"]
    v = v[v[:, 2] > -19][::80]
    d = np.array([a.find_nearest(Vector(p))[3] for p in v])
    print(name, "median,p99,worst", np.percentile(d, [50, 99, 100]))
