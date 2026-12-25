/**
 * The hat's real shape, ready for the graphics chip. `render/scripts/live_hat.py` stores a quarter of it, in
 * hundredths of a millimetre, together with how much light every spot receives from each side.
 * Axes: x to the viewer's right, y up, z towards the viewer. Units: mm.
 */
type Head = {
  rows: number;
  quarter: number;
  light: number;
  girth: number;
  satin: number;
  stitches: number;
  scale: number[];
};

export type HatModel = {
  /** Interleaved floats: position 3, normal 3, uv 2, crown 1, glow 1, press 2. */
  shape: Float32Array;
  /** 16 light coefficients per vertex. */
  light: Int8Array;
  index: Uint32Array;
  /** Per thread: start 3, end 3, up 3, shade 1, radius 1, rise 1. */
  threads: Float32Array;
  threadLight: Int8Array;
  threadCount: number;
  scale: number[];
};

export const FLOATS = 12;
/** One repeat of the wool, in mm. */
const TILE = 40;
/** Which light coefficients change sign when the hat is mirrored left to right, and front to back. */
const FLIP_X = [1, 1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1, 1, -1, 1, -1];
const FLIP_Z = [1, 1, -1, 1, 1, -1, 1, -1, 1, 1, -1, 1, -1, 1, -1, 1];

/** Pressed wool is never quite even. Moves a point along its normal by up to half a millimetre. */
const uneven = (x: number, y: number, z: number) =>
  0.22 * Math.sin(x * 0.047 + 1.3 + 0.9 * Math.sin(z * 0.031)) * Math.sin(y * 0.058 + z * 0.037) +
  0.16 * Math.sin(x * 0.11 - z * 0.09 + 0.7) * Math.sin(y * 0.13 + x * 0.05 + 2);

export function readHat(file: ArrayBuffer): HatModel {
  const headSize = new DataView(file).getUint16(0, true);
  const head: Head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 2, headSize)));
  const { rows, quarter: Q, light: QL, scale } = head;
  let at = 2 + headSize;
  const take = <T>(Kind: { new (b: ArrayBuffer, o: number, n: number): T; BYTES_PER_ELEMENT: number }, n: number) => {
    const part = new Kind(file, at, n);
    at += n * Kind.BYTES_PER_ELEMENT;
    return part;
  };
  const count = head.satin + head.stitches;
  const corner = take(Int16Array, rows * (Q + 1) * 3);
  const ends = take(Int16Array, count * 6);
  const ups = take(Int8Array, count * 3);
  const shades = take(Uint8Array, count);
  const threadRows = take(Uint8Array, count);
  const seen = take(Int8Array, rows * (QL + 1) * 16);
  const glows = take(Uint8Array, rows * (QL + 1));

  // The last column repeats the first, so the wool can wrap round.
  const C = 4 * Q;
  const W = C + 1;
  const fold = (c: number, n: number) => {
    const k = ((c % (4 * n)) + 4 * n) % (4 * n);
    return { q: k % (2 * n) <= n ? k % (2 * n) : 2 * n - (k % (2 * n)), x: k > 2 * n ? -1 : 1, z: k > n && k < 3 * n ? -1 : 1 };
  };
  const point = new Float32Array(rows * W * 3);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < W; c++) {
      const { q, x, z } = fold(c, Q);
      const from = (r * (Q + 1) + q) * 3;
      const to = (r * W + c) * 3;
      point[to] = (corner[from] * x) / 200;
      point[to + 1] = corner[from + 1] / 200;
      point[to + 2] = (corner[from + 2] * z) / 200;
    }

  const normalAt = (r: number, c: number): [number, number, number] => {
    if (r < 2) return [0, 1, 0];
    if (r > rows - 3) return [0, -1, 0];
    const p = (row: number, col: number, k: number) => point[(row * W + (((col % C) + C) % C)) * 3 + k];
    const u = [0, 1, 2].map((k) => p(r, c + 1, k) - p(r, c - 1, k));
    const v = [0, 1, 2].map((k) => p(r + 1, c, k) - p(r - 1, c, k));
    const n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  };

  /** Light and glow are stored for fewer columns than the shape. */
  const lightAt = (r: number, col: number, out: Int8Array, to: number) => {
    const { q, x, z } = fold(Math.round(col), Q);
    const s = (q / Q) * QL;
    const lo = Math.min(Math.floor(s), QL - 1);
    const f = s - lo;
    const a = r * (QL + 1) + lo;
    for (let k = 0; k < 16; k++)
      out[to + k] = (seen[a * 16 + k] * (1 - f) + seen[(a + 1) * 16 + k] * f) * (x < 0 ? FLIP_X[k] : 1) * (z < 0 ? FLIP_Z[k] : 1);
    return (glows[a] * (1 - f) + glows[a + 1] * f) / 255;
  };

  // The row the wordmark stands on, to place the hollow it presses into the wool.
  let foot = 0;
  while (point[(foot * W) * 3 + 1] > -42) foot++;
  const along = new Float32Array(W);
  for (let c = 1; c < W; c++) {
    const a = (foot * W + c) * 3;
    along[c] = along[c - 1] + Math.hypot(point[a] - point[a - 3], point[a + 1] - point[a - 2], point[a + 2] - point[a - 1]);
  }

  const shape = new Float32Array(rows * W * FLOATS);
  const light = new Int8Array(rows * W * 16);
  const down = new Float32Array(rows);
  for (let r = 1; r < rows; r++) {
    const [a, b] = [r * W * 3, (r - 1) * W * 3];
    down[r] = down[r - 1] + Math.hypot(point[a] - point[b], point[a + 1] - point[b + 1], point[a + 2] - point[b + 2]);
  }
  const level = (r: number) => point[r * W * 3 + 1];
  const base = down[foot] - ((-42 - level(foot)) / (level(foot - 1) - level(foot))) * (down[foot] - down[foot - 1]);
  const repeats = Math.round(head.girth / TILE);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      const [x, y, z] = point.subarray(i * 3, i * 3 + 3);
      const n = normalAt(r, c);
      const d = uneven(x, y, z);
      const glow = lightAt(r, c, light, i * 16);
      const flat = y > 18 ? Math.min(Math.max((Math.abs(n[1]) - 0.62) / 0.2, 0), 1) : 0;
      shape.set(
        [
          x + n[0] * d, y + n[1] * d, z + n[2] * d,
          ...n,
          (c / C) * repeats, down[r] / TILE,
          flat, glow,
          c <= C / 2 ? along[c] : along[c] - along[C], r < foot + 12 ? base - down[r] : -99,
        ],
        i * FLOATS,
      );
    }

  const index = new Uint32Array((rows - 1) * C * 6);
  let k = 0;
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < C; c++) {
      const a = r * W + c;
      index.set([a, a + W, a + 1, a + 1, a + W, a + W + 1], k);
      k += 6;
    }

  const threads = new Float32Array(count * FLOATS);
  const threadLight = new Int8Array(count * 16);
  for (let t = 0; t < count; t++) {
    const e = Array.from(ends.subarray(t * 6, t * 6 + 6), (v) => v / 200);
    const up = Array.from(ups.subarray(t * 3, t * 3 + 3), (v) => v / 127);
    const d = uneven((e[0] + e[3]) / 2, (e[1] + e[4]) / 2, (e[2] + e[5]) / 2);
    const satin = t < head.satin;
    for (let j = 0; j < 6; j++) e[j] += up[j % 3] * d;
    threads.set([...e, ...up, shades[t] / 128, satin ? 0.108 : 0.22, satin ? 0.2 : 0.14], t * FLOATS);
    // Columns are evenly spaced, so a thread's column follows from the points of its row.
    const r = Math.round(threadRows[t] / 2);
    const [x, z] = [(e[0] + e[3]) / 2, (e[2] + e[5]) / 2];
    let best = 0;
    let near = Infinity;
    for (let c = 0; c < C; c++) {
      const p = (r * W + c) * 3;
      const away = (point[p] - x) ** 2 + (point[p + 2] - z) ** 2;
      if (away < near) [near, best] = [away, c];
    }
    lightAt(r, best, threadLight, t * 16);
  }
  return { shape, light, index, threads, threadLight, threadCount: count, scale };
}
