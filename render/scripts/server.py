"""Keep one Blender open with a scene loaded; run each job dropped in work/jobs/*.py.
blender -b scene.blend -P server.py"""
import bpy, os, time, glob, traceback, sys
HERE = os.path.dirname(os.path.abspath(__file__)); J = os.path.join(HERE, '../work/jobs'); os.makedirs(J, exist_ok=True)
os.chdir(HERE); sys.path.insert(0, HERE); ENV = {'HERE': HERE}
print('SERVER ready', flush=True); idle = time.time()
while time.time() - idle < 5400:
    js = sorted(glob.glob(J + '/*.py'))
    if not js: time.sleep(.2); continue
    f = js[0]; src = open(f).read(); os.remove(f); log = open(f[:-3] + '.log', 'w')
    try:
        ENV['say'] = lambda *a: (print(*a, file=log, flush=True), print(*a, flush=True)); exec(compile(src, f, 'exec'), ENV)
    except SystemExit: log.close(); os.rename(f[:-3] + '.log', f[:-3] + '.done'); break
    except Exception: print(traceback.format_exc(), file=log)
    log.close(); os.rename(f[:-3] + '.log', f[:-3] + '.done'); idle = time.time()
