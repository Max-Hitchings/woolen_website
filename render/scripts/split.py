"""Cut a sharp film into one file for every group of frames, so the page can fetch what the reader looks at first.

    python3 split.py <film> <out dir>

Takes what shrink.py writes for `sharp`. No picture is encoded again and no motion changes; they only move.
Writes <name>-sharp-<hash>/ with
head.film  the JSON header; `sides` holds the length of the motion data of every group
<n>.film   group n: its deflated motion data, then its H.264 samples"""
import hashlib, json, os, sys, zlib

from shrink import read


def main():
    source, out = sys.argv[1:3]
    head, side, samples = read(source)
    raw, count, gop, start = zlib.decompress(side, -15), len(samples), head["gop"], head["i0"]
    at = 0

    def section(sizes):
        """The next part of the motion data, by frame. Deltas run along rows, so frames come apart as they are."""
        nonlocal at
        frames = []
        for size in sizes:
            frames.append(raw[at:at + size])
            at += size
        return frames

    hat, mask, rooms = head["gw"] * head["gh"] * 2, head["mw"] * head["mh"], head["room"]
    outside = [section([hat] * count), section([head["rw"] * head["rh"] * 2] * rooms),
               section([mask * (head["scale"] ** 2 if f < head["fine"] else 1) for f in range(rooms)]),
               section([head["bw"] * head["bh"] * 3] * rooms)]
    # These begin at the first frame that shows the inside of the hat.
    inside = [section([hat] * len(head["is"])), section([mask] * ((len(raw) - at) // mask))]
    assert at == len(raw)

    files, sides = [], []
    for a in range(0, count, gop):
        z = a + gop
        frames = [f for s in outside for f in s[a:z]] + [f for s in inside for f in s[max(a - start, 0):max(z - start, 0)]]
        pack = zlib.compressobj(9, zlib.DEFLATED, -15, 9)
        motion = pack.compress(b"".join(frames)) + pack.flush()
        sides.append(len(motion))
        files.append(motion + b"".join(samples[a:z]))
    del head["side"]
    files.insert(0, json.dumps(dict(head, sides=sides), separators=(",", ":")).encode())

    name = os.path.basename(source).rsplit("-", 1)[0]
    folder = os.path.join(out, "%s-%s" % (name, hashlib.md5(b"".join(files)).hexdigest()[:8]))
    os.makedirs(folder)
    for n, body in enumerate(files):
        open(os.path.join(folder, "%s.film" % (n - 1 if n else "head")), "wb").write(body)
    print("%s  %d groups  %.0f kB" % (folder, len(sides), sum(map(len, files)) / 1e3))


if __name__ == "__main__": main()
