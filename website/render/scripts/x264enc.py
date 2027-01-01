"""Minimal H.264 encoder: drives the libx264 bundled with libavcodec (OBS.app) through ctypes.
encode(frames, w, h, crf, gop) → [(bytes_avcc, is_key)], avcC description"""
import ctypes as C, numpy as np, glob, os
FW = '/Applications/OBS.app/Contents/Frameworks/'
class Rational(C.Structure): _fields_ = [('num', C.c_int), ('den', C.c_int)]
class Frame(C.Structure):      # libavutil 57 (FFmpeg 5): leading fields only
    _fields_ = [('data', C.c_void_p * 8), ('linesize', C.c_int * 8), ('extended_data', C.c_void_p), ('width', C.c_int), ('height', C.c_int), ('nb_samples', C.c_int), ('format', C.c_int), ('key_frame', C.c_int), ('pict_type', C.c_int), ('sar', Rational), ('pts', C.c_int64)]
class Packet(C.Structure): _fields_ = [('buf', C.c_void_p), ('pts', C.c_int64), ('dts', C.c_int64), ('data', C.POINTER(C.c_uint8)), ('size', C.c_int), ('stream_index', C.c_int), ('flags', C.c_int)]
def libs():
    u = C.CDLL(FW + 'libavutil.57.dylib', C.RTLD_GLOBAL); a = C.CDLL(FW + 'libavcodec.59.dylib', C.RTLD_GLOBAL)
    for f, r, p in ((a.avcodec_find_encoder_by_name, C.c_void_p, [C.c_char_p]), (a.avcodec_alloc_context3, C.c_void_p, [C.c_void_p]), (a.avcodec_open2, C.c_int, [C.c_void_p, C.c_void_p, C.c_void_p]), (a.avcodec_send_frame, C.c_int, [C.c_void_p, C.c_void_p]), (a.avcodec_receive_packet, C.c_int, [C.c_void_p, C.c_void_p]), (a.av_packet_alloc, C.c_void_p, []), (a.av_packet_unref, None, [C.c_void_p]),
                    (u.av_opt_set, C.c_int, [C.c_void_p, C.c_char_p, C.c_char_p, C.c_int]), (u.av_frame_alloc, C.c_void_p, []), (u.av_frame_get_buffer, C.c_int, [C.c_void_p, C.c_int]), (u.av_frame_make_writable, C.c_int, [C.c_void_p]), (u.av_strerror, C.c_int, [C.c_int, C.c_char_p, C.c_size_t])): f.restype = r; f.argtypes = p
    return u, a
M = np.array([[.2126, .7152, .0722], [-.1146, -.3854, .5], [.5, -.4542, -.0458]])
def to_yuv(rgb):
    """float sRGB HxWx3 in 0..1 → 8-bit BT.709 video-range 4:2:0 planes, dithered against banding."""
    H, W = rgb.shape[:2]; y = rgb @ M.T; rng = np.random.default_rng(1); q = lambda p, k, o: np.clip(p * k + o + rng.random(p.shape), 0, 255).astype(np.uint8)
    c = (y[0::2, 0::2, 1:] + y[1::2, 0::2, 1:] + y[0::2, 1::2, 1:] + y[1::2, 1::2, 1:]) / 4; k = lambda a: (np.roll(a, 1, 0) + 2 * a + np.roll(a, -1, 0)) / 4; m = lambda a: k(k(a).swapaxes(0, 1)).swapaxes(0, 1); e = c.copy(); c = m(m(c)); c[[0, 1, -2, -1]] = e[[0, 1, -2, -1]]; c[:, [0, 1, -2, -1]] = e[:, [0, 1, -2, -1]]      # colour noise only costs bits: the felt's texture is all in the brightness
    return q(y[..., 0], 219, 16), q(c[..., 0], 224, 128), q(c[..., 1], 224, 128)
def encode(frames, w, h, crf=22, gop=8, preset='veryslow', extra=''):
    u, a = libs(); c = a.avcodec_alloc_context3(a.avcodec_find_encoder_by_name(b'libx264')); assert c
    def o(k, v):
        r = u.av_opt_set(c, k.encode(), str(v).encode(), 1); assert r >= 0, (k, v, r)
    for k, v in (('video_size', '%dx%d' % (w, h)), ('pixel_format', 'yuv420p'), ('time_base', '1/30'), ('g', gop), ('bf', 0), ('threads', 6), ('preset', preset), ('crf', crf), ('profile', 'high')):
        try: o(k, v)
        except AssertionError:
            if k in ('video_size', 'pixel_format'):
                raise
            print('opt?', k)
    o('x264-params', 'scenecut=0:open-gop=0:keyint=%d:min-keyint=%d:fullrange=off:colormatrix=bt709:colorprim=bt709:transfer=iec61966-2-1:annexb=1:repeat-headers=1%s' % (gop, gop, (':' + extra) if extra else ''))
    r = a.avcodec_open2(c, a.avcodec_find_encoder_by_name(b'libx264'), None); assert r >= 0, r
    f = u.av_frame_alloc(); F = Frame.from_address(f); F.width, F.height, F.format = w, h, 0; assert u.av_frame_get_buffer(f, 0) >= 0
    pk = a.av_packet_alloc(); P = Packet.from_address(pk); out = []; sps = pps = None
    def drain():
        nonlocal sps, pps
        while a.avcodec_receive_packet(c, pk) >= 0:
            raw = C.string_at(P.data, P.size); a.av_packet_unref(pk); key = False; avcc = b''
            nal = []; i = raw.find(b'\0\0\1')
            while i >= 0:
                j = raw.find(b'\0\0\1', i + 3); e = raw[i + 3:j if j >= 0 else None]; nal.append(e.rstrip(b'\0') if j >= 0 else e); i = j
            for n in nal:
                t = n[0] & 31
                if t == 7: sps = n
                elif t == 8: pps = n
                elif t in (1, 5): key |= t == 5; avcc += len(n).to_bytes(4, 'big') + n
            out.append((avcc, key))
    n = 0
    for y, cb, cr in frames:
        u.av_frame_make_writable(f)
        for k, p in enumerate((y, cb, cr)):
            ls = F.linesize[k]; dst = np.ctypeslib.as_array(C.cast(F.data[k], C.POINTER(C.c_uint8)), (p.shape[0], ls)); dst[:, :p.shape[1]] = p
        F.pts = n; n += 1; r = a.avcodec_send_frame(c, f); assert r >= 0, r; drain()
    a.avcodec_send_frame(c, None); drain(); assert sps and pps
    desc = bytes([1, sps[1], sps[2], sps[3], 0xff, 0xe1]) + len(sps).to_bytes(2, 'big') + sps + b'\x01' + len(pps).to_bytes(2, 'big') + pps
    return out, desc, 'avc1.%02x%02x%02x' % (sps[1], sps[2], sps[3])
if __name__ == '__main__':
    import time; t = time.time(); fr = [to_yuv(np.clip(np.random.default_rng(0).random((640, 320, 3)) * .1 + .5 + i * .01, 0, 1)) for i in range(20)]
    o, d, cs = encode(fr, 320, 640, 24, 8); print(len(o), sum(len(x[0]) for x in o), [x[1] for x in o], cs, len(d), '%.1fs' % (time.time() - t))
