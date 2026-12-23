"""Pack graded frames into the .film the hero plays.
DYLD_LIBRARY_PATH=/Applications/OBS.app/Contents/Frameworks python3 pack.py <m|d> <frames dir> <out.film> [crf] [scale]
Frames dir holds NNN.png plus us.npy (shot time of each frame)."""
import sys, os, json, base64, numpy as np, time
from PIL import Image
import motion, x264enc
from concurrent.futures import ProcessPoolExecutor
GOP = 8
def one(a): fmt, u0, u1 = a; return motion.flow(fmt, u0, u1)[0]
def edge(f):
    """mean colour where a phone crops the top and bottom of the picture (rows 11% and 97%)."""
    a = np.asarray(Image.open(f).convert('RGB').resize((32, 200), Image.BOX), 'f4'); return ((a[21:24].mean((0, 1)) + a[193:196].mean((0, 1))) / 2).round().astype(int).tolist()
def yuv(a):
    f, size = a; im = Image.open(f).convert('RGB'); 
    if size and im.size != size: im = im.resize(size, Image.LANCZOS)
    return x264enc.to_yuv(np.asarray(im, 'f4') / 255)
if __name__ == '__main__':
    fmt, d, out = sys.argv[1:4]; crf = float(sys.argv[4]) if len(sys.argv) > 4 else 22; t = time.time(); us = np.load(d + '/us.npy'); n = len(us); fs = [d + '/%03d.png' % i for i in range(n)]
    size = Image.open(fs[0]).size; size = (size[0] // 2 * 2, size[1] // 2 * 2); gw, gh = motion.GRID[fmt]
    with ProcessPoolExecutor(5) as ex:
        fl = list(ex.map(one, [(fmt, us[i], us[i + 1]) for i in range(n - 1)], chunksize=4)) + [np.zeros((gh, gw, 2))]
        e = sum(ex.map(edge, fs, chunksize=4), [])
        o, desc, codec = x264enc.encode(ex.map(yuv, [(f, size) for f in fs]), *size, crf, GOP, extra='aq-mode=3:aq-strength=0.8:psy-rd=1.0,0.15:deblock=-1,-1')
    sc = [max(float(np.abs(f).max()), 1e-6) for f in fl]; H = dict(w=size[0], h=size[1], codec=codec, desc=base64.b64encode(desc).decode(), gop=GOP, gw=gw, gh=gh, u=[round(float(x), 6) for x in us], s=[len(x[0]) for x in o], fs=[round(s, 7) for s in sc], e=e)
    j = json.dumps(H, separators=(',', ':')).encode()
    with open(out, 'wb') as fo:
        fo.write(b'WFLM' + len(j).to_bytes(4, 'little') + j)
        for f, s, x in zip(fl, sc, o): fo.write(np.round(f / s * 127).astype(np.int8).tobytes()); fo.write(x[0])
    print(fmt, n, 'frames', size, codec, 'crf', crf, '%.2f MB' % (os.path.getsize(out) / 1e6), '%.0fs' % (time.time() - t))
