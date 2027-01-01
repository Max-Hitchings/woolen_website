import bpy, sys, time
sys.argv = ['x', '--', 'logo', '../work/b0.png', '500', '400', '16']
exec(open('test_macro.py').read().replace("bpy.ops.render.render(write_still=True)", "None"))
S.render.use_persistent_data = True
def run(tag, **k):
    for a_, v in k.items(): setattr(S.cycles, a_, v)
    t = time.time(); bpy.ops.render.render(); print('BENCH', tag, '%.1fs' % (time.time() - t), flush=True)
run('warm'); run('base'); run('bounce2', max_bounces=3, diffuse_bounces=2, transmission_bounces=2)
run('adaptive', use_adaptive_sampling=True, adaptive_threshold=.05); S.cycles.use_adaptive_sampling = False
pr.metalrt = 'ON'; run('metalrt'); run('metalrt2')
