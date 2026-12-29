/**
 * Draws the opening at any moment of the shot.
 *
 * Positions are frame numbers of the full-size films, one after the other. All
 * quick frames are decoded once and stay on the graphics chip, so every position
 * can be drawn at once; where the sharp frames are ready they fade in on top.
 * The player never waits for a picture and never jumps: it travels to where the
 * scroll is, however far that is.
 *
 * The shader slides neighbouring frames along their motion, so moments between
 * two rendered frames are drawn rather than skipped. While the room is in shot,
 * hat and room move separately, told apart by a small outline of the hat. What
 * the hat uncovers exists in one of the two frames only; a tiny picture of the
 * room without the hat brings it to the light and steam of the moment shown.
 * Later the hat tips and its inside turns against its outside, so those two move
 * separately in the same way.
 */
import { decoder, Feed, type Picture } from "./film-decoder";
import { cell, Reel } from "./film-reel";
import type { Format } from "./films";
import { isAndroid } from "./scroll";

const BEHIND = 5;
const AHEAD = 8;
/** Going back, how many frames early the group before is asked for. */
const LEAD = 5;
/** Finished pictures take almost three times the memory, so fewer are kept. */
const BEHIND_BMP = 2;
const AHEAD_BMP = 5;
const LEAD_BMP = 3;
/** Seconds the picture trails the scroll, and seconds it takes to get up to speed: enough to round off a wheel's clicks. */
const LAG = 0.14;
const RISE = 0.035;
/** Seconds the sharp picture takes to fade in. */
const FADE = 0.15;
/** Quick frames put on the graphics chip per screen refresh. */
const UPLOADS = 4;
/** Milliseconds the page asks whether the shader is built before it waits for the answer. */
const PATIENCE = 2000;

const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D aY, aC, aV, bY, bC, bV, flow, flowR, maskA, maskB, backA, backB;
uniform vec2 size, grid, gridR; uniform float t, scale, scaleR, seed, gain, alpha; uniform bool nv12, full, room, inner, packed;
in vec2 uv; out vec4 o;
// Catmull-Rom in five taps: sliding a frame by part of a pixel with plain filtering blurs the wool.
vec3 crisp(sampler2D Y, vec2 p){
  vec2 q = p * size, c = floor(q - .5) + .5, f = q - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w = w1 + w2, m = (c + w2 / w) / size, l = (c - 1.) / size, h = (c + 2.) / size;
  vec4 k = vec4(w.x * w0.y, w0.x * w.y, w3.x * w.y, w.x * w3.y); float z = w.x * w.y;
  return (texture(Y, m).rgb * z + texture(Y, vec2(m.x, l.y)).rgb * k.x + texture(Y, vec2(l.x, m.y)).rgb * k.y + texture(Y, vec2(h.x, m.y)).rgb * k.z + texture(Y, vec2(m.x, h.y)).rgb * k.w) / (z + k.x + k.y + k.z + k.w);
}
vec3 rgb(sampler2D Y, sampler2D C, sampler2D V, vec2 p, bool sharp){
  vec3 s = sharp ? crisp(Y, p) : texture(Y, p).rgb;
  if (packed) return s;
  float y = s.r;
  vec2 c = nv12 ? texture(C, p).rg : vec2(texture(C, p).r, texture(V, p).r);
  if (!full) { y = (y - .0627451) * 1.1643836; c = (c - .5019608) * 1.1383929; } else c -= .5019608;
  return vec3(y + 1.5748 * c.y, y - .1873 * c.x - .4681 * c.y, y + 1.8556 * c.x);
}
vec2 motion(sampler2D f_, vec2 grid, vec2 p){
  vec2 q = p * grid - .5, f = fract(q), i = floor(q);
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6.;
  vec2 w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3;
  vec2 h0 = (i - .5 + w1 / g0) / grid, h1 = (i + 1.5 + w3 / g1) / grid;
  return g0.y * (g0.x * texture(f_, h0).rg + g1.x * texture(f_, vec2(h1.x, h0.y)).rg)
       + g1.y * (g0.x * texture(f_, vec2(h0.x, h1.y)).rg + g1.x * texture(f_, h1).rg);
}
// Near 0 once a sample leaves the picture, so what slides in from an edge comes from the frame that has it.
float within(vec2 p){ vec2 e = smoothstep(0., .015, p) * smoothstep(0., .015, 1. - p); return e.x * e.y + 1e-3; }
// 1 where a frame shows the room with no trace of the hat's soft edge.
float clear(sampler2D m, vec2 p){
  vec2 e = 1. / vec2(textureSize(m, 0));
  float a = max(texture(m, p).r, max(max(texture(m, p + e).r, texture(m, p - e).r), max(texture(m, p + vec2(e.x, -e.y)).r, texture(m, p + vec2(-e.x, e.y)).r)));
  return 1. - smoothstep(0., .05, a);
}
vec3 hatAt(vec2 pa, vec2 pb){
  float ia = (1. - t) * within(pa), ib = t * within(pb);
  return (rgb(aY, aC, aV, pa, true) * ia + rgb(bY, bC, bV, pb, true) * ib) / (ia + ib);
}
float hash(uvec2 v){ v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; return float((v.x ^ (v.x >> 16u)) & 65535u) / 65535.; }
void main(){
  vec3 c = vec3(0.);
  if (t == 0.) c = rgb(aY, aC, aV, uv, true);
  else {
    vec2 k = vec2(1., size.x / size.y), d = motion(flow, grid, uv) * scale * k, pa = uv - d * t, pb = uv + d * (1. - t);
    if (inner) {
      // The outside always hides the inside, so where it lies decides; what it uncovers comes from the frame that shows it.
      float lip = smoothstep(.35, .65, mix(texture(maskA, pa).r, texture(maskB, pb).r, t));
      if (lip > 0.) c = hatAt(pa, pb);
      if (lip < 1.) {
        vec2 r = motion(flowR, grid, uv) * scaleR * k, qa = uv - r * t, qb = uv + r * (1. - t);
        float wa = (1. - t) * within(qa) * (1.002 - smoothstep(.1, .4, texture(maskA, qa).r));
        float wb = t * within(qb) * (1.002 - smoothstep(.1, .4, texture(maskB, qb).r));
        c = mix((rgb(aY, aC, aV, qa, true) * wa + rgb(bY, bC, bV, qb, true) * wb) / (wa + wb), c, lip);
      }
    } else c = hatAt(pa, pb);
    if (room) {
      vec2 r = motion(flowR, gridR, uv) * scaleR * k, qa = uv - r * t, qb = uv + r * (1. - t);
      float hat = smoothstep(.02, .35, mix(texture(maskA, pa).r, texture(maskB, pb).r, t));
      float wa = (1. - t) * clear(maskA, qa), wb = t * clear(maskB, qb);
      vec3 la = texture(backA, qa).rgb * 4., lb = texture(backB, qb).rgb * 4.;
      vec3 bg = ((rgb(aY, aC, aV, qa, false) - la) * wa + (rgb(bY, bC, bV, qb, false) - lb) * wb) / (wa + wb + 1e-4) + mix(la, lb, t);
      c = mix(bg, c, hat);
    }
  }
  uvec2 g = uvec2(gl_FragCoord.xy) + uvec2(uint(seed) * 97u, uint(seed) * 57u);
  float n = hash(g) + hash(g + 4001u) - 1.;
  c *= gain;
  float l = dot(c, vec3(.2126, .7152, .0722));
  o = vec4(c + n * mix(.030, .012, smoothstep(.15, .9, l)), alpha);
}`;

/** Red of the page's cream, which the film's own cream is brought up to. */
const CREAM = 245;

/** The small films of the whole shot, one after the other. */
function quickReels({ quick: [first, second] }: Format) {
  const hero = Reel.of(first);
  return [hero, Reel.of(second, hero)];
}

/** Starts reading and unpacking the quick films, before there is anywhere to draw them. */
export function readAhead(format: Format) {
  quickReels(format).forEach((reel) => void reel.done.catch(() => {}));
}

type Frame = { tex: WebGLTexture[]; nv12: boolean; full: boolean; packed: boolean };
/** The motion textures of the gap last drawn, one set for each tier so a fade does not swap them back and forth. */
type Gap = { tex: WebGLTexture[]; reel?: Reel; i: number };

export class FilmPlayer {
  /** Position on screen, in full-size frames across both films; -1 before the first picture. */
  x = -1;
  /** True once the canvas holds a picture. */
  live = false;
  /** Called when there is something to draw again although nothing has moved. */
  onWake?: () => void;

  /** How many of the two films are used. */
  private parts: number;
  private speed = 0;
  private quick: Reel[];
  private sharp: Reel[] = [];
  private gl?: WebGL2RenderingContext;
  /** The shader while the browser builds it, what tells us it is built, and until when we ask. */
  private linking?: { prog: WebGLProgram; ext: KHR_parallel_shader_compile | null; until: number };
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private frames: (Frame | undefined)[][] = [[], []];
  private feeds: (Feed | undefined)[] = [];
  private fed = [0, 0];
  private uploads: { part: number; i: number; pic: Picture }[] = [];
  private gaps: Gap[] = [];
  /** The two sharp frames last drawn. */
  private pair: { reel?: Reel; i: number; frame?: Frame }[] = [{ i: -1 }, { i: -1 }];
  private near = new Map<number, Picture>();
  private nearReel?: Reel;
  private nearFeed?: Feed;
  private way = 1;
  private asPictures = false;
  private android = isAndroid();
  private missed = false;
  private fade = 0;
  /** Parts whose sharp film will never come. */
  private dull = [false, false];
  private drawn = "";
  private across: number;
  private slow = 0;
  private lost = 0;
  private gone = false;

  private canvas = document.createElement("canvas");

  constructor(
    host: HTMLElement,
    private format: Format,
    /** The last full-size frame this player will show. */
    private until: number,
    private onFail: () => void,
  ) {
    const canvas = this.canvas;
    canvas.ariaHidden = "true";
    host.append(canvas);
    this.parts = until > format.last[0] ? 2 : 1;
    this.across = format.across;
    this.quick = quickReels(format).slice(0, this.parts);
    for (const reel of this.quick) reel.done.catch((e) => this.fail((e as Error).message));
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
  }

  /** Start on the sharp film of one part. */
  sharpen(part: number) {
    const reel = (this.sharp[part] ??= Reel.of(this.format.sharp[part]));
    if (!this.gone) {
      reel.heard.add(this.look);
      // Another canvas may have loaded it already, and then there is no more to hear.
      this.look();
    }
    return reel.done.catch((e) => {
      this.dull[part] = true;
      throw e;
    });
  }

  /** Whether the picture can get sharper from here: all that the playhead needs has arrived, in the order it is sent. */
  private get due() {
    const spot = this.find(this.x);
    const reel = this.sharp[spot.part];
    if (this.fade === 1 || this.dull[spot.part] || !reel?.head || !reel.motion) return false;
    const { i, t } = reel.at(spot.x);
    return !!reel.samples[t ? i + 1 : i];
  }

  /** At rest the player sleeps until the sharp film has got as far as the playhead. */
  private look = () => {
    if (this.due) this.onWake?.();
  };

  get ready() {
    return Promise.all(this.quick.map((r) => r.done));
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.gl = undefined;
    this.live = false;
    // Blank until it is drawn again, so the page may show what is behind it.
    this.canvas.dataset.lost = "";
    this.lost = window.setTimeout(() => this.fail("graphics context lost"), 2000);
  };

  private onRestored = () => {
    clearTimeout(this.lost);
    this.forget();
    this.onWake?.();
  };

  /** Nothing is on the graphics chip any more: decode and upload the quick frames again. */
  private forget() {
    this.frames = [[], []];
    this.gaps = [];
    this.pair = [{ i: -1 }, { i: -1 }];
    this.feeds.forEach((f) => f?.close());
    this.feeds = [];
    this.fed = [0, 0];
    this.uploads.forEach((u) => decoder().recycle(u.pic));
    this.uploads = [];
    this.drawn = "";
  }

  private fail(why: string) {
    if (this.gone) return;
    console.info("The opening falls back to stills:", why);
    this.onFail();
  }

  private init() {
    const gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: "high-performance",
    });
    if (!gl) return this.fail("no webgl2");
    // Needed before linking, or Chrome does not keep track of it.
    const ext = gl.getExtension("KHR_parallel_shader_compile");
    const prog = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    this.linking = { prog, ext, until: performance.now() + PATIENCE };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.gl = gl;
  }

  /**
   * Takes the shader into use once it is built, which can take a quarter of a second. Until then
   * anything else that touches it would hold up the page. Browsers that cannot tell, or never do, just wait.
   */
  private link({ prog, ext, until }: NonNullable<FilmPlayer["linking"]>) {
    const gl = this.gl!;
    if (ext && performance.now() < until && !gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR)) return;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      // A context just lost answers the same way, but comes back.
      if (!gl.isContextLost()) this.fail("shader");
      return;
    }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const n of ["size", "grid", "gridR", "t", "scale", "scaleR", "seed", "gain", "alpha", "nv12", "full", "room", "inner", "packed"])
      this.loc[n] = gl.getUniformLocation(prog, n);
    ["aY", "aC", "aV", "bY", "bC", "bV", "flow", "flowR", "maskA", "maskB", "backA", "backB"].forEach((n, i) =>
      gl.uniform1i(gl.getUniformLocation(prog, n), i),
    );
    gl.enable(gl.BLEND);
    // The canvas must stay opaque while the sharp picture fades in, or the still behind it shows through.
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.gaps = [0, 1].map(() => ({ tex: Array.from({ length: 6 }, () => this.texture()), i: -1 }));
    this.linking = undefined;
  }

  private texture() {
    const gl = this.gl!;
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE12);
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** Puts a decoded picture on the graphics chip, into `old` where there is one of the same kind. */
  private upload(reel: Reel, pic: Picture, small: boolean, old?: Frame): Frame {
    const gl = this.gl!;
    const { w, h } = reel.head!;
    const packed = "bmp" in pic;
    const nv12 = !packed && pic.nv12;
    const fits = old && old.packed === packed && old.nv12 === nv12;
    if (old && !fits) old.tex.forEach((t) => gl.deleteTexture(t));
    const frame: Frame = fits ? old : { tex: [], nv12, full: !packed && pic.full, packed };
    const into = (k: number, kind: number, cw: number, ch: number) => {
      if (frame.tex[k]) {
        gl.activeTexture(gl.TEXTURE12);
        gl.bindTexture(gl.TEXTURE_2D, frame.tex[k]);
      } else {
        frame.tex[k] = this.texture();
        gl.texStorage2D(gl.TEXTURE_2D, 1, kind, cw, ch);
      }
    };
    if (packed) {
      into(0, gl.RGBA8, w, h);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, pic.bmp);
    } else {
      const put = (k: number, cw: number, ch: number, rg: boolean) => {
        const { offset, stride } = pic.planes[k];
        into(k, rg ? gl.RG8 : gl.R8, cw, ch);
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, rg ? stride / 2 : stride);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cw, ch, rg ? gl.RG : gl.RED, gl.UNSIGNED_BYTE, pic.buf, offset);
      };
      put(0, w, h, false);
      put(1, w / 2, h / 2, nv12);
      if (!nv12) put(2, w / 2, h / 2, false);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    }
    return frame;
  }

  /** Which film a position falls in, and where in it. */
  private find(x: number) {
    const cut = this.format.last[0];
    return x <= cut || this.parts < 2 ? { part: 0, x: Math.min(x, cut) } : { part: 1, x: x - cut };
  }

  /** The two quick frames to draw at x, if they are ready. */
  private quickAt(x: number) {
    const spot = this.find(x);
    const reel = this.quick[spot.part];
    if (!reel.head) return;
    const { i, t } = reel.at(spot.x);
    const a = this.frames[spot.part][i];
    const b = t ? this.frames[spot.part][i + 1] : a;
    return a && b && (!t || reel.motion) ? { reel, i, t, a, b } : undefined;
  }

  /** Shot time, 0 to 2, for a position. */
  timeAt(x: number) {
    const spot = this.find(x);
    const head = this.quick[spot.part].head;
    if (!head) return spot.part ? 1 : 0;
    const { i, t } = this.quick[spot.part].at(spot.x);
    return head.u[i] + ((head.u[i + 1] ?? head.u[i]) - head.u[i]) * t;
  }

  /** Colours of the picture's top and bottom edge as drawn, and how far the scene has turned light. */
  edges() {
    const spot = this.find(Math.max(this.x, 0));
    const { e } = this.quick[spot.part].head!;
    const { i, t } = this.quick[spot.part].at(spot.x);
    const c = [0, 1, 2, 3, 4, 5].map((k) => e[i * 6 + k] * (1 - t) + (e[i * 6 + 6 + k] ?? e[i * 6 + k]) * t);
    const gain = this.gainFor(c);
    return {
      top: c.slice(0, 3).map((v) => Math.min(v * gain, 255)),
      end: c.slice(3).map((v) => Math.min(v * gain, 255)),
      light: c[1] > 125,
    };
  }

  /** The studio in the film is a shade darker than the page; this brings the two together. */
  private gainFor(c: number[]) {
    const r = Math.max(c[0], c[3]);
    const t = Math.min(Math.max((r - 212) / 24, 0), 1);
    return 1 + (CREAM / Math.max(r, 236) - 1) * t * t * (3 - 2 * t);
  }

  /** Decode every quick frame once, in order, and put a few on the graphics chip. */
  private fill() {
    for (let part = 0; part < this.parts; part++) {
      const reel = this.quick[part];
      if (!reel.head) break;
      const all = reel.head.s.length;
      const count = part + 1 < this.parts ? all : Math.min(reel.at(this.until - (part ? this.format.last[0] : 0)).i + 2, all);
      if (this.fed[part] < count) {
        const feed = (this.feeds[part] ??= new Feed(
          reel.head,
          reel.samples,
          (i, pic) => (this.gone ? decoder().recycle(pic) : this.uploads.push({ part, i, pic })),
          () => this.fail("cannot decode"),
        ));
        while (this.fed[part] < count && reel.samples[this.fed[part]] && feed.busy < 12)
          feed.fetch(this.fed[part], this.fed[part]++, () => true);
      }
      const feed = this.feeds[part];
      feed?.nudge();
      if (this.fed[part] < count) break;
      if (feed && !feed.busy && !this.uploads.length) {
        const missing = Array.from({ length: count }, (_, i) => i).find((i) => !this.frames[part][i]);
        if (missing === undefined) {
          feed.close();
          this.feeds[part] = undefined;
        } else this.fed[part] = missing;
      }
    }
    for (const { part, i, pic } of this.uploads.splice(0, UPLOADS)) {
      this.frames[part][i] = this.upload(this.quick[part], pic, true, this.frames[part][i]);
      decoder().recycle(pic);
    }
  }

  /** Keep the sharp frames around x decoded. */
  private pump(x: number, dir: number) {
    const spot = this.find(x);
    const reel = this.sharp[spot.part];
    if (reel !== this.nearReel) {
      this.rest();
      this.nearReel = reel;
    }
    if (!reel?.head || !reel.motion || this.dull[spot.part]) return;
    const count = reel.head.s.length;
    const c = reel.at(spot.x).i;
    const { gop } = reel.head;
    const [behind, ahead, lead] = this.asPictures ? [BEHIND_BMP, AHEAD_BMP, LEAD_BMP] : [BEHIND, AHEAD, LEAD];
    // A frame is only reached through those before it in its group. So going back, what is kept moves a group at a time,
    // or half of one where memory is short.
    const step = this.asPictures ? gop / 2 : gop;
    const from = Math.max(0, c - (dir > 0 ? behind : lead));
    const lo = dir > 0 ? from : from - (from % step);
    const hi = Math.min(count - 1, dir > 0 ? c + ahead + 1 : lo + step + lead);
    for (const [i, p] of this.near)
      if (i < lo - 1 || i > hi + 1) {
        this.near.delete(i);
        decoder().recycle(p);
      }
    const feed = (this.nearFeed ??= new Feed(
      reel.head,
      reel.samples,
      (i, pic) => {
        const now = this.find(this.x);
        const far = this.nearReel !== reel || Math.abs(i - reel.at(now.x).i) > gop + LEAD;
        if (far || this.near.has(i)) return decoder().recycle(pic);
        if ("bmp" in pic) this.asPictures = true;
        this.near.set(i, pic);
      },
      () => {
        this.dull[spot.part] = true;
        this.rest();
      },
    ));
    feed.nudge();
    if (feed.busy > 8) return;
    const waiting = feed.waiting();
    const wanted: number[] = [];
    const add = (i: number) => {
      if (i >= lo && i <= hi && reel.samples[i] && !this.near.has(i) && !waiting.has(i)) wanted.push(i);
    };
    add(c);
    add(c + 1);
    for (let k = 1; k <= hi - lo; k++) add(dir > 0 ? c + 1 + k : c - k);
    for (let k = 1; k <= hi - lo; k++) add(dir > 0 ? c - k : c + 1 + k);
    if (!wanted.length) return;
    const first = wanted[0];
    // Going forwards, keep the queue primed a little past the frame we need; going back, take all we want of the group.
    const group = first - (first % gop) + gop;
    const to = dir > 0 ? Math.min(first + 3, hi) : Math.max(...wanted.filter((i) => i < group));
    feed.fetch(first, Math.max(first, to), (i) => wanted.includes(i));
  }

  /** The two sharp frames to draw at x, if they are decoded. Uploads what is missing. */
  private sharpAt(x: number) {
    const spot = this.find(x);
    const reel = this.sharp[spot.part];
    if (!reel?.head || !reel.motion || reel !== this.nearReel) return;
    const { i, t } = reel.at(spot.x);
    const held = (n: number) => this.pair.find((p) => p.reel === reel && p.i === n);
    const has = (n: number) => held(n) || this.near.has(n);
    if (!has(i) || (t && !has(i + 1))) return;
    const get = (n: number, other: number) => {
      let slot = held(n);
      if (!slot) {
        slot = this.pair.find((p) => !(p.reel === reel && p.i === other))!;
        slot.frame = this.upload(reel, this.near.get(n)!, false, slot.frame);
        slot.reel = reel;
        slot.i = n;
      }
      return slot.frame!;
    };
    const a = get(i, i + 1);
    return { reel, i, t, a, b: t ? get(i + 1, i) : a };
  }

  /** Match the canvas to the screen, but never draw more pixels than the film has. */
  private fit() {
    const { canvas, format } = this;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w) return;
    const cover = Math.max(w, h * format.aspect) * Math.min(devicePixelRatio || 1, 3);
    const W = Math.round(Math.min(cover, this.across) / 2) * 2;
    const H = Math.round(W / format.aspect);
    if (Math.abs(W - canvas.width) < 8 && Math.abs(H - canvas.height) < 20) return;
    canvas.width = W;
    canvas.height = H;
    this.drawn = "";
  }

  /** Call when the canvas changes size. */
  resized = true;

  /**
   * Travel towards `target` and draw. `cap` is the most frames a second to pass,
   * `from` where to begin when nothing has been shown yet. Returns true while
   * there is more to do.
   */
  tick(target: number, dt: number, cap: number, from: number, late = dt) {
    if (this.gone) return false;
    if (!this.gl) {
      if (this.canvas.getContext("webgl2")?.isContextLost()) return true;
      this.init();
      if (!this.gl) return false;
    }
    if (this.linking) this.link(this.linking);
    if (this.gone) return false;
    this.fill();
    if (this.linking) return true;
    if (this.x < 0) {
      if (!this.quickAt(from)) return true;
      this.x = from;
    }
    const before = this.x;
    const wish = Math.min(Math.max((target - before) / LAG, -cap), cap);
    this.speed += (wish - this.speed) * (1 - Math.exp(-dt / RISE));
    let next = before + this.speed * dt;
    if ((target - before) * (target - next) <= 0 || Math.abs(target - next) < 0.05) {
      next = target;
      this.speed = 0;
    }
    // While the quick film is still arriving, go as far as it reaches.
    if (!this.quickAt(next)) {
      const step = next > before ? 1 : -1;
      let far = before;
      while ((next - far) * step > 1 && this.quickAt(far + step)) far += step;
      next = far;
      this.speed = 0;
    }
    this.x = next;
    // At rest the direction stays: the next swipe is most likely the same way.
    if (target !== next) this.way = target > next ? 1 : -1;
    this.pump(next, this.way);
    if (this.resized) {
      this.fit();
      this.resized = false;
    }
    const moving = next !== before;
    this.pace(late, moving);
    let sharp = this.sharpAt(next);
    // Sharp frames come late on some phones. Once one is missed the quick film carries the move alone,
    // rather than the picture flicking between the two, and the sharp one returns as it slows.
    if (this.android) {
      if (!sharp && moving) this.missed = true;
      else if (Math.abs(this.speed) < 6) this.missed = false;
      if (this.missed) sharp = undefined;
    }
    this.fade = sharp ? Math.min(this.fade + dt / FADE, 1) : 0;
    this.draw(next, sharp);
    const filling = !this.quick.every((r) => r.head) || this.uploads.length > 0 || this.feeds.some(Boolean);
    return moving || next !== target || this.due || filling;
  }

  /** Where refreshes keep coming late, draw fewer pixels. */
  private pace(dt: number, moving: boolean) {
    if (!moving) return;
    this.slow = Math.max(0, this.slow + (dt > 0.036 ? 1 : -1));
    if (this.slow < 24 || this.across < this.format.across * 0.6) return;
    this.slow = 0;
    this.across *= 0.75;
    this.resized = true;
  }

  private draw(x: number, sharp: ReturnType<FilmPlayer["sharpAt"]>) {
    const gl = this.gl!;
    const quick = this.quickAt(x);
    if (!quick && !sharp) return;
    const sig = `${x.toFixed(3)}:${this.fade.toFixed(2)}`;
    if (sig === this.drawn) return;
    const { e } = this.quick[this.find(x).part].head!;
    const q = quick ?? sharp!;
    const k = quick ? q.i * 6 : 0;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.loc.seed, Math.floor(x * 6) % 1024);
    const mix = (n: number) => e[k + n] * (1 - q.t) + (e[k + 6 + n] ?? e[k + n]) * q.t;
    gl.uniform1f(this.loc.gain, this.gainFor([0, 1, 2, 3, 4, 5].map(mix)));
    if (quick && this.fade < 1) this.pass(0, quick, 1);
    if (sharp) this.pass(1, sharp, quick ? this.fade : 1);
    this.drawn = sig;
    this.live = true;
    delete this.canvas.dataset.lost;
  }

  private pass(tier: number, { reel, i, t, a, b }: NonNullable<ReturnType<FilmPlayer["quickAt"]>>, alpha: number) {
    const gl = this.gl!;
    const h = reel.head!;
    const gap = this.gaps[tier];
    const room = i + 1 < h.room;
    const j = i - h.i0;
    const inner = j >= 0 && j < h.is.length;
    if (t && (gap.reel !== reel || gap.i !== i)) {
      const m = reel.motion!;
      const put = (k: number, src: ArrayBufferView, at: number, w: number, ht: number) => {
        gl.activeTexture(gl.TEXTURE12);
        gl.bindTexture(gl.TEXTURE_2D, gap.tex[k]);
        const [kind, form, type] =
          k < 2 ? [gl.RG8_SNORM, gl.RG, gl.BYTE] : k < 4 ? [gl.R8, gl.RED, gl.UNSIGNED_BYTE] : [gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE];
        gl.texImage2D(gl.TEXTURE_2D, 0, kind, w, ht, 0, form, type, src, at);
      };
      put(0, m.hat, i * h.gw * h.gh * 2, h.gw, h.gh);
      if (room) {
        put(1, m.room, i * h.rw * h.rh * 2, h.rw, h.rh);
        for (const n of [0, 1]) {
          const z = i + n < h.fine ? h.scale : 1;
          put(2 + n, m.masks, cell(h, i + n), h.mw * z, h.mh * z);
          put(4 + n, m.backs, (i + n) * h.bw * h.bh * 3, h.bw, h.bh);
        }
      }
      if (inner) {
        put(1, m.inner, j * h.gw * h.gh * 2, h.gw, h.gh);
        for (const n of [0, 1]) put(2 + n, m.innerMasks, (j + n) * h.mw * h.mh, h.mw, h.mh);
      }
      gap.reel = reel;
      gap.i = i;
    }
    const bind = (unit: number, tex?: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex ?? a.tex[0]);
    };
    for (const k of [0, 1, 2]) {
      bind(k, a.tex[k]);
      bind(3 + k, b.tex[k]);
    }
    gap.tex.forEach((tex, k) => bind(6 + k, tex));
    gl.uniform2f(this.loc.size, h.w, h.h);
    gl.uniform2f(this.loc.grid, h.gw, h.gh);
    gl.uniform2f(this.loc.gridR, h.rw, h.rh);
    gl.uniform1i(this.loc.nv12, a.nv12 ? 1 : 0);
    gl.uniform1i(this.loc.full, a.full ? 1 : 0);
    gl.uniform1i(this.loc.packed, a.packed ? 1 : 0);
    gl.uniform1f(this.loc.t, t);
    gl.uniform1f(this.loc.scale, h.fs[i]);
    gl.uniform1f(this.loc.scaleR, (inner ? h.is[j] : h.rs[i]) ?? 0);
    gl.uniform1i(this.loc.room, room ? 1 : 0);
    gl.uniform1i(this.loc.inner, inner ? 1 : 0);
    gl.uniform1f(this.loc.alpha, alpha);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Let go of the sharp frames, while the opening is off screen or the page is in the background. */
  rest() {
    for (const p of this.near.values()) decoder().recycle(p);
    this.near.clear();
    this.nearFeed?.close();
    this.nearFeed = undefined;
  }

  destroy() {
    this.gone = true;
    this.sharp.forEach((r) => r.heard.delete(this.look));
    this.canvas.remove();
    clearTimeout(this.lost);
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    this.rest();
    this.forget();
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    this.gl = undefined;
  }
}
