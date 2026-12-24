"""Pack graded frames into the .film the hero plays.
DYLD_LIBRARY_PATH=/Applications/OBS.app/Contents/Frameworks python3 pack.py <m|d> <frames dir> <out.film> [crf] [scale]
python3 pack.py <m|d> <frames dir> <out.film> refresh <film>   new motion for an existing film, pictures untouched
Frames dir holds NNN.png plus us.npy (shot time of each frame)."""
import sys, os, json, base64, zlib, numpy as np, time
from PIL import Image, ImageFilter
import motion, x264enc
from concurrent.futures import ProcessPoolExecutor
GOP = 8
fmt = sys.argv[1] if len(sys.argv) > 1 else 'm'
def one(a): fmt, u0, u1 = a; return motion.flow(fmt, u0, u1)
def q8(f):
    """(n, gh, gw, 2) fields → int8, plus the scale of each field"""
    s = np.maximum(np.abs(f).reshape(len(f), -1).max(1), 1e-6); return np.round(f / s[:, None, None, None] * 127).astype(np.int8), [round(float(x), 7) for x in s]
def edge(f):
    """mean colour where a phone crops the top and bottom of the picture (rows 11% and 97%); on desktop, behind the copy on the left."""
    a = np.asarray(Image.open(f).convert('RGB').resize((32, 200), Image.BOX), 'f4')
    if fmt == 'd': return np.r_[a[4:60, :10].mean((0, 1)), a[90:150, :10].mean((0, 1))].round().astype(int).tolist()
    # Top: the sides only, and the cream side alone while there is one, so a crown rising into the picture does not tint the blend behind the header.
    l, r = a[21:24, :4].mean((0, 1)), a[21:24, 28:].mean((0, 1)); hi = max(l, r, key=lambda c: c[1]); w = np.clip((hi[1] - 214) / 18, 0, 1)
    return np.r_[(l + r) / 2 * (1 - w) + hi * w, a[193:196].mean((0, 1))].round().astype(int).tolist()
def yuv(a):
    f, size = a; im = Image.open(f).convert('RGB'); 
    if size and im.size != size: im = im.resize(size, Image.LANCZOS)
    return x264enc.to_yuv(np.asarray(im, 'f4') / 255)
def side_data(d, us, fl):
    """hat motion, set motion, hat outlines and tiny backgrounds, then motion and place of the inside of the hat → (deflated bytes, header fields, sizes in kB)"""
    n = len(us); gw, gh = motion.GRID[fmt]; rw, rh = motion.ROOM[fmt]
    # Side data: hat motion for every frame; set motion, hat outlines and a tiny background without the hat while the room is there. Delta-coded along rows and deflated.
    nr = 0
    while nr < n and all(os.path.exists(d + '/%s%03d.png' % (k, nr)) for k in 'ab'): nr += 1
    hat, fs_ = q8(np.stack([f[0] for f in fl])); room, rs = q8(np.stack([f[1] if f[1] is not None else np.zeros((rh, rw, 2)) for f in fl[:nr]])); mk = [np.asarray(Image.open(d + '/a%03d.png' % i)) for i in range(nr)]; mh, mw = mk[-1].shape; fine = sum(m.shape[1] > mw for m in mk)
    # The tiny background only ever corrects a sliver beside the hat (elsewhere it cancels out): keep a ring round the outline, in 6 bits, and drop the rest.
    grow = lambda x, k: np.asarray(Image.fromarray((x * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * k + 1))) > 0; bk = []
    ring = [grow(m > 0, max(m.shape) // 25) & grow(m < 250, max(m.shape) // 25) for m in mk]
    for i in range(nr):
        b = (np.asarray(Image.open(d + '/b%03d.png' % i).convert('RGB')).astype(int) + 2 >> 2).clip(0, 63).astype(np.uint8); keep = ring[i].copy()
        for k in (i - 1, i + 1):
            if 0 <= k < nr: keep |= np.asarray(Image.fromarray(ring[k]).resize(keep.shape[::-1], Image.NEAREST))
        b[~keep] = 0; bk.append(b)
    # While the inside shows: its own motion, and where each frame shows the outside instead (one more frame than there are gaps).
    gaps = [i for i, f in enumerate(fl) if len(f) > 2 and f[2] is not None]; i0, i1 = gaps[0], gaps[-1] + 1; assert gaps == list(range(i0, i1)) and i0 >= nr - 1; ins, is_ = q8(np.stack([fl[i][2] for i in gaps])); lay = [(motion.layers(fmt, us[i], mw, mh) * 255).round().astype(np.uint8) for i in range(i0, i1 + 1)]
    dl = lambda a, ax: np.diff(a.astype(np.int16), axis=ax, prepend=0).astype(np.uint8).tobytes(); z = zlib.compressobj(9, zlib.DEFLATED, -15); side = z.compress(dl(hat, 2) + dl(room, 2) + b''.join(dl(m, 1) for m in mk) + b''.join(dl(b, 1) for b in bk) + dl(ins, 2) + b''.join(dl(m, 1) for m in lay)) + z.flush()
    print('inside of the hat: frames %d to %d, %.0f kB' % (i0, i1, len(zlib.compress(dl(ins, 2) + b''.join(dl(m, 1) for m in lay), 9)) / 1e3)); return side, dict(gw=gw, gh=gh, rw=rw, rh=rh, mw=mw, mh=mh, fine=fine, scale=mk[0].shape[1] // mw, room=nr, side=len(side), fs=fs_, rs=rs, i0=i0, **{'is': is_}), (len(zlib.compress(dl(hat, 2), 9)) / 1e3, len(zlib.compress(b''.join(dl(b, 1) for b in bk), 9)) / 1e3)
def flows(d, us, ex):
    gw, gh = motion.GRID[fmt]; key = zlib.crc32(us.tobytes() + open('motion.py', 'rb').read() + open('choreo.py', 'rb').read()); cf = d + '/flow_%08x.npy' % key      # the slow part, so keep it
    if not os.path.exists(cf): np.save(cf, np.array(list(ex.map(one, [(fmt, us[i], us[i + 1]) for i in range(len(us) - 1)], chunksize=4)) + [(np.zeros((gh, gw, 2)), None, None)], dtype=object), allow_pickle=True)
    return np.load(cf, allow_pickle=True)
def edges(film, d):
    """Refresh the edge colours of an existing film without encoding it again."""
    r = open(film, 'rb').read(); n = int.from_bytes(r[4:8], 'little'); H = json.loads(r[8:8 + n]); H['e'] = sum((edge(d + '/%03d.png' % i) for i in range(len(H['u']))), []); j = json.dumps(H, separators=(',', ':')).encode(); open(film, 'wb').write(r[:4] + len(j).to_bytes(4, 'little') + j + r[8 + n:])
def refresh(film, d, out):
    """New motion for an existing film; the pictures stay byte for byte the same."""
    r = open(film, 'rb').read(); n = int.from_bytes(r[4:8], 'little'); H = json.loads(r[8:8 + n]); pics = r[8 + n + H['side']:]; us = np.load(d + '/us.npy'); assert len(us) == len(H['u']) and np.abs(us - H['u']).max() < 1e-6 and len(pics) == sum(H['s'])
    with ProcessPoolExecutor(5) as ex: fl = flows(d, us, ex)
    side, fields, kb = side_data(d, us, fl); H.update(fields); j = json.dumps(H, separators=(',', ':')).encode(); open(out, 'wb').write(b'WFLM' + len(j).to_bytes(4, 'little') + j + side + pics); print(fmt, 'refreshed', '%.2f MB' % (os.path.getsize(out) / 1e6))
if __name__ == '__main__' and len(sys.argv) > 5 and sys.argv[4] == 'refresh': refresh(sys.argv[5], sys.argv[2], sys.argv[3])
elif __name__ == '__main__':
    d, out = sys.argv[2:4]; crf = float(sys.argv[4]) if len(sys.argv) > 4 else 26.5; t = time.time(); us = np.load(d + '/us.npy'); n = len(us); fs = [d + '/%03d.png' % i for i in range(n)]
    size = Image.open(fs[0]).size; size = (size[0] // 2 * 2, size[1] // 2 * 2)
    with ProcessPoolExecutor(5) as ex:
        fl = flows(d, us, ex)
        e = sum(ex.map(edge, fs, chunksize=4), [])
        o, desc, codec = x264enc.encode(ex.map(yuv, [(f, size) for f in fs]), *size, crf, GOP, extra='zones=%d,%d,b=1.7:' % (np.searchsorted(us, .90), n - 1) + os.environ.get('X264', 'level=5.1:ref=4:chroma-qp-offset=-6:aq-mode=3:aq-strength=1.3:psy-rd=0.7,0:deblock=-1,-1:mbtree=0:ipratio=1.0'))
    side, fields, kb = side_data(d, us, fl)
    H = dict(w=size[0], h=size[1], codec=codec, desc=base64.b64encode(desc).decode(), gop=GOP, u=[round(float(x), 6) for x in us], s=[len(x[0]) for x in o], e=e, **fields)
    j = json.dumps(H, separators=(',', ':')).encode()
    with open(out, 'wb') as fo: fo.write(b'WFLM' + len(j).to_bytes(4, 'little') + j + side + b''.join(x[0] for x in o))
    print(fmt, n, 'frames', size, codec, 'crf', crf, '%.2f MB' % (os.path.getsize(out) / 1e6), 'side data %.0f kB (motion %.0f, background %.0f), first 8 frames %.0f kB' % (len(side) / 1e3, *kb, sum(len(x[0]) for x in o[:8]) / 1e3), '%.0fs' % (time.time() - t))
