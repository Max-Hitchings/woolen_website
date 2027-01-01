"""blender -b work/hat.blend -P batch.py -- <m|d> <us.npy or comma list> <out dir> <spp> <percent> <set spp>   (resumable)"""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); os.chdir(sys.path[0]); import frame
a = sys.argv[sys.argv.index('--') + 1:]
for k in range(0, len(a), 6):
    f, u, o, s, p, b = a[k:k + 6]; us = np.load(u) if u.endswith('.npy') else np.array([float(x) for x in u.split(',')]); print('BATCH', f, len(us), 'frames', flush=True)
    frame.batch(f, us, os.path.abspath(o), int(s), int(p), int(b), log=lambda *x: print('DONE', *x, flush=True))
print('BATCH complete', flush=True)
