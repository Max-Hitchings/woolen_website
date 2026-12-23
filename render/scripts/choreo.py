"""One continuous move. state(fmt, u) for u in 0..1 → every animated value. numpy only."""
import numpy as np
RAD = np.pi / 180
def ss(u, a, b):
    x = np.clip((u - a) / (b - a), 0, 1); return x * x * x * (x * (6 * x - 15) + 10)
def glide(u, a, b, r=.32):
    """Ease in, travel at constant speed, ease out: C2, r = share of the time spent in each ramp."""
    x = np.clip((u - a) / (b - a), 0, 1); v = 1 / (1 - r)
    I = lambda t: t ** 4 * (2.5 - 3 * t + t * t)         # integral of smootherstep
    lo = r * I(np.clip(x / r, 0, 1)); hi = r * I(np.clip((1 - x) / r, 0, 1))
    mid = np.clip(x - r, 0, 1 - 2 * r)
    return v * (np.where(x < r, lo, r / 2) + np.where(x < 1 - r, np.where(x > r, x - r, 0), (1 - 2 * r) + r / 2 - hi))
def lerp(a, b, t): return a + (b - a) * t
def mlog(a, b, t): return np.exp(lerp(np.log(a), np.log(b), t))

def rot(axis, a):
    c, s = np.cos(a), np.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])

RIM = np.array([[np.cos(t) * 1.075, np.sin(t) * 1.215, -.5] for t in np.linspace(0, 2 * np.pi, 361)])   # line the resting edge touches
LOGO = np.array([0, 1.187, -.293])     # wordmark centre in the hat's own frame (refined from hat_meta)
LOGO_N = np.array([0, .815, .579])

F = dict(
    m=dict(yaw0=-24, w0=2.92, wt=3.02, w1=.485, d0=9.2, dt=10.5, d1=3.3, lift=3.1, lag=.040, tip=52, h0=2.18, sh0=(0, -.13), sht=(0, .06), sh1=(0, -.03), near=.11, pan=(.665, .80), ap0=.26, apt=.13, ap1=.085),
    d=dict(yaw0=-30, w0=5.75, wt=4.75, w1=1.12, d0=9.7, dt=10.5, d1=3.9, lift=2.1, lag=.012, tip=47, h0=1.45, sh0=(-.15, .035), sht=(-.115, .0), sh1=(-.135, .01), near=.04, pan=None, ap0=.26, apt=.13, ap1=.10),
)

def state(fmt, u):
    f = F[fmt]; u = float(u)
    turn = glide(u, .015, .93, .34)
    yaw = lerp(f['yaw0'], 360, turn)
    tip = ss(u, .27, .50) - ss(u, .53, .80)
    face = ss(u, .60, .93)
    tilt = -f['tip'] * tip + 30 * face
    pick = ss(u, .0, .10) - ss(u, .10, .34)                # one side leaves the bench first
    roll = 5.2 * pick + 2.6 * np.sin(np.pi * ss(u, .2, .9)) * (1 - face)
    lean = 3.0 * pick
    R = rot('y', roll * RAD) @ rot('x', (tilt - lean) * RAD) @ rot('z', np.pi + yaw * RAD)
    lift = f['lift'] * ss(u, .035, .36)
    low = -(RIM @ R.T)[:, 2].min()                         # rests on whichever edge is lowest until it leaves
    z = lerp(low, .5, ss(u, .10, .34)) + lift
    pos = np.array([0, 0, z])
    # camera follows a beat late, so the hat visibly rises before the frame catches up
    follow = f['lift'] * ss(u, .035 + f['lag'], .36 + f['lag'] * 1.5)
    zoom = ss(u, .59, .985)
    base = lerp(.42, .5, ss(u, .05, .40)) + follow
    w = mlog(lerp(f['w0'], f['wt'], ss(u, .04, .36)), f['w1'], zoom) * (1 - f['near'] * (ss(u, .32, .52) - ss(u, .53, .70)))      # lean in while the inside is on show
    d = mlog(lerp(f['d0'], f['dt'], ss(u, .04, .36)), f['d1'], zoom)
    h = lerp(lerp(f['h0'], .75, ss(u, .05, .42)), .42, zoom)
    logo = pos + R @ LOGO
    pan = ss(u, .62, .93) * (ss(u, *f['pan']) if f['pan'] else 1)      # late on a phone, so the brim leaves both sides of the picture together
    side = np.array([1, 0, 0]); at = lerp(np.array([0, 0, base]), logo, ss(u, .62, .93)); at = at + side * (logo[0] * (pan - ss(u, .62, .93)))
    loc = at + np.array([0, -d, h]) / np.hypot(d, h) * d
    sh = np.array(f['sh0']) + (np.array(f['sht']) - f['sh0']) * ss(u, .03, .40) + (np.array(f['sh1']) - f['sht']) * ss(u, .60, .95)
    ap = mlog(lerp(f['ap0'], f['apt'], ss(u, .16, .40)), f['ap1'], zoom) * (1 - .82 * (ss(u, .34, .42) - ss(u, .66, .80)))      # stop down while the inside is on show: every fibre and stitch in focus
    fwd = (at - loc) / np.linalg.norm(at - loc); near = (logo - loc) @ fwd; focus = lerp(near, np.linalg.norm(at - loc) - .55, ss(u, .10, .34) - ss(u, .60, .88))
    return dict(u=u, yaw=yaw, R=R, pos=pos, loc=loc, at=at, w=w, d=d, shift=sh, ap=ap, focus=focus,
                studio=ss(u, .10, .335), room=1 - np.clip((u - .09) / (.335 - .09), 0, 1), blur=ss(u, .05, .30), lift=lift)
U_ROOM = .335      # after this the set is gone

def camera_matrix(s, W, H):
    """3x4 projection to pixels (origin top-left), matching Blender's shifted camera."""
    f_ = s['at'] - s['loc']; D = np.linalg.norm(f_); f_ = f_ / D; r = np.cross(f_, [0, 0, 1]); r /= np.linalg.norm(r); up = np.cross(r, f_)
    k = D / s['w'] * W; cx = W / 2 - s['shift'][0] * W; cy = H / 2 + s['shift'][1] * W
    V = np.stack([r, -up, f_]); K = np.array([[k, 0, cx], [0, k, cy], [0, 0, 1]]); return K @ np.concatenate([V, (-V @ s['loc'])[:, None]], 1)
