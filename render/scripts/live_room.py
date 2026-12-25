"""The hat for the phone's camera, at its real size: public/hat/woolen-sauna-hat.usdz (Apple) and .glb (Android).
python live_room.py   (after live_hat.py; needs `pip install usd-core numpy scipy pillow`)"""
import io, json, os, sys, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); WORK, PUB = os.path.join(HERE, '../work/live'), os.path.join(HERE, '../../public/hat')
d = np.load(os.path.join(WORK, 'hat.npz')); W, N, TH, M = d['W'][:, ::2], d['N'][:, ::2], d['TH'], int(d['M']); R, C = W.shape[:2]
floor = W[..., 1].min(); put = lambda P: ((P - [0, floor, 0]) / 1000).astype('f4')           # metres, standing on the floor
WOOL = np.array([.545, .478, .414])

# ---------------------------------------------------------------- shape: outside and inside apart, so the inside can be darker
W2, N2 = np.concatenate([W, W[:, :1]], 1), np.concatenate([N, N[:, :1]], 1)
down = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(W[:, 0], axis=0), axis=1))]); rep = round(float(d['girth']) / 40)
side = np.stack(np.broadcast_arrays(np.arange(C + 1)[None] / C * rep, down[:, None] / 40), -1); cap = W2[..., [0, 2]] / 40
st1 = np.stack(np.broadcast_arrays(np.arange(C + 1)[None] / C, (np.arange(R) + .5)[:, None] / R), -1)
flat = (W2[:, 0, 1] > 18) & (abs(N2[:, 0, 1]) > .74); inside = np.arange(R) > np.where(d['part'] <= 3)[0].max()
def sheet(r0, r1, uv, name, inner):
    P, n, u, o = [F[r0:r1 + 1].reshape(-1, F.shape[-1]) for F in (W2, N2, uv, st1)]; k = C + 1; i, j = np.meshgrid(np.arange(r1 - r0), np.arange(C), indexing='ij'); a = (i * k + j).ravel()
    F = np.stack([a, a + k, a + 1, a + 1, a + k, a + k + 1], -1).reshape(-1, 3); return dict(name=name, P=put(P), N=n.astype('f4'), uv=u.astype('f4'), st1=o.astype('f4'), F=F.astype('u4'), mat='inside' if inner else 'wool')
parts = []; cut = [0] + [r for r in range(1, R) if flat[r] != flat[r - 1] or inside[r] != inside[r - 1]] + [R - 1]
for n, (a, b) in enumerate(zip(cut[:-1], cut[1:])): m = (a + b) // 2; parts.append(sheet(a, b, cap if flat[m] else side, f'wool_{n}', bool(inside[m])))
def tubes(T, r, rise, L, A, name):
    s, e, u = T[:, None, :3], T[:, None, 3:6], T[:, None, 6:9]; t = (.5 - .5 * np.cos(np.pi * np.arange(L + 1) / L))[None, :, None]; ar = np.clip(np.sin(np.pi * t), 0, 1) ** .42
    al = (e - s) / np.linalg.norm(e - s, axis=-1, keepdims=True); sd = np.cross(al, u); sd /= np.linalg.norm(sd, axis=-1, keepdims=True); up = np.cross(sd, al); g = np.arange(A) / A * 2 * np.pi
    c = s + (e - s) * t + up * (rise * ar - .25 * (1 - ar)); nn = sd[:, :, None] * np.cos(g)[:, None] + up[:, :, None] * np.sin(g)[:, None]; nn = np.broadcast_to(nn, c.shape[:2] + (A, 3)); P = c[:, :, None] + nn * r
    q = len(T); k = (L + 1) * A; x, i, j = np.meshgrid(np.arange(q), np.arange(L), np.arange(A), indexing='ij'); a = (x * k + i * A + j).ravel(); b = (x * k + i * A + (j + 1) % A).ravel()
    F = np.stack([a, b, a + A, b, b + A, a + A], -1).reshape(-1, 3); v = P.reshape(-1, 3); return dict(name=name, P=put(v), N=nn.reshape(-1, 3).astype('f4'), uv=np.zeros((len(v), 2), 'f4'), st1=np.zeros((len(v), 2), 'f4'), F=F.astype('u4'), mat='thread')
parts += [tubes(TH[:M], .108, .2, 5, 4, 'wordmark'), tubes(TH[M:], .22, .14, 4, 4, 'stitches')]
for p in parts:                                                                              # every face must look outwards
    a, b, c = (p['P'][p['F'][:, k]] for k in range(3)); s = (np.cross(b - a, c - a) * p['N'][p['F'][:, 0]]).sum(-1)
    if s.sum() < 0: p['F'] = p['F'][:, ::-1].copy()
print({p['name']: len(p['F']) for p in parts}, 'mm', np.ptp(np.concatenate([p['P'] for p in parts]), axis=0) * 1000)

# ---------------------------------------------------------------- pictures
shade, high = np.load(os.path.join(WORK, 'tile_shade.npy')), np.load(os.path.join(WORK, 'tile_height.npy'))
from scipy.ndimage import gaussian_filter, zoom
half = lambda F: F.reshape(F.shape[0] // 2, 2, F.shape[1] // 2, 2).mean((1, 3)); shade = shade / (.45 + .55 * gaussian_filter(shade, 60, mode='wrap') / shade.mean()); shade = shade / shade.mean(); shade = np.clip(1 + (shade - 1) * .75, .2, 1.8)
srgb = lambda v: np.where(v < .0031308, v * 12.92, 1.055 * np.clip(v, 1e-9, 1) ** (1 / 2.4) - .055); u8 = lambda v: (np.clip(v, 0, 1) * 255).round().astype('u1')
base = u8(srgb(WOOL * 1.12 * shade[..., None])); h = gaussian_filter(np.clip(high * 1.45, 0, 1) ** .5, .8, mode='wrap')
gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2; n = np.stack([-gx * .9, -gy * .9, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
sky = d['L'][:, ::2, 0] / .2821; ao = np.clip(sky, .12, 1) ** .8; ao = np.concatenate([ao, ao[:, :1]], 1); ao = np.stack([[np.interp(x, np.arange(R) + .5, ao[:, c]) for x in (np.arange(256) + .5) / 256 * R] for c in range(0, C + 1, 2)], 1)
def file(a, **k): f = io.BytesIO(); Image.fromarray(a).save(f, 'JPEG', **k); return f.getvalue()
# Rows run downwards in glTF pictures and upwards in USD ones; the wool looks the same either way, the light does not.
pics = dict(wool=file(base, quality=80), grain=file(u8(n * .5 + .5), quality=84, subsampling=0), light=file(np.repeat(u8(ao)[..., None], 3, -1), quality=92)); print({k: len(v) for k, v in pics.items()})
pics_up = {**pics, 'light': file(np.repeat(u8(ao[::-1])[..., None], 3, -1), quality=92)}
TINT = dict(wool=1., inside=.86, thread=1.)

# ---------------------------------------------------------------- .glb
buf = b''; views, acc, meshes = [], [], []
def add(b, target=None):
    global buf
    views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(b), **({'target': target} if target else {})}); buf += b + b'\0' * (-len(b) % 4); return len(views) - 1
def array(a, kind, comp, target, lim=False): acc.append({'bufferView': add(a.tobytes(), target), 'componentType': comp, 'count': len(a), 'type': kind, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if lim else {})}); return len(acc) - 1
img = {k: {'bufferView': add(v), 'mimeType': 'image/jpeg'} for k, v in pics.items()}; mats = ['wool', 'inside', 'thread']
prims = [{'attributes': {'POSITION': array(p['P'], 'VEC3', 5126, 34962, True), 'NORMAL': array(p['N'], 'VEC3', 5126, 34962), **({} if p['mat'] == 'thread' else {'TEXCOORD_0': array(p['uv'], 'VEC2', 5126, 34962), 'TEXCOORD_1': array(p['st1'], 'VEC2', 5126, 34962)})},
          'indices': array(p['F'].ravel().astype('u2'), 'SCALAR', 5123, 34963), 'material': mats.index(p['mat'])} for p in parts]
rough = {'metallicFactor': 0, 'roughnessFactor': 1}; cloth = lambda k: {'name': k, 'pbrMetallicRoughness': {**rough, 'baseColorTexture': {'index': 0}, 'baseColorFactor': [TINT[k]] * 3 + [1]}, 'normalTexture': {'index': 1}, 'occlusionTexture': {'index': 2, 'texCoord': 1}}
doc = {'asset': {'version': '2.0', 'generator': 'live_room.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'The Sauna Hat'}], 'meshes': [{'primitives': prims}],
       'materials': [cloth('wool'), cloth('inside'), {'name': 'thread', 'pbrMetallicRoughness': {**rough, 'roughnessFactor': .8, 'baseColorFactor': (WOOL * 1.12).round(4).tolist() + [1]}}],
       'textures': [{'source': k, 'sampler': 0} for k in range(3)], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'images': list(img.values()), 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); u4 = lambda *v: np.array(v, '<u4').tobytes()
open(os.path.join(PUB, 'woolen-sauna-hat.glb'), 'wb').write(b'glTF' + u4(2, 28 + len(j) + len(buf), len(j)) + b'JSON' + j + u4(len(buf)) + b'BIN\0' + buf)

# ---------------------------------------------------------------- .usdz
from pxr import Gf, Kind, Sdf, Usd, UsdGeom, UsdShade, UsdUtils, Vt
tmp = os.path.join(WORK, 'usd'); os.makedirs(tmp, exist_ok=True)
for k, v in pics_up.items(): open(os.path.join(tmp, k + '.jpg'), 'wb').write(v)
f = os.path.join(tmp, 'hat.usdc'); 
if os.path.exists(f): os.remove(f)
st = Usd.Stage.CreateNew(f); UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y); UsdGeom.SetStageMetersPerUnit(st, 1.); root = UsdGeom.Xform.Define(st, '/Hat'); st.SetDefaultPrim(root.GetPrim()); Usd.ModelAPI(root.GetPrim()).SetKind(Kind.Tokens.component)
T = Sdf.ValueTypeNames
def shader(path, kind, **inp):
    s = UsdShade.Shader.Define(st, path); s.CreateIdAttr(kind)
    for k, (t, v) in inp.items():
        i = s.CreateInput(k, t)
        if isinstance(v, UsdShade.Output): i.ConnectToSource(v)
        else: i.Set(v)
    return s
for k in mats:
    m = UsdShade.Material.Define(st, f'/Hat/Materials/{k}'); b = f'/Hat/Materials/{k}/'; s = shader(b + 'surface', 'UsdPreviewSurface', roughness=(T.Float, 1. if k != 'thread' else .8), metallic=(T.Float, 0.))
    if k == 'thread': s.CreateInput('diffuseColor', T.Color3f).Set(Gf.Vec3f(*(WOOL * 1.12).tolist()))
    else:
        st0, st1_ = (shader(b + n, 'UsdPrimvarReader_float2', varname=(T.String, n)).CreateOutput('result', T.Float2) for n in ('st', 'st1'))
        tex = lambda n, uv, wrap, space, **o: shader(b + n, 'UsdUVTexture', file=(T.Asset, f'{n}.jpg'), st=(T.Float2, uv), wrapS=(T.Token, wrap), wrapT=(T.Token, wrap), sourceColorSpace=(T.Token, space), **o)
        g = TINT[k]; s.CreateInput('diffuseColor', T.Color3f).ConnectToSource(tex('wool', st0, 'repeat', 'sRGB', scale=(T.Float4, Gf.Vec4f(g, g, g, 1))).CreateOutput('rgb', T.Float3))
        s.CreateInput('normal', T.Normal3f).ConnectToSource(tex('grain', st0, 'repeat', 'raw', scale=(T.Float4, Gf.Vec4f(2, 2, 2, 1)), bias=(T.Float4, Gf.Vec4f(-1, -1, -1, 0))).CreateOutput('rgb', T.Float3))
        s.CreateInput('occlusion', T.Float).ConnectToSource(tex('light', st1_, 'clamp', 'raw').CreateOutput('r', T.Float))
    m.CreateSurfaceOutput().ConnectToSource(s.CreateOutput('surface', T.Token))
for p in parts:
    g = UsdGeom.Mesh.Define(st, '/Hat/' + p['name']); g.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(p['P'])); g.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(p['N'])); g.SetNormalsInterpolation('vertex'); g.CreateSubdivisionSchemeAttr('none')
    g.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(p['F']), 3, 'i4'))); g.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(p['F'].ravel().astype('i4'))); g.CreateExtentAttr([Gf.Vec3f(*p['P'].min(0).tolist()), Gf.Vec3f(*p['P'].max(0).tolist())])
    if p['mat'] != 'thread':
        for n, u in (('st', p['uv'] * [1, 1]), ('st1', p['st1'] )): UsdGeom.PrimvarsAPI(g).CreatePrimvar(n, T.TexCoord2fArray, 'vertex').Set(Vt.Vec2fArray.FromNumpy(u.astype('f4')))
    UsdShade.MaterialBindingAPI.Apply(g.GetPrim()).Bind(UsdShade.Material.Get(st, '/Hat/Materials/' + p['mat']))
st.Save(); out = os.path.join(PUB, 'woolen-sauna-hat.usdz'); os.chdir(tmp); assert max(len(p['P']) for p in parts) < 65536; assert UsdUtils.CreateNewARKitUsdzPackage('hat.usdc', os.path.abspath(out) if os.path.isabs(out) else out)
for f in ('glb', 'usdz'): print(f, os.path.getsize(os.path.join(PUB, 'woolen-sauna-hat.' + f)))
