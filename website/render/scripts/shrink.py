"""Make the light films the page loads from a full-size .film.

    python3 shrink.py <master.film> <out dir> <name> <quick|sharp> <width> <crf>

quick  every 4th frame, small: the whole shot arrives within a second and can be drawn at any position
sharp  every 2nd frame, large: takes over wherever the reader rests or scrolls gently

The motion of the dropped frames is chained into one longer move, so the player still draws the moments between.
The backgrounds behind the hat are rebuilt whole, at a third of the outline's size, from the pictures themselves.
Writes <name>-<quick|sharp>-<hash>.film. Needs ffmpeg with libx264, numpy and Pillow.
The full-size masters are in git: git show f5d1268:public/hero/iphone-3b3d502d.film (also return-iphone-2c3e75c8,
desktop-63588318 and return-desktop-0bf927b4)."""
import base64, hashlib, json, os, struct, subprocess, sys, tempfile, zlib

import numpy as np
from PIL import Image, ImageFilter

GOP = 8
BACK = 3  # backgrounds are this many times smaller than the outlines


# --- the file: "WFLM", header length, JSON header, deflated motion data, one H.264 sample per frame

def read(path):
    raw = open(path, "rb").read()
    n = struct.unpack("<I", raw[4:8])[0]
    head, at = json.loads(raw[8:8 + n]), 8 + n
    side, at = raw[at:at + head["side"]], at + head["side"]
    samples = []
    for size in head["s"]:
        samples.append(raw[at:at + size])
        at += size
    return head, side, samples


def write(folder, name, head, side, samples):
    head = dict(head, side=len(side), s=[len(x) for x in samples])
    j = json.dumps(head, separators=(",", ":")).encode()
    body = b"WFLM" + struct.pack("<I", len(j)) + j + side + b"".join(samples)
    path = os.path.join(folder, "%s-%s.film" % (name, hashlib.md5(body).hexdigest()[:8]))
    open(path, "wb").write(body)
    return path, len(body)


def annexb(head, samples):
    """Length-prefixed samples as a plain H.264 stream ffmpeg can read."""
    d, at, out = base64.b64decode(head["desc"]), 5, []
    for mask in (31, 255):
        count, at = d[at] & mask, at + 1
        for _ in range(count):
            n = int.from_bytes(d[at:at + 2], "big")
            out.append(b"\0\0\0\1" + d[at + 2:at + 2 + n])
            at += 2 + n
    for s in samples:
        at = 0
        while at < len(s):
            n = int.from_bytes(s[at:at + 4], "big")
            out.append(b"\0\0\0\1" + s[at + 4:at + 4 + n])
            at += 4 + n
    return b"".join(out)


def avcc(raw):
    """A stream made with aud=1 → samples, decoder description, codec string."""
    sps = pps = None
    out, at = [], raw.find(b"\0\0\1")
    while at >= 0:
        end = raw.find(b"\0\0\1", at + 3)
        nal = raw[at + 3:end].rstrip(b"\0") if end >= 0 else raw[at + 3:]
        at, kind = end, nal[0] & 31
        if kind == 9: out.append(b"")
        elif kind == 7: sps = nal
        elif kind == 8: pps = nal
        elif kind in (1, 5): out[-1] += len(nal).to_bytes(4, "big") + nal
    desc = bytes([1, sps[1], sps[2], sps[3], 0xFF, 0xE1]) + len(sps).to_bytes(2, "big") + sps + b"\1" + len(pps).to_bytes(2, "big") + pps
    return out, desc, "avc1.%02x%02x%02x" % tuple(sps[1:4])


# --- the motion data

def unpack(head, side):
    """The masters' motion data, row deltas undone."""
    raw, at = np.frombuffer(zlib.decompress(side, -15), np.uint8), 0

    def take(shape, axis):
        nonlocal at
        n = int(np.prod(shape))
        a, at = raw[at:at + n].reshape(shape), at + n
        return np.cumsum(a, axis=axis, dtype=np.uint8)

    h, w = head["mh"], head["mw"]
    grid, frames, rooms = (head["gh"], head["gw"], 2), len(head["s"]), head["room"]
    sizes = [head["scale"] if f < head["fine"] else 1 for f in range(rooms)]
    hat = take((frames, *grid), 2).astype(np.int8)
    room = take((rooms, head["rh"], head["rw"], 2), 2).astype(np.int8)
    masks = [take((h * k, w * k), 1) for k in sizes]
    backs = [take((h * k, w * k, 3), 1) for k in sizes]
    inner = take((len(head["is"]), *grid), 2).astype(np.int8)
    lips = take(((raw.size - at) // (w * h), h, w), 2)
    return hat, room, masks, backs, inner, lips


def pack(hat, room, masks, backs, inner, lips):
    def rows(a, axis):
        return np.diff(a.view(np.uint8).astype(np.int16), axis=axis, prepend=0).astype(np.uint8).tobytes()
    z = zlib.compressobj(9, zlib.DEFLATED, -15)
    parts = [rows(hat, 2), rows(room, 2), *(rows(m, 1) for m in masks), *(rows(b, 1) for b in backs)]
    if len(inner): parts += [rows(inner, 2), rows(lips, 2)]
    return z.compress(b"".join(parts)) + z.flush()


def sample(field, x, y):
    """The field at x, y (0..1), with the cubic B-spline the shader uses."""
    gh, gw = field.shape[:2]

    def basis(v, n):
        t = np.clip(v, -.2, 1.2) * n - .5
        i = np.floor(t).astype(int)
        t = t - i
        w = np.stack([(1 - t) ** 3, 4 - 6 * t * t + 3 * t ** 3, 1 + 3 * t + 3 * t * t - 3 * t ** 3, t ** 3], -1) / 6
        return np.clip(i[..., None] + np.arange(-1, 3), 0, n - 1), w

    (ix, wx), (iy, wy) = basis(x, gw), basis(y, gh)
    return np.einsum("...j,...i,...jic->...c", wy, wx, field[iy[..., :, None], ix[..., None, :]])


def chain(fields, aspect):
    """Fields of consecutive gaps, in frame widths → one field for them all, as seen from the middle."""
    if len(fields) == 1: return fields[0]
    gh, gw = fields[0].shape[:2]
    k, mid = np.array([1, aspect]), len(fields) // 2
    gy, gx = np.meshgrid((np.arange(gh) + .5) / gh, (np.arange(gw) + .5) / gw, indexing="ij")
    here = np.stack([gx, gy], -1)

    def trace(p, steps, sign):
        for f in steps:
            d = sample(f, p[..., 0], p[..., 1]) * k
            for _ in range(2):
                m = p + sign * d / 2
                d = sample(f, m[..., 0], m[..., 1]) * k
            p = p + sign * d
        return p

    q = here.copy()
    for _ in range(6):
        after, before = trace(q, fields[mid:], 1), trace(q, fields[:mid][::-1], -1)
        q = q + here - (after + before) / 2
    move = (after - before) / k
    out = move.copy()
    for _ in range(6): out += move - sample(out, gx, gy)  # the spline smooths, so sharpen to match
    return out


def quantise(fields, shape):
    if not fields: return np.zeros((0, *shape), np.int8), []
    scale = [max(float(np.abs(f).max()), 1e-6) for f in fields]
    return np.stack([np.round(f / s * 127).astype(np.int8) for f, s in zip(fields, scale)]), [round(s, 7) for s in scale]


def fill(v, w):
    """Smoothly fills the parts of picture v where the weight w is 0."""
    if min(v.shape[:2]) <= 2:
        return np.broadcast_to((v * w[..., None]).sum((0, 1)) / max(w.sum(), 1e-6), v.shape)
    h, wd = v.shape[:2]
    pad = lambda a: np.pad(a, ((0, h % 2), (0, wd % 2)) + ((0, 0),) * (a.ndim - 2))
    half = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, *a.shape[2:]).sum((1, 3))
    total, weight = half(pad(v * w[..., None])), half(pad(w))
    low = fill(total / np.maximum(weight, 1e-6)[..., None], np.minimum(weight, 1))
    up = np.stack([np.asarray(Image.fromarray(low[..., c].astype("f4")).resize((wd + wd % 2, h + h % 2), Image.BILINEAR))[:h, :wd] for c in range(3)], -1)
    return v * w[..., None] + up * (1 - w[..., None])


def backgrounds(head, stream, masks, backs, keep):
    """The room without the hat, in 6 bits: the picture where the hat is not, the master's own ring at its outline."""
    w, h = head["mw"] // BACK, head["mh"] // BACK
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", stream, "-frames:v", str(head["room"]), "-vf",
                          "scale=%d:%d:flags=area:in_color_matrix=bt709,format=rgb24" % (w, h), "-f", "rawvideo", "-"],
                         check=True, stdout=subprocess.PIPE).stdout
    pictures = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3).astype("f4") / 4
    area = lambda a: np.asarray(Image.fromarray(a.astype("f4")).resize((w, h), Image.BOX))
    out = []
    for i in keep:
        b = backs[i].astype("f4")
        has = (b.max(-1) > 0).astype("f4")
        share = area(has)
        ring = np.stack([area(b[..., c] * has) / np.maximum(share, 1e-6) for c in range(3)], -1)
        hat = Image.fromarray(masks[i]).resize((w, h), Image.BOX).filter(ImageFilter.MaxFilter(5))
        known = share > .99
        free = np.asarray(hat) <= 3
        v = np.where(known[..., None], ring, pictures[i])
        out.append(np.clip(np.round(fill(v, (known | free).astype("f4"))), 0, 63).astype(np.uint8))
    return out, w, h


# --- the pictures

def encode(stream, head, keep, w, h, crf):
    u = [head["u"][i] for i in keep]
    logo = next((i for i, x in enumerate(u) if x >= .9), len(u))
    # The hero ends, and the return begins, on the logo: spend more there.
    a, b = (logo, len(u) - 1) if u[-1] <= 1 else (0, min(7, len(u) - 1))
    params = ("scenecut=0:open-gop=0:keyint=%d:min-keyint=%d:bframes=0:fullrange=off:colormatrix=bt709:colorprim=bt709:"
              "transfer=iec61966-2-1:annexb=1:repeat-headers=1:aud=1:zones=%d,%d,b=1.7:ref=4:chroma-qp-offset=-6:aq-mode=3:"
              "aq-strength=1.3:psy-rd=0.7,0:deblock=-1,-1:mbtree=0:ipratio=1.0" % (GOP, GOP, a, b))
    pick = "+".join("eq(n\\,%d)" % i for i in keep)
    return subprocess.run(["ffmpeg", "-v", "error", "-framerate", "30", "-i", stream, "-vf",
                           "select='%s',setpts=N/30/TB,scale=%d:%d:flags=lanczos+accurate_rnd:in_color_matrix=bt709:out_color_matrix=bt709,format=yuv420p" % (pick, w, h),
                           "-r", "30", "-c:v", "libx264", "-profile:v", "high", "-preset", "veryslow", "-crf", str(crf),
                           "-x264-params", params, "-f", "h264", "-"], check=True, stdout=subprocess.PIPE).stdout


def main():
    source, folder, name, tier, width, crf = sys.argv[1:7]
    head, side, samples = read(source)
    hat, room, masks, backs, inner, lips = unpack(head, side)
    step, last = {"quick": 4, "sharp": 2}[tier], len(samples) - 1
    # The inside of the hat has motion of its own; the frames where that starts and stops always stay.
    i0, i1 = head["i0"], head["i0"] + len(inner)
    keep = sorted({*range(0, last + 1, step), last, *((i0, i1) if len(inner) else ())})
    rooms, insides = [i for i in keep if i < head["room"]], [i for i in keep if len(inner) and i0 <= i <= i1]
    aspect, real = head["w"] / head["h"], lambda a, s: a / 127. * s

    def gaps(fields, scales, frames, first=0):
        f = [real(a, s) for a, s in zip(fields, scales)]
        return [chain(f[a - first:b - first], aspect) for a, b in zip(frames, frames[1:])]

    hats, fs = quantise(gaps(hat, head["fs"], keep) + [np.zeros(hat.shape[1:])], hat.shape[1:])
    walls, rs = quantise(gaps(room, head["rs"], rooms) + [np.zeros(room.shape[1:])], room.shape[1:])
    ins, is_ = quantise(gaps(inner, head["is"], insides, i0), hat.shape[1:])
    outlines = [masks[i] for i in rooms]
    fine = sum(i < head["fine"] for i in rooms)
    if tier == "quick":
        fine = 0
        outlines = [np.asarray(Image.fromarray(m).resize((head["mw"], head["mh"]), Image.BOX)) for m in outlines]

    w = int(width) // 2 * 2
    h = round(head["h"] * w / head["w"] / 2) * 2
    with tempfile.NamedTemporaryFile(suffix=".h264") as t:
        t.write(annexb(head, samples))
        t.flush()
        rebuilt, bw, bh = backgrounds(head, t.name, masks, backs, rooms)
        out, desc, codec = avcc(encode(t.name, head, keep, w, h, crf))
    assert len(out) == len(keep)
    motion = pack(hats, walls, outlines, rebuilt, ins, lips[[i - i0 for i in insides]] if insides else lips)
    new = dict(head, w=w, h=h, codec=codec, desc=base64.b64encode(desc).decode(), gop=GOP, k=keep, bw=bw, bh=bh, fine=fine,
               room=len(rooms), i0=insides and keep.index(i0) or 0, fs=fs, rs=rs, u=[head["u"][i] for i in keep],
               e=sum((head["e"][6 * i:6 * i + 6] for i in keep), []), **{"is": is_})
    path, size = write(folder, "%s-%s" % (name, tier), new, motion, out)
    print("%s  %d frames  pictures %.0f kB  motion %.0f kB  total %.0f kB" % (path, len(keep), sum(map(len, out)) / 1e3, len(motion) / 1e3, size / 1e3))


if __name__ == "__main__": main()
