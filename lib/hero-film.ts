/**
 * Plays the pre-rendered hero shot at any scroll position.
 *
 * The .film file is a header, the motion data, then one H.264 sample per frame.
 * Frames are decoded in a worker around the playhead, and the shader slides
 * neighbouring frames along their motion, so scroll positions between two
 * rendered frames are drawn rather than skipped. While the room is in shot, hat
 * and room move separately, told apart by a small outline of the hat. What the
 * hat uncovers exists in one of the two frames only; a tiny picture of the room
 * without the hat brings it to the light and steam of the moment shown.
 * Later the hat tips and its inside turns against its outside, so those two
 * move separately in the same way.
 * Built by render/scripts/pack.py.
 */

import type { FromDecoder, ToDecoder } from "./hero-decoder.worker";

type Header = {
  w: number;
  h: number;
  codec: string;
  desc: string;
  gop: number;
  /** Grid of the hat's motion, of the room's motion, and size of the hat outline. */
  gw: number;
  gh: number;
  rw: number;
  rh: number;
  mw: number;
  mh: number;
  /** The first frames, with their crisp contact shadow, have outlines and backgrounds this many times finer. */
  fine: number;
  scale: number;
  /** Frames that still show the room. */
  room: number;
  /** Byte length of the deflated motion data. */
  side: number;
  /** Shot time (0..1) of every frame. */
  u: number[];
  /** Byte length of every sample. */
  s: number[];
  /** Scale of the hat and room motion, in frame widths. */
  fs: number[];
  rs: number[];
  /** First frame that shows the inside of the hat, and the scale of its motion for every gap from there. */
  i0: number;
  is: number[];
  /** Colours of the picture's top and bottom edge: r g b r g b for every frame. */
  e: number[];
};

/** A decoded frame: its raw planes or, where a phone will not give those up, a finished picture. */
type Picture =
  | { buf: Uint8Array<ArrayBuffer>; nv12: boolean; full: boolean; planes: PlaneLayout[] }
  | { bmp: ImageBitmap };

const BEHIND = 10;
const AHEAD = 15;
/** Finished pictures take almost three times the memory, so fewer are kept. */
const BEHIND_BMP = 4;
const AHEAD_BMP = 9;
/** Frames per second the playhead may travel, so a hard flick still reads as one move. */
const MAX_SPEED = 110;

const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D aY, aC, aV, bY, bC, bV, flow, flowR, maskA, maskB, backA, backB;
uniform vec2 size, grid, gridR; uniform float t, scale, scaleR, seed; uniform bool nv12, full, room, inner, packed;
in vec2 uv; out vec4 o;
// Catmull-Rom in five taps: sliding a frame by part of a pixel with plain filtering blurs the felt.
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
  if (t < .002) c = rgb(aY, aC, aV, uv, false);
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
  float l = dot(c, vec3(.2126, .7152, .0722));
  o = vec4(c + n * mix(.030, .012, smoothstep(.15, .9, l)), 1.);
}`;

export const canPlayFilm = () =>
  typeof window !== "undefined" &&
  "VideoDecoder" in window &&
  "Worker" in window &&
  "DecompressionStream" in window &&
  "ReadableStream" in window;

export class HeroFilm {
  /** Shot time currently on screen. */
  u = 0;
  /** True once the canvas holds a picture. */
  live = false;

  private head?: Header;
  private samples: Uint8Array<ArrayBuffer>[] = [];
  private flows!: Int8Array<ArrayBuffer>;
  private roomFlows!: Int8Array<ArrayBuffer>;
  private masks!: Uint8Array<ArrayBuffer>;
  private backs!: Uint8Array<ArrayBuffer>;
  private innerFlows!: Int8Array<ArrayBuffer>;
  private innerMasks!: Uint8Array<ArrayBuffer>;
  private pics = new Map<number, Picture>();
  private decoder?: Worker;
  private tickets = new Map<number, number>();
  private ticket = 0;
  private lastFed = -2;
  private lastOut = 0;
  private x = -1;
  private target = 0;
  private drawn = "";
  private abort = new AbortController();
  private gl?: WebGL2RenderingContext;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private slots: { frame: number; tex: WebGLTexture[] }[] = [];
  private flowTex: WebGLTexture[] = [];
  private flowFrame = -1;
  private failures = 0;
  /** Frames arrive as finished pictures (Android). */
  private asPictures = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private url: string,
    private onFail: () => void,
  ) {
    canvas.addEventListener("webglcontextlost", this.lost);
    canvas.addEventListener("webglcontextrestored", this.restored);
  }

  private lost = (e: Event) => {
    e.preventDefault();
    this.gl = undefined;
  };

  private restored = () => {
    this.drawn = "";
    this.initGL();
  };

  async load() {
    try {
      const res = await fetch(this.url, { signal: this.abort.signal });
      if (!res.ok || !res.body) throw new Error(`film ${res.status}`);
      const reader = res.body.getReader();
      let buf = new Uint8Array(1 << 20);
      let have = 0;
      let pos = 0;
      const need = async (n: number) => {
        while (have - pos < n) {
          const { done, value } = await reader.read();
          if (done) throw new Error("film ended early");
          if (have + value.length > buf.length) {
            const next = new Uint8Array(
              Math.max(buf.length, have - pos + value.length + (1 << 19)),
            );
            next.set(buf.subarray(pos, have));
            have -= pos;
            pos = 0;
            buf = next;
          }
          buf.set(value, have);
          have += value.length;
        }
        const out = buf.slice(pos, pos + n);
        pos += n;
        return out;
      };
      const len = new DataView((await need(8)).buffer).getUint32(4, true);
      const head: Header = JSON.parse(new TextDecoder().decode(await need(len)));
      const config = this.config(head);
      const ok = await VideoDecoder.isConfigSupported(config);
      if (!ok.supported) throw new Error("codec not supported");
      this.startDecoder(config);
      this.canvas.width = head.w;
      this.canvas.height = head.h;
      this.head = head;
      if (!this.initGL()) throw new Error("no webgl2");
      await this.unpack(head, await need(head.side));
      for (let i = 0; i < head.s.length; i++) this.samples[i] = await need(head.s[i]);
    } catch (e) {
      this.fail((e as Error).message);
    }
  }

  /** Inflate the motion data and undo its row deltas. */
  private async unpack(h: Header, side: Uint8Array<ArrayBuffer>) {
    const stream = new Blob([side]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const raw = new Uint8Array(await new Response(stream).arrayBuffer());
    const a = h.gw * h.gh * 2 * h.s.length;
    const b = a + h.rw * h.rh * 2 * h.room;
    for (let i = 0; i < a; i++) if (i % (h.gw * 2) > 1) raw[i] += raw[i - 2];
    for (let i = a; i < b; i++) if ((i - a) % (h.rw * 2) > 1) raw[i] += raw[i - 2];
    const c = b + this.cell(h.room);
    for (let f = 0; f < h.room; f++) {
      const w = h.mw * (f < h.fine ? h.scale : 1);
      const [m, n] = [this.cell(f), this.cell(f + 1)];
      for (let i = m; i < n; i++) if ((i - m) % w) raw[b + i] += raw[b + i - 1];
      for (let i = m * 3; i < n * 3; i++) if ((i - m * 3) % (w * 3) > 2) raw[c + i] += raw[c + i - 3];
    }
    this.flows = new Int8Array(raw.buffer, 0, a);
    this.roomFlows = new Int8Array(raw.buffer, a, b - a);
    const d = c + this.cell(h.room) * 3;
    const e = d + h.gw * h.gh * 2 * h.is.length;
    for (let i = d; i < e; i++) if ((i - d) % (h.gw * 2) > 1) raw[i] += raw[i - 2];
    for (let i = e; i < raw.length; i++) if ((i - e) % h.mw) raw[i] += raw[i - 1];
    this.masks = raw.subarray(b, c);
    this.backs = raw.subarray(c, d);
    this.innerFlows = new Int8Array(raw.buffer, d, e - d);
    this.innerMasks = raw.subarray(e);
  }

  /** Where frame f starts in the outlines; three times that in the backgrounds. */
  private cell(f: number) {
    const { mw, mh, fine, scale } = this.head!;
    return mw * mh * (f + Math.min(f, fine) * (scale * scale - 1));
  }

  private config(h: Header): VideoDecoderConfig {
    return {
      codec: h.codec,
      codedWidth: h.w,
      codedHeight: h.h,
      description: Uint8Array.from(atob(h.desc), (c) => c.charCodeAt(0)),
      optimizeForLatency: true,
    };
  }

  private initGL() {
    const gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: "high-performance",
    });
    if (!gl || !this.head) return false;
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
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const n of ["size", "grid", "gridR", "t", "scale", "scaleR", "seed", "nv12", "full", "room", "inner", "packed"])
      this.loc[n] = gl.getUniformLocation(prog, n);
    ["aY", "aC", "aV", "bY", "bC", "bV", "flow", "flowR", "maskA", "maskB", "backA", "backB"].forEach((n, i) =>
      gl.uniform1i(gl.getUniformLocation(prog, n), i),
    );
    const tex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.slots = [0, 1].map(() => ({ frame: -1, tex: [tex(), tex(), tex()] }));
    this.flowTex = [tex(), tex(), tex(), tex(), tex(), tex()];
    this.flowFrame = -1;
    gl.uniform2f(this.loc.size, this.head.w, this.head.h);
    gl.uniform2f(this.loc.grid, this.head.gw, this.head.gh);
    gl.uniform2f(this.loc.gridR, this.head.rw, this.head.rh);
    gl.viewport(0, 0, this.head.w, this.head.h);
    this.gl = gl;
    return true;
  }

  /** Fractional frame index for a shot time. */
  private frameAt(u: number) {
    const a = this.head!.u;
    let lo = 0;
    let hi = a.length - 1;
    if (u <= a[0]) return 0;
    if (u >= a[hi]) return hi;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (a[m] <= u) lo = m;
      else hi = m;
    }
    return lo + (u - a[lo]) / (a[hi] - a[lo]);
  }

  private timeAt(x: number) {
    const a = this.head!.u;
    const i = Math.min(Math.floor(x), a.length - 2);
    return a[i] + (a[i + 1] - a[i]) * (x - i);
  }

  /** Colours of the picture's top and bottom edge, and whether the scene has turned light. */
  edges() {
    const { e } = this.head!;
    const i = Math.min(Math.floor(this.x), e.length / 6 - 2);
    const t = this.x - i;
    const c = [0, 1, 2, 3, 4, 5].map((k) => Math.round(e[i * 6 + k] * (1 - t) + e[i * 6 + 6 + k] * t));
    // In the dark room both ends share one colour, because Safari starts with a single one.
    const own = Math.min(Math.max((c[4] - 30) / 90, 0), 1);
    const mix = (k: number) =>
      Math.round((c[k % 3] * 0.25 + c[(k % 3) + 3] * 0.75) * (1 - own) + c[k] * own);
    return {
      top: [mix(0), mix(1), mix(2)],
      end: [mix(3), mix(4), mix(5)],
      light: c[1] + c[4] > 250,
    };
  }

  /** Advance towards the scroll position and draw. dt in seconds. */
  tick(targetU: number, dt: number) {
    if (!this.head) return;
    const target = (this.target = this.frameAt(targetU));
    if (this.x < 0) this.x = target;
    let next = this.x + (target - this.x) * (1 - Math.exp(-dt / 0.085));
    const cap = MAX_SPEED * dt;
    next = Math.min(Math.max(next, this.x - cap), this.x + cap);
    if (Math.abs(target - next) < 0.004) next = target;
    this.pump(next);
    // Only show what is decoded: walk towards `next` and stop at the first gap.
    const shown = this.reach(next);
    if (shown !== null) {
      this.x = shown;
      this.draw(shown);
      this.u = this.timeAt(shown);
    }
  }

  private has(x: number) {
    const i = Math.floor(x);
    return this.pics.has(i) && (x - i < 0.002 || this.pics.has(i + 1));
  }

  private reach(next: number): number | null {
    if (this.has(next)) return next;
    if (!this.live) return null;
    const dir = Math.sign(next - this.x);
    let best = this.x;
    for (let i = dir > 0 ? Math.floor(this.x) + 1 : Math.ceil(this.x) - 1; dir > 0 ? i <= next : i >= next; i += dir) {
      if (!this.pics.has(i)) break;
      best = i;
    }
    return this.has(best) ? best : null;
  }

  private pump(at: number) {
    const { gop } = this.head!;
    const n = this.head!.s.length;
    const dir = this.target >= this.x ? 1 : -1;
    const c = Math.floor(at);
    const [behind, ahead] = this.asPictures ? [BEHIND_BMP, AHEAD_BMP] : [BEHIND, AHEAD];
    const lo = Math.max(0, c - (dir > 0 ? behind : ahead));
    const hi = Math.min(n - 1, c + (dir > 0 ? ahead : behind) + 1);
    for (const [i, p] of this.pics)
      if (i < lo - 2 || i > hi + 2) {
        this.pics.delete(i);
        this.release(p);
      }
    // A decoder that sits on its last frames needs a nudge.
    if (this.tickets.size && performance.now() - this.lastOut > 250) {
      this.lastOut = performance.now();
      this.lastFed = -2;
      this.tell({ type: "flush" });
    }
    if (this.tickets.size > 8) return;
    const waiting = new Set(this.tickets.values());
    const wanted: number[] = [];
    const add = (i: number) => {
      if (i >= lo && i <= hi && this.samples[i] && !this.pics.has(i) && !waiting.has(i)) wanted.push(i);
    };
    add(c);
    add(c + 1);
    for (let k = 1; k <= ahead + 1; k++) add(dir > 0 ? c + 1 + k : c - k);
    for (let k = 1; k <= behind; k++) add(dir > 0 ? c - k : c + 1 + k);
    if (!wanted.length) return;
    const w = wanted[0];
    const key = w - (w % gop);
    const from = this.lastFed >= key && this.lastFed < w ? this.lastFed + 1 : key;
    // Going forwards, keep the queue primed a little past the frame we need; going back, take the whole group.
    const to = dir > 0 ? Math.min(w + 3, hi) : Math.max(...wanted.filter((i) => i < key + gop));
    for (let i = from; i <= Math.max(w, to); i++) if (!this.feed(i, wanted.includes(i))) break;
  }

  private feed(i: number, want: boolean) {
    const data = this.samples[i];
    if (!data || this.failures > 6) return false;
    const id = ++this.ticket;
    if (!this.tickets.size) this.lastOut = performance.now();
    this.tickets.set(id, i);
    this.tell({ type: "decode", id, key: i % this.head!.gop === 0, want, data });
    this.lastFed = i;
    return true;
  }

  private tell(m: ToDecoder, move: Transferable[] = []) {
    this.decoder?.postMessage(m, move);
  }

  private startDecoder(config: VideoDecoderConfig) {
    this.decoder = new Worker(new URL("./hero-decoder.worker.ts", import.meta.url));
    this.decoder.onmessage = ({ data }: MessageEvent<FromDecoder>) => this.receive(data);
    this.decoder.onerror = () => this.fail("worker");
    this.tell({ type: "config", config });
  }

  private receive(m: FromDecoder) {
    if (m.type === "error") {
      this.lastFed = -2;
      this.tickets.clear();
      if (++this.failures > 3 || m.fatal) this.fail(m.message);
      return;
    }
    this.lastOut = performance.now();
    const i = this.tickets.get(m.id);
    this.tickets.delete(m.id);
    if (m.type === "skip") return;
    const c = this.x < 0 ? this.target : this.x;
    if (i === undefined || this.pics.has(i) || Math.abs(i - c) > AHEAD + 8)
      return this.release(m);
    this.failures = 0;
    if ("bmp" in m) this.asPictures = true;
    this.pics.set(i, m);
  }

  private release(p: Picture) {
    if ("bmp" in p) p.bmp.close();
    else this.tell({ type: "recycle", buf: p.buf }, [p.buf.buffer]);
  }

  private fail(why: string) {
    if (this.live || this.abort.signal.aborted) return;
    console.info("Hero falls back to the still:", why);
    this.onFail();
  }

  private upload(slot: { frame: number; tex: WebGLTexture[] }, i: number) {
    const gl = this.gl!;
    const { w, h } = this.head!;
    const p = this.pics.get(i)!;
    gl.uniform1i(this.loc.packed, "bmp" in p ? 1 : 0);
    slot.frame = i;
    if ("bmp" in p) {
      gl.activeTexture(gl.TEXTURE12);
      gl.bindTexture(gl.TEXTURE_2D, slot.tex[0]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, p.bmp);
      return;
    }
    const put = (k: number, plane: number, cw: number, ch: number, rg: boolean) => {
      const { offset, stride } = p.planes[plane];
      gl.activeTexture(gl.TEXTURE12);
      gl.bindTexture(gl.TEXTURE_2D, slot.tex[k]);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, rg ? stride / 2 : stride);
      gl.texImage2D(gl.TEXTURE_2D, 0, rg ? gl.RG8 : gl.R8, cw, ch, 0, rg ? gl.RG : gl.RED, gl.UNSIGNED_BYTE, p.buf, offset);
    };
    put(0, 0, w, h, false);
    put(1, 1, w / 2, h / 2, p.nv12);
    if (!p.nv12) put(2, 2, w / 2, h / 2, false);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.uniform1i(this.loc.nv12, p.nv12 ? 1 : 0);
    gl.uniform1i(this.loc.full, p.full ? 1 : 0);
  }

  private draw(x: number) {
    const gl = this.gl;
    if (!gl) return;
    let i = Math.floor(x);
    let t = x - i;
    if (t > 0.998) {
      i++;
      t = 0;
    }
    // This close to a frame, only that frame is sure to be decoded (see `has`).
    if (t < 0.002) t = 0;
    const sig = `${i}:${t.toFixed(3)}`;
    if (sig === this.drawn) return;
    const [s0, s1] = this.slots;
    const a = s0.frame === i ? s0 : s1.frame === i ? s1 : s0.frame === i + 1 ? s1 : s0;
    if (a.frame !== i) {
      if (!this.pics.has(i)) return;
      this.upload(a, i);
    }
    const b = a === s0 ? s1 : s0;
    const h = this.head!;
    const room = i + 1 < h.room;
    const j = i - h.i0;
    const inner = j >= 0 && j < h.is.length;
    if (t > 0) {
      if (b.frame !== i + 1) this.upload(b, i + 1);
      if (this.flowFrame !== i) {
        const put = (k: number, src: ArrayBufferView, at: number, z = 1) => {
          gl.activeTexture(gl.TEXTURE6 + k);
          gl.bindTexture(gl.TEXTURE_2D, this.flowTex[k]);
          const set = k === 1 && room;
          if (k < 2) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8_SNORM, set ? h.rw : h.gw, set ? h.rh : h.gh, 0, gl.RG, gl.BYTE, src, at);
          else if (k > 3) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, h.mw * z, h.mh * z, 0, gl.RGB, gl.UNSIGNED_BYTE, src, at);
          else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, h.mw * z, h.mh * z, 0, gl.RED, gl.UNSIGNED_BYTE, src, at);
        };
        put(0, this.flows, i * h.gw * h.gh * 2);
        if (room) {
          put(1, this.roomFlows, i * h.rw * h.rh * 2);
          for (const k of [0, 1]) {
            const z = i + k < h.fine ? h.scale : 1;
            put(2 + k, this.masks, this.cell(i + k), z);
            put(4 + k, this.backs, this.cell(i + k) * 3, z);
          }
        }
        if (inner) {
          put(1, this.innerFlows, j * h.gw * h.gh * 2);
          for (const k of [0, 1]) put(2 + k, this.innerMasks, (j + k) * h.mw * h.mh);
        }
        this.flowFrame = i;
      }
    }
    a.tex.forEach((tx, k) => {
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.bindTexture(gl.TEXTURE_2D, tx);
    });
    b.tex.forEach((tx, k) => {
      gl.activeTexture(gl.TEXTURE3 + k);
      gl.bindTexture(gl.TEXTURE_2D, tx);
    });
    this.flowTex.forEach((tx, k) => {
      gl.activeTexture(gl.TEXTURE6 + k);
      gl.bindTexture(gl.TEXTURE_2D, tx);
    });
    gl.uniform1f(this.loc.t, t);
    gl.uniform1f(this.loc.scale, h.fs[i]);
    gl.uniform1f(this.loc.scaleR, (inner ? h.is[j] : h.rs[i]) ?? 0);
    gl.uniform1i(this.loc.room, room ? 1 : 0);
    gl.uniform1i(this.loc.inner, inner ? 1 : 0);
    gl.uniform1f(this.loc.seed, Math.floor(x * 12) % 1024);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawn = sig;
    this.live = true;
  }

  /** Free decoded pictures while the hero is off screen. */
  rest() {
    for (const p of this.pics.values()) if ("bmp" in p) p.bmp.close();
    this.pics.clear();
  }

  destroy() {
    this.abort.abort();
    this.canvas.removeEventListener("webglcontextlost", this.lost);
    this.canvas.removeEventListener("webglcontextrestored", this.restored);
    this.decoder?.terminate();
    this.rest();
  }
}
