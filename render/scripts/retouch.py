"""Correct the hat's motion in a light film, so the moments between its frames look like the real ones.

    python3 retouch.py <master.film> <light.film> <out dir>

Once the camera sees inside the hat, crown and brim move apart faster than one smooth field can follow. Where they
meet, one frame then brings hat and the other brings air, and a pale ghost comes and goes beside the brim.
shrink.py drops frames that the master still has, so they show what belongs there: wherever the hat's field brings
something else, it is fitted again until both frames agree with them. Pictures and all other motion stay as they are.
Run after shrink.py, on the opening's films only (the returns never look inside the hat). Needs scipy as well."""
import os, subprocess, sys, tempfile, zlib
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import scipy.sparse as sparse
from scipy.ndimage import gaussian_filter, maximum_filter

from shrink import annexb, read, sample, write

ACROSS = 960           # work at most this wide
WRONG = .06            # a difference in lightness that shows
REACH = 32             # how far around a wrong spot the field may bend, in pixels
SCALES = (12, 6, 3, 1.6, .8)
BEND, STAY = 2., 1.    # what it costs to bend the field, and to leave the old one
CLOSE, KEEP = 8, 8.   # nearer than this to a wrong spot the wool may move; anywhere else, what a pixel's move costs
GRAIN = .008           # contrast of the wool; less than this is air
SEAM, SHARED = 14, .3  # how far each side of the brim is fitted into the other, and how much that counts


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tap(img, x, y):
    """The picture at x, y (0..1), as a texture is read."""
    h, w = img.shape
    u, v = np.clip(x * w - .5, 0, w - 1), np.clip(y * h - .5, 0, h - 1)
    i, j = np.minimum(u.astype(int), w - 2), np.minimum(v.astype(int), h - 2)
    f, g = u - i, v - j
    return (img[j, i] * (1 - f) + img[j, i + 1] * f) * (1 - g) + (img[j + 1, i] * (1 - f) + img[j + 1, i + 1] * f) * g


def pictures(path, w, h, keep=None):
    """Lightness of the film's frames, 0..1."""
    head, _, samples = read(path)
    pick = "select='%s'," % "+".join("eq(n\\,%d)" % i for i in keep) if keep else ""
    with tempfile.NamedTemporaryFile(suffix=".h264") as t:
        t.write(annexb(head, samples))
        t.flush()
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", t.name, "-vf", pick + "scale=%d:%d:flags=area,format=gray" % (w, h),
                              "-fps_mode", "passthrough", "-f", "rawvideo", "-"], check=True, stdout=subprocess.PIPE).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w)


def basis(v, n):
    t = v * n - .5
    i = np.floor(t).astype(int)
    t = t - i
    w = np.stack([(1 - t) ** 3, 4 - 6 * t * t + 3 * t ** 3, 1 + 3 * t + 3 * t * t - 3 * t ** 3, t ** 3], -1) / 6
    return np.clip(i[..., None] + np.arange(-1, 3), 0, n - 1), w


def bending(gw, gh):
    d = lambda n: np.eye(n, k=1) + np.eye(n, k=-1) - 2 * np.eye(n) + np.diag(np.r_[1, np.zeros(n - 2), 1])
    m = np.kron(np.eye(gh), d(gw)) + np.kron(d(gh), np.eye(gw))
    return m.T @ m


class Gap:
    """What the player draws between two frames, next to the real pictures from there: [(t, picture)].
    Two layers, each with a field of its own: the outside of the hat, and its inside, which turns the other way."""

    def __init__(self, a, b, lips, real, aspect):
        self.a, self.b, self.lips, self.real, self.k = a, b, lips, real, np.array([1, aspect])
        self.h, self.w = a.shape
        self.x, self.y = np.meshgrid((np.arange(self.w) + .5) / self.w, (np.arange(self.h) + .5) / self.h)

    def ends(self, field, t):
        """Where both frames are read, for every pixel."""
        d = sample(field, self.x, self.y) * self.k
        return self.reach(d, t, self.x, self.y)

    @staticmethod
    def reach(d, t, x, y):
        return (x - d[..., 0] * t, y - d[..., 1] * t), (x + d[..., 0] * (1 - t), y + d[..., 1] * (1 - t))

    def outside(self, t, a, b):
        return step(.35, .65, tap(self.lips[0], *a) * (1 - t) + tap(self.lips[1], *b) * t)

    def inside(self, a, b):
        return [1.002 - step(.1, .4, tap(m, *p)) for m, p in zip(self.lips, (a, b))]

    def off(self, hat, inner):
        """How far each moment is from the real picture."""
        out = []
        for t, real in self.real:
            a, b = self.ends(hat, t)
            lip = self.outside(t, a, b)
            c, d = self.ends(inner, t)
            u, v = self.inside(c, d)
            u, v = u * (1 - t), v * t
            seen = (tap(self.a, *a) * (1 - t) + tap(self.b, *b) * t) * lip + (tap(self.a, *c) * u + tap(self.b, *d) * v) / (u + v) * (1 - lip)
            out.append(np.abs(gaussian_filter(seen - real, .7)))
        return out

    def fit(self, old, hat=None):
        """The field again, so that either frame brings what is really there. Without hat: the outside's. With it: the inside's."""
        gh, gw = old.shape[:2]
        spots, share = np.zeros((self.h, self.w), bool), []
        for t, real in self.real:
            a, b = self.ends(old, t)
            lip = self.outside(t, *(self.ends(hat, t) if hat is not None else (a, b)))
            mine = lip if hat is None else 1 - lip
            # A little of the other side counts too: the brim runs on from one layer to the other, and they have to meet.
            share.append(np.maximum(mine, SHARED * (maximum_filter(mine, round(SEAM * self.w / ACROSS) * 2 + 1) > .5)))
            sees = (1, 1) if hat is None else self.inside(a, b)
            for p, q, s in zip((self.a, self.b), (a, b), sees):
                spots |= np.abs(gaussian_filter(tap(p, *q) - real, .7)) * s * (share[-1] > 0) > WRONG
        spots = gaussian_filter(spots.astype(float), 1.5) > .3  # single specks are only grain
        if not spots.any(): return old
        near = gaussian_filter(spots.astype(float), REACH * self.w / ACROSS) > .02
        # Wool that was in the right place has to stay there: moved by a pixel or two, its grain blurs between frames.
        # Empty air has no grain and may go anywhere.
        grain = np.sqrt(gaussian_filter(np.mean([(p - gaussian_filter(p, 2.)) ** 2 for _, p in self.real], 0), 4.))
        right = KEEP * ((gaussian_filter(spots.astype(float), CLOSE * self.w / ACROSS) < .02) & (grain > GRAIN))[near]
        x, y, share = self.x[near], self.y[near], [s[near] for s in share]
        (ix, wx), (iy, wy) = basis(x, gw), basis(y, gh)
        nodes = (iy[:, :, None] * gw + ix[:, None]).reshape(-1, 16)
        used = np.unique(nodes)
        n = len(used)
        m = sparse.csr_matrix(((wy[:, :, None] * wx[:, None]).ravel(), (np.repeat(np.arange(len(x)), 16), np.searchsorted(used, nodes.ravel()))), (len(x), n))
        hold = (m.T @ m.multiply(right[:, None] * self.w ** 2 / len(x)).tocsr()).toarray()
        cost = np.kron(np.eye(2), bending(gw, gh)[np.ix_(used, used)] * BEND + np.eye(n) * STAY + hold)
        start = old.reshape(-1, 2)[used]
        now = start.copy()
        for s in SCALES:
            s = max(s * self.w / ACROSS, .8)
            ends = [(p, np.gradient(p, axis=1) * self.w, np.gradient(p, axis=0) * self.h * self.k[1]) for p in (gaussian_filter(self.a, s), gaussian_filter(self.b, s))]
            real = [(t, gaussian_filter(p, s)[near]) for t, p in self.real]
            for _ in range(5):
                d = (m @ now) * self.k
                slope, curve = np.zeros((2, len(x))), np.zeros((3, len(x)))
                for (t, want), mine in zip(real, share):
                    a, b = self.reach(d, t, x, y)
                    sees = (1, 1) if hat is None else self.inside(a, b)
                    for (p, px, py), q, c, see in ((ends[0], a, -t, sees[0]), (ends[1], b, 1 - t, sees[1])):
                        off = tap(p, *q) - want
                        weight = mine * see / (np.abs(off) + .02) * 400 / len(real) / len(x)
                        gx, gy = tap(px, *q) * c, tap(py, *q) * c
                        slope += weight * off * (gx, gy)
                        curve += weight * np.stack([gx * gx, gx * gy, gy * gy])
                xx, xy, yy = ((m.T @ m.multiply(v[:, None]).tocsr()).toarray() for v in curve)
                full = np.block([[xx, xy], [xy, yy]]) + cost
                move = np.linalg.solve(full, -np.concatenate([m.T @ slope[0], m.T @ slope[1]]) - cost @ (now - start).T.ravel())
                now = now + np.clip(move.reshape(2, n).T, -.01, .01)
        new = old.reshape(-1, 2).copy()
        new[used] = now
        return new.reshape(old.shape)


def work(job):
    """→ the two fields as stored, their scales, and how much of the picture is wrong before and after."""
    gap, *stored = job
    real = lambda f, s: f / 127. * s

    def store(f):
        s = round(max(float(np.abs(f).max()), 1e-6), 7)
        return np.clip(np.round(f / s * 127), -127, 127).astype(np.int8), s

    hat, inner = (real(*p) for p in stored)

    def wrong(p, q):
        """For each moment, how much of the picture is wrong; and the worst spot."""
        off = gap.off(p, q)
        return [100 * (o > WRONG).mean() for o in off], max(gaussian_filter(o, 1.5).max() for o in off)

    best, before = stored, wrong(hat, inner)
    after = before
    hats = store(gap.fit(hat))
    inners = store(gap.fit(inner, real(*hats)))
    for p, q in ((hats, inners), (hats, stored[1])):
        now = wrong(real(*p), real(*q))
        if sum(now[0]) < sum(after[0]) and now[1] <= after[1]: best, after = [p, q], now
    return best, before[0], after[0]


def main():
    master, light, folder = sys.argv[1:4]
    head, side, samples = read(light)
    raw = np.frombuffer(zlib.decompress(side, -15), np.uint8)
    keep, first, count, grid = head["k"], head["i0"], len(head["is"]), (head["gh"], head["gw"], 2)
    # The motion data starts with the hat's fields and ends with those of its inside and the outlines; all as steps along a row.
    size, mask = int(np.prod(grid)), (count + 1, head["mh"], head["mw"])
    a, c = len(samples) * size, len(raw) - int(np.prod(mask))
    b = c - count * size
    hat, inner = (np.cumsum(p.reshape(-1, *grid), 2, dtype=np.uint8).view(np.int8).copy() for p in (raw[:a], raw[b:c]))
    lips = np.cumsum(raw[c:].reshape(mask), 2, dtype=np.uint8)
    w = min(head["w"], ACROSS)
    h = round(head["h"] * w / head["w"])
    frames, whole = pictures(light, w, h), pictures(master, w, h)
    assert len(frames) == len(keep) and len(whole) == keep[-1] + 1
    unit = lambda p: p / 255.

    def jobs():
        # Not the first gap and the last: the inside is a sliver in one frame and gone in the other, and pulling it into
        # place bends the stitching beside it.
        for i in range(first + 1, first + count - 1):
            a, b = keep[i], keep[i + 1]
            if b - a < 2: continue
            real = [((k - a) / (b - a), unit(whole[k])) for k in range(a + 1, b)]
            yield i, (Gap(unit(frames[i]), unit(frames[i + 1]), unit(lips[i - first:i - first + 2]), real, head["w"] / head["h"]),
                      (hat[i], head["fs"][i]), (inner[i - first], head["is"][i - first]))

    todo = list(jobs())
    with ProcessPoolExecutor() as pool:
        for (i, _), (((hat[i], head["fs"][i]), (inner[i - first], head["is"][i - first])), *parts) in zip(todo, pool.map(work, [j for _, j in todo])):
            print("frames %d to %d: wrong %s %% before, %s %% after" % (keep[i], keep[i + 1], *(" ".join("%.2f" % v for v in p) for p in parts)), flush=True)
    steps = lambda f: np.diff(f.view(np.uint8).astype(np.int16), axis=2, prepend=0).astype(np.uint8).tobytes()
    z = zlib.compressobj(9, zlib.DEFLATED, -15)
    motion = z.compress(steps(hat) + raw[a:b].tobytes() + steps(inner) + raw[c:].tobytes()) + z.flush()
    path, total = write(folder, os.path.basename(light).rsplit("-", 1)[0], head, motion, samples)
    print("%s  motion %.0f kB, was %.0f kB  total %.0f kB" % (path, len(motion) / 1e3, len(side) / 1e3, total / 1e3))


if __name__ == "__main__": main()
