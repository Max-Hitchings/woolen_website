import { FLOATS, type HatModel } from "./hat-model";
import { FOCUS, Mirror, program } from "./mirror";
import { clamp, lerp } from "./scroll";

/** Where the hat is: turned and tipped in radians, how close, and which point of it (mm) is in the middle. */
export type Pose = { yaw: number; pitch: number; zoom: number; x: number; y: number };

/** Rows of a rotation, times a size. */
export type Turn = [number[], number[], number[]];
type Shot = { turn: Turn; at: number[]; lens: [number, number]; near: number; far: number };
/** The hat, and the head it is on, as seen by the camera. */
export type Worn = { turn: Turn; at: number[]; head: Turn; headAt: number[]; ball: Float32Array };

const VERT = `#version 300 es
precision highp float;
uniform mat4 uView;
uniform mat3 uTurn;
uniform vec4 uKey[4], uFillR[4], uFillG[4], uFillB[4];
uniform vec4 uScale[4];
in vec4 aL0, aL1, aL2, aL3;
#ifdef THREAD
in vec2 aAt;
in vec3 aStart, aEnd, aUp, aMade;
out vec2 vAt;
#else
in vec3 aPos, aNormal;
in vec2 aWool, aMade, aPress;
uniform float uLayers;
out vec2 vWool, vPress;
flat out float vLayer;
#endif
out vec3 vPos, vNormal, vEye, vFill;
out float vKey, vCrown, vGlow;
uniform vec3 uEye;

void main() {
  vec4 l0 = aL0 * uScale[0], l1 = aL1 * uScale[1], l2 = aL2 * uScale[2], l3 = aL3 * uScale[3];
  #define SUM(L) max(dot(l0, L[0]) + dot(l1, L[1]) + dot(l2, L[2]) + dot(l3, L[3]), 0.)
  vKey = SUM(uKey);
  vFill = vec3(SUM(uFillR), SUM(uFillG), SUM(uFillB));
  #ifdef THREAD
  // A thread dives into the wool at both ends and stands proud between them.
  float t = aAt.x, a = aAt.y;
  float arch = pow(clamp(sin(3.14159 * t), 0., 1.), .42);
  vec3 along = normalize(aEnd - aStart), side = normalize(cross(along, aUp)), up = cross(side, along);
  vNormal = side * cos(a) + up * sin(a);
  vPos = mix(aStart, aEnd, t) + up * (aMade.z * arch - .25 * (1. - arch)) + vNormal * aMade.y;
  vAt = vec2(t * length(aEnd - aStart), a);
  vCrown = 0.; vGlow = aMade.x;
  #else
  vLayer = uLayers > 0. ? (float(gl_InstanceID) + 1.) / uLayers : 0.;
  vPos = aPos + aNormal * vLayer * .85;
  vNormal = aNormal; vWool = aWool; vCrown = aMade.x; vGlow = aMade.y; vPress = aPress;
  #endif
  vEye = uEye - vPos;
  gl_Position = uView * vec4(vPos, 1.);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vPos, vNormal, vEye, vFill;
in float vKey, vCrown, vGlow;
uniform vec3 uKeyDir, uFillDir, uKeyColor, uEye;
/** From the hat to a head as a ball of size 1, when it is worn. */
uniform mat4 uHead;
uniform float uWorn;
#ifdef THREAD
in vec2 vAt;
uniform float uNear;
#else
in vec2 vWool, vPress;
flat in float vLayer;
uniform sampler2D uShade, uHeight, uPressed;
#endif
out vec4 color;

const vec3 WOOL = vec3(.545, .478, .414);

float wrap(vec3 n, vec3 l) { return max((dot(n, l) + .3) / 1.3, .04); }

void main() {
  vec3 n = normalize(vNormal), eye = normalize(vEye), m = n;
  float shade = 1., deep = 1., alpha = 1., seen = 1.;
  if (uWorn > 0.) {
    // The head hides what is behind it. Its edge is hair and ears, never a line, so the hat fades there.
    vec3 a = (uHead * vec4(uEye, 1.)).xyz, d = (uHead * vec4(vPos, 1.)).xyz - a;
    float t = -dot(a, d) / dot(d, d);
    seen = mix(1., smoothstep(.98, 1.2, length(a + t * d)), smoothstep(.985, .955, t));
    if (seen < .01) discard;
  }
  #ifdef THREAD
  // Fine filaments, twisted round each other.
  float ply = sin(vAt.x * 7. + vAt.y * 3.);
  shade = vGlow * (1. + .12 * ply * uNear);
  deep = mix(.86, smoothstep(-1.2, .7, sin(vAt.y)), uNear);
  #else
  vec3 across = normalize(vec3(vPos.z, 0., -vPos.x) + 1e-5), down = cross(across, n);
  vec3 grain = vec3(0.);
  float h = 0., mottle = 0.;
  const float E = 1. / 1024.;
  float facing = dot(n, eye);
  vec4 woolD = vec4(dFdx(vWool), dFdy(vWool)), crownD = vec4(dFdx(vPos.xz), dFdy(vPos.xz)) / 40.;
  // Loose fibres only show against what is behind them, and not over the embroidery. Most of every shell ends here.
  if (vLayer > 0. && (facing > .5 || vPress.y > -1.5 && vPress.y < 9.5 && abs(vPress.x) < 18.)) discard;
  // The crown is laid flat, the sides are wound round; the two meet at the shoulder.
  for (int k = 0; k < 2; k++) {
    float w = k == 0 ? 1. - vCrown : vCrown;
    vec2 uv = k == 0 ? vWool : vPos.xz / 40.;
    vec4 D = k == 0 ? woolD : crownD;
    vec2 dx = D.xy, dy = D.zw;
    if (w < .01) continue;
    float c = textureGrad(uHeight, uv, dx, dy).r;
    vec2 g = vec2(textureGrad(uHeight, uv + vec2(E, 0.), dx, dy).r, textureGrad(uHeight, uv + vec2(0., E), dx, dy).r) - c;
    grain += w * (k == 0 ? across * g.x + down * g.y : vec3(g.x, 0., g.y));
    h += w * c;
    shade += w * (textureGrad(uShade, uv, dx, dy).r * 2. - 1.) * 1.1;
    mottle += w * (textureGrad(uShade, uv * .23 + .37, dx * .23, dy * .23).r * 2. - 1.);
  }
  shade *= 1. + mottle * .35;
  if (vLayer > 0.) {
    alpha = smoothstep(vLayer * .8, vLayer * .8 + .16, h) * smoothstep(.5, .2, abs(facing)) * (1. - .6 * vLayer);
    if (alpha < .02) discard;
    shade *= 1.12;
  }
  deep = mix(.84, 1.1, h);
  m = normalize(n - grain * 1.6);
  if (abs(vPress.x) < 20. && vPress.y > -4. && vPress.y < 12. && vLayer == 0.) {
    float d = (texture(uPressed, vec2(vPress.x / 40. + .5, (12. - vPress.y) / 16.)).r - .5) * 4.;
    deep *= 1. - .5 * exp(-max(d, 0.) / .32);
  }
  #endif
  float key = vKey * clamp(wrap(m, uKeyDir) / wrap(n, uKeyDir), .3, 1.9);
  vec3 light = key * uKeyColor + vFill * clamp(mix(1., wrap(m, uFillDir) / wrap(n, uFillDir), .6), .5, 1.5);
  // Wool lights up at its edges, where the light runs through the fibres.
  float rim = pow(1. - clamp(dot(n, eye), 0., 1.), 3.);
  vec3 wool = WOOL * shade * deep;
  #ifndef THREAD
  wool = mix(wool, wool * vec3(1.1, 1., .9), vGlow);
  #else
  #endif
  vec3 c = wool * light * (1. + .35 * rim);
  c = c / (1. + max(c - .62, 0.) * .55);
  color = vec4(pow(c, vec3(1. / 2.2)), 1.) * alpha * seen;
}`;

/** A soft shadow on nothing in particular, so the hat has a place to be. */
const SHADOW_VERT = `#version 300 es
in vec2 aAt; uniform vec4 uBox; out vec2 vAt;
void main() { vAt = aAt; gl_Position = vec4(uBox.xy + aAt * uBox.zw, 0.999, 1.); }`;
const SHADOW_FRAG = `#version 300 es
precision highp float; in vec2 vAt; uniform float uDark; out vec4 color;
void main() { float r = length(vAt); float a = uDark * pow(max(1. - r * r, 0.), 2.2); color = vec4(vec3(.24, .17, .11) * a, a); }`;

/** Where each light stands, how wide it is (cosine of its half angle) and its colour. The first is the window. */
const WINDOW = { from: [-0.62, 0.56, 0.55], wide: 0.86, color: [1.72, 1.65, 1.55] };
const FILL = [
  { from: [0.1, 1, 0.25], wide: 0, color: [0.27, 0.265, 0.26] },
  { from: [0.25, -0.75, 0.6], wide: 0, color: [0.2, 0.18, 0.155] },
  { from: [0.95, 0.15, -0.25], wide: 0.6, color: [0.13, 0.12, 0.105] },
  { from: [0, 0.1, 1], wide: 0.2, color: [0.1, 0.097, 0.09] },
];

type Vec = [number, number, number];
const unit = (v: number[]): Vec => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** The 16 smooth patterns in which light is stored; the same list as in `live_hat.py`. */
const patterns = ([x, y, z]: Vec) => [
  0.282095,
  0.488603 * y, 0.488603 * z, 0.488603 * x,
  1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y),
  0.590044 * y * (3 * x * x - y * y), 2.890611 * x * y * z, 0.457046 * y * (5 * z * z - 1), 0.373176 * z * (5 * z * z - 3),
  0.457046 * x * (5 * z * z - 1), 1.445306 * z * (x * x - y * y), 0.590044 * x * (x * x - 3 * y * y),
];
const BAND = [0, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3];
/** A round patch of light in those patterns, as bright on a surface that faces it as its colour says. */
const patch = (wide: number) => {
  const band = [0, 0, 0, 0];
  let full = 0;
  for (let k = 0; k < 256; k++) {
    const t = wide + ((1 - wide) * (k + 0.5)) / 256;
    [1, t, (3 * t * t - 1) / 2, (5 * t * t * t - 3 * t) / 2].forEach((p, l) => (band[l] += p));
    full += t;
  }
  return band.map((b) => (b / full) * Math.PI);
};

const unfold = (file: ArrayBuffer) =>
  new Promise<HatModel>((done, fail) => {
    const worker = new Worker(new URL("./hat-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => (worker.terminate(), done(data));
    worker.onerror = () => (worker.terminate(), fail(new Error("The hat's shape could not be read")));
    worker.postMessage(file, [file]);
  });

type Parts = { model: HatModel; shade: ImageBitmap; height: ImageBitmap; press: ImageBitmap };
let parts: Promise<Parts> | undefined;

/** Everything the picture needs from the network, about 0.3 MB. Asked for once. */
export function fetchHat() {
  parts ??= (async () => {
    const get = async (src: string) => {
      const reply = await fetch(src);
      if (!reply.ok) throw new Error(`${src}: ${reply.status}`);
      return reply;
    };
    const [model, wool, press] = await Promise.all([
      get("/hat/hat.bin").then((r) => r.arrayBuffer()).then(unfold),
      get("/hat/wool.avif").then((r) => r.blob()).then((b) => createImageBitmap(b)),
      get("/hat/press.webp").then((r) => r.blob()).then((b) => createImageBitmap(b)),
    ]);
    // One picture holds the wool twice: its shade above, its height below.
    const { width: w } = wool;
    const [shade, height] = await Promise.all([createImageBitmap(wool, 0, 0, w, w), createImageBitmap(wool, 0, w, w, w)]);
    return { model, shade, height, press };
  })();
  parts.catch(() => (parts = undefined));
  return parts;
}

const pause = () => new Promise((done) => setTimeout(done, 30));

export class HatView {
  private gl: WebGL2RenderingContext;
  private felt: WebGLProgram;
  private thread: WebGLProgram;
  private shadow: WebGLProgram;
  private vaos: WebGLVertexArrayObject[] = [];
  private spots = new Map<string, WebGLUniformLocation | null>();
  private count: number;
  private threads: number;
  private mirror?: Mirror;
  private lights: { band: number[]; from: Vec; color: number[] }[];

  /** Gets ready in small steps, so that a page that is being scrolled keeps moving. */
  static async start(canvas: HTMLCanvasElement, ready: Parts) {
    const view = new HatView(canvas, ready.model);
    const { gl } = view;
    const programs = [view.felt, view.thread, view.shadow];
    const done = gl.getExtension("KHR_parallel_shader_compile")?.COMPLETION_STATUS_KHR;
    for (let k = 0; k < 100 && done && !programs.every((p) => gl.getProgramParameter(p, done)); k++) await pause();
    for (const p of programs)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(
          (gl.getProgramInfoLog(p) ?? "") + (gl.getAttachedShaders(p) ?? []).map((x) => gl.getShaderInfoLog(x)).join(),
        );
    for (const step of view.steps(ready)) {
      step();
      await pause();
    }
    return view;
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    model: HatModel,
  ) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("No WebGL 2");
    this.gl = gl;
    this.felt = program(gl, VERT, FRAG);
    this.thread = program(gl, VERT, FRAG, "\n#define THREAD");
    this.shadow = program(gl, SHADOW_VERT, SHADOW_FRAG);
    this.count = model.index.length;
    this.threads = model.threadCount;
    this.lights = [WINDOW, ...FILL].map(({ from, wide, color }) => ({ band: patch(wide), from: unit(from), color }));
  }

  private steps({ model, shade, height, press }: Parts) {
    const { gl } = this;
    const buffer = (data: AllowSharedBufferSource, kind: number = gl.ARRAY_BUFFER) => {
      gl.bindBuffer(kind, gl.createBuffer());
      gl.bufferData(kind, data, gl.STATIC_DRAW);
    };
    const wire = (p: WebGLProgram, parts: [string, number][], type: number, stride: number, each = 0) => {
      let at = 0;
      for (const [name, size] of parts) {
        const spot = gl.getAttribLocation(p, name);
        if (spot >= 0) {
          gl.enableVertexAttribArray(spot);
          gl.vertexAttribPointer(spot, size, type, type === gl.BYTE, stride, at);
          gl.vertexAttribDivisor(spot, each);
        }
        at += size * (type === gl.BYTE ? 1 : 4);
      }
    };
    const LIGHT: [string, number][] = [["aL0", 4], ["aL1", 4], ["aL2", 4], ["aL3", 4]];
    const vao = (fill: () => void) => {
      const v = gl.createVertexArray()!;
      gl.bindVertexArray(v);
      fill();
      gl.bindVertexArray(null);
      this.vaos.push(v);
    };
    const shapes = () => vao(() => {
      buffer(model.shape as Float32Array<ArrayBuffer>);
      wire(this.felt, [["aPos", 3], ["aNormal", 3], ["aWool", 2], ["aMade", 2], ["aPress", 2]], gl.FLOAT, FLOATS * 4);
      buffer(model.light as Int8Array<ArrayBuffer>);
      wire(this.felt, LIGHT, gl.BYTE, 16);
      buffer(model.index as Uint32Array<ArrayBuffer>, gl.ELEMENT_ARRAY_BUFFER);
    });
    const threads = () => vao(() => {
      const [L, A] = [9, 6];
      const tube: number[] = [];
      for (let i = 0; i < L; i++)
        for (let j = 0; j < A; j++)
          for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]])
            tube.push(0.5 - 0.5 * Math.cos((Math.PI * (i + u)) / L), ((j + v) / A) * 2 * Math.PI);
      buffer(new Float32Array(tube));
      wire(this.thread, [["aAt", 2]], gl.FLOAT, 8);
      buffer(model.threads as Float32Array<ArrayBuffer>);
      wire(this.thread, [["aStart", 3], ["aEnd", 3], ["aUp", 3], ["aMade", 3]], gl.FLOAT, FLOATS * 4, 1);
      buffer(model.threadLight as Int8Array<ArrayBuffer>);
      wire(this.thread, LIGHT, gl.BYTE, 16, 1);
    });
    const floor = () => vao(() => {
      buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
      wire(this.shadow, [["aAt", 2]], gl.FLOAT, 8);
    });

    const texture = (unitNo: number, source: ImageBitmap, repeat: boolean) => () => {
      gl.activeTexture(gl.TEXTURE0 + unitNo);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const edge = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge);
      const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
      if (sharp && repeat) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    };
    const settle = () => {
    for (const p of [this.felt, this.thread]) {
      gl.useProgram(p);
      const scale = new Float32Array(16).map((_, k) => model.scale[k]);
      gl.uniform4fv(gl.getUniformLocation(p, "uScale"), scale);
      ["uShade", "uHeight", "uPressed"].forEach((name, n) => gl.uniform1i(gl.getUniformLocation(p, name), n));
    }
      gl.enable(gl.DEPTH_TEST);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      // The first drawing of all is the slowest, so it is a very small one.
      const { width, height } = this.canvas;
      this.canvas.width = this.canvas.height = 8;
      this.draw({ yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 }, 272);
      Object.assign(this.canvas, { width, height });
    };
    return [shapes, threads, floor, texture(0, shade, true), texture(1, height, true), texture(2, press, false), settle];
  }

  private spot(p: WebGLProgram, name: string) {
    const key = `${p === this.felt ? 0 : p === this.thread ? 1 : 2}${name}`;
    if (!this.spots.has(key)) this.spots.set(key, this.gl.getUniformLocation(p, name));
    return this.spots.get(key)!;
  }

  /** `room` is how many mm fit across the shorter side when the zoom is 1. */
  draw({ yaw, pitch, zoom, x, y }: Pose, room: number) {
    const { gl, canvas } = this;
    const [w, h] = [canvas.width, canvas.height];
    const [cy, sy, cx, sx] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    // First round the hat's own axis, then towards the viewer, who stands `far` mm away.
    const turn: Turn = [[cy, 0, sy], [sx * sy, cx, -sx * cy], [-cx * sy, sx, cx * cy]];
    const far = 1100;
    const half = room / 2 / zoom;
    const [ax, ay] = [w > h ? half * (w / h) : half, w > h ? half : half * (h / w)];
    this.clear();

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.useProgram(this.shadow);
    gl.bindVertexArray(this.vaos[2]);
    const lift = clamp(Math.abs(pitch) / 0.9, 0, 1);
    gl.uniform4f(this.spot(this.shadow, "uBox"), (10 - x) / ax, (-92 - 14 * lift - y) / ay, 128 / ax, lerp(24, 34, lift) / ay);
    gl.uniform1f(this.spot(this.shadow, "uDark"), lerp(0.3, 0.16, lift) * clamp(2 - zoom));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    this.paint({ turn, at: [-x, -y, -far], lens: [far / ax, far / ay], near: far - 260, far: far + 260, dots: Math.min(w, h) / room * zoom });
  }

  /** Draws the camera's picture with the hat in it. `head` is where the head is, in mm, or nothing if there is none. */
  wear(video: HTMLVideoElement, head: Worn | undefined, light: { gain: number[]; from: number }) {
    const { gl, canvas } = this;
    const mirror = (this.mirror ??= new Mirror(gl));
    // The camera's picture fills the canvas; what does not fit is cut off evenly.
    const [vw, vh, w, h] = [video.videoWidth, video.videoHeight, canvas.width, canvas.height];
    const fit = Math.max(w / vw, h / vh);
    const [cx, cy] = [(vw * fit) / w, (vh * fit) / h];
    this.clear();
    mirror.picture(video, cx, cy);
    if (!head) return;
    const lens: [number, number] = [(FOCUS * cx * vh) / vw, FOCUS * cy];
    const shot = { lens, near: 60, far: 3000 };
    mirror.shade(this.view({ ...shot, turn: head.head, at: head.headAt }));
    const from = this.lights[0].from;
    this.lights[0].from = unit([light.from, WINDOW.from[1], WINDOW.from[2]]);
    this.paint({ ...shot, turn: head.turn, at: head.at, dots: (lens[1] * h) / 2 / -head.at[2], gain: light.gain, ball: head.ball });
    this.lights[0].from = from;
  }

  private clear() {
    const { gl, canvas } = this;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  /** From a place turned and moved in front of the viewer, who looks down -z, to the screen. */
  private view({ turn, at, lens, near, far }: Shot) {
    const [d1, d2] = [(far + near) / (far - near), (-2 * far * near) / (far - near)];
    const view = new Float32Array(16);
    for (let k = 0; k < 4; k++) {
      const [X, Y, Z] = k < 3 ? [turn[0][k], turn[1][k], turn[2][k]] : at;
      view.set([X * lens[0], Y * lens[1], -Z * d1 + (k < 3 ? 0 : d2), -Z], k * 4);
    }
    return view;
  }

  private paint({ dots, gain = [1, 1, 1], ball, ...shot }: Shot & { dots: number; gain?: number[]; ball?: Float32Array }) {
    const { gl } = this;
    const M = shot.turn;
    // The turn can also make the hat larger, which must not touch directions.
    const size = Math.hypot(M[0][0], M[1][0], M[2][0]);
    const back = (v: Vec) => [0, 1, 2].map((k) => (M[0][k] * v[0] + M[1][k] * v[1] + M[2][k] * v[2]) / size) as Vec;
    const view = this.view(shot);
    const sets = [0, 1, 2, 3].map(() => new Float32Array(16));
    this.lights.forEach(({ band, from, color }, n) => {
      patterns(back(from)).forEach((v, k) => {
        const c = band[BAND[k]] * v;
        if (n === 0) sets[0][k] += c;
        else for (let rgb = 0; rgb < 3; rgb++) sets[1 + rgb][k] += c * color[rgb] * gain[rgb];
      });
    });
    const eye = back(shot.at.map((v) => -v / size) as Vec);
    const key = back(this.lights[0].from);
    const fill = back(unit([0.2, 0.7, 0.5]));
    const set = (p: WebGLProgram) => {
      gl.useProgram(p);
      gl.uniformMatrix4fv(this.spot(p, "uView"), false, view);
      ["uKey", "uFillR", "uFillG", "uFillB"].forEach((name, n) => gl.uniform4fv(this.spot(p, name), sets[n]));
      gl.uniform3fv(this.spot(p, "uKeyColor"), WINDOW.color.map((c, k) => c * gain[k]));
      gl.uniform3fv(this.spot(p, "uEye"), eye);
      gl.uniform1f(this.spot(p, "uWorn"), ball ? 1 : 0);
      if (ball) gl.uniformMatrix4fv(this.spot(p, "uHead"), false, ball);
      gl.uniform3fv(this.spot(p, "uKeyDir"), key);
      gl.uniform3fv(this.spot(p, "uFillDir"), fill);
    };
    if (ball) gl.enable(gl.BLEND);
    set(this.felt);
    gl.bindVertexArray(this.vaos[0]);
    gl.uniform1f(this.spot(this.felt, "uLayers"), 0);
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0, 1);
    set(this.thread);
    // Too small to tell apart, threads would only flicker.
    gl.uniform1f(this.spot(this.thread, "uNear"), clamp(dots * 0.17 - 1));
    gl.bindVertexArray(this.vaos[1]);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 9 * 6 * 6, this.threads);
    gl.useProgram(this.felt);
    gl.bindVertexArray(this.vaos[0]);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.uniform1f(this.spot(this.felt, "uLayers"), LAYERS);
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0, LAYERS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  destroy() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

/** Shells of loose fibre round the hat. */
const LAYERS = 8;
