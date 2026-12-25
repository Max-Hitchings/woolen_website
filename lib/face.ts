import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import type { Turn, Worn } from "./hat-view";
import { HEAD } from "./mirror";
import { clamp } from "./scroll";

/**
 * Finds the head in the camera's picture and says where the hat goes. Everything runs in the page: the engine and its
 * model are served from this site, and no picture leaves the device.
 */

/**
 * How the hat is worn, in the tracker's axes (mm): its middle, and how far it leans back. Low, the brim at the brows.
 * The tracker measures every face against an average one without hair, so the hat is drawn a little larger to go over it.
 */
const FIT = { at: [0, 94, -44], lean: -0.09, size: 1.08 };

/** The tracker stops for good if time ever seems to run backwards. */
let clock = 0;
let engine: Promise<FaceLandmarker> | undefined;

/** About 8 MB, once; the browser keeps it. */
export function loadFace() {
  engine ??= (async () => {
    const { FaceLandmarker } = await import("@mediapipe/tasks-vision");
    return FaceLandmarker.createFromOptions(
      { wasmLoaderPath: "/try/engine/vision_wasm_internal.js", wasmBinaryPath: "/try/engine/vision_wasm_internal.wasm" },
      {
        baseOptions: { modelAssetPath: "/try/face.task", delegate: "CPU" },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFacialTransformationMatrixes: true,
      },
    );
  })();
  // A failed download may be tried again.
  engine.catch(() => (engine = undefined));
  return engine;
}

const LEAN = [
  [1, 0, 0],
  [0, Math.cos(FIT.lean), -Math.sin(FIT.lean)],
  [0, Math.sin(FIT.lean), Math.cos(FIT.lean)],
].map((row) => row.map((v) => v * FIT.size));
/** From the hat to a head that is a ball of size 1, by columns. The hat never moves on the head, so it is always the same. */
const BALL = new Float32Array(16);
for (let k = 0; k < 3; k++) {
  for (let c = 0; c < 3; c++) BALL[c * 4 + k] = LEAN[k][c] / HEAD.size[k];
  BALL[12 + k] = (FIT.at[k] - HEAD.middle[k]) / HEAD.size[k];
}
BALL[15] = 1;

const times = (a: Turn, b: number[][]) => a.map((row) => [0, 1, 2].map((k) => row[0] * b[0][k] + row[1] * b[1][k] + row[2] * b[2][k])) as Turn;
const move = (a: Turn, v: number[], by: number[]) => a.map((row, k) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2] + by[k]);

export class Face {
  private kept?: number[];
  private lost = 0;
  private small = document.createElement("canvas");
  private count = 0;
  light = { gain: [1, 1, 1], from: -0.62 };

  constructor(private finder: FaceLandmarker) {
    this.small.width = this.small.height = 16;
  }

  find(video: HTMLVideoElement): Worn | undefined {
    clock = Math.max(performance.now(), clock + 1);
    const { facialTransformationMatrixes: found, faceLandmarks } = this.finder.detectForVideo(video, clock);
    if (!found?.length) {
      // A blink of the tracker should not make the hat blink.
      if (++this.lost > 6) this.kept = undefined;
      return this.kept && this.place(this.kept);
    }
    this.lost = 0;
    const next = Array.from(found[0].data);
    const was = this.kept;
    if (was) {
      // Still heads are held still, moving ones are followed at once.
      const moved = Math.hypot(...[12, 13, 14].map((k) => next[k] - was[k])) / 0.5 + Math.hypot(...[0, 1, 2, 4, 5, 6].map((k) => next[k] - was[k])) / 0.05;
      const follow = clamp(moved, 0.25, 1);
      for (let k = 0; k < 16; k++) next[k] = was[k] + (next[k] - was[k]) * follow;
    }
    this.kept = next;
    if (this.count++ % 8 === 0) this.look(video, faceLandmarks[0]);
    return this.place(next);
  }

  /** From the tracker's matrix (cm, by columns) to a mirrored head and hat in mm. */
  private place(m: number[]): Worn {
    const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v));
    const x = unit([m[0], m[1], m[2]]);
    const raw = [m[4], m[5], m[6]];
    const dot = raw[0] * x[0] + raw[1] * x[1] + raw[2] * x[2];
    const y = unit(raw.map((v, k) => v - dot * x[k]));
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    // The picture is a mirror, but the wordmark should still read, so the head is mirrored and the hat is only turned.
    const head: Turn = [[x[0], -y[0], -z[0]], [-x[1], y[1], z[1]], [-x[2], y[2], z[2]]];
    const headAt = [-m[12] * 10, m[13] * 10, m[14] * 10];
    return { head, headAt, turn: times(head, LEAN), at: move(head, FIT.at, headAt), ball: BALL };
  }

  /** How bright and warm the room is, and which side of the face the light falls on. */
  private look(video: HTMLVideoElement, face: { x: number; y: number }[]) {
    const pen = this.small.getContext("2d", { willReadFrequently: true })!;
    const read = (x: number, y: number, w: number, h: number) => {
      pen.drawImage(video, x, y, w, h, 0, 0, 16, 16);
      return pen.getImageData(0, 0, 16, 16).data;
    };
    const [vw, vh] = [video.videoWidth, video.videoHeight];
    const all = read(0, 0, vw, vh);
    const sum = [0, 0, 0];
    const bright: number[] = [];
    for (let k = 0; k < all.length; k += 4) {
      for (let c = 0; c < 3; c++) sum[c] += all[k + c] / 255 / 256;
      bright.push((all[k] * 0.3 + all[k + 1] * 0.59 + all[k + 2] * 0.11) / 255);
    }
    bright.sort((a, b) => a - b);
    const level = clamp(0.2 + bright[180] * 1.15, 0.35, 1.1);
    const mean = (sum[0] + sum[1] + sum[2]) / 3 || 1;
    const gain = sum.map((v) => level * clamp(1 + (v / mean - 1) * 0.4, 0.85, 1.15));
    // Both halves are the same skin, so what differs between them is the light.
    const [xs, ys] = [face.map((p) => p.x), face.map((p) => p.y)];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const near = read(x0 * vw, y0 * vh, (x1 - x0) * vw, (y1 - y0) * vh);
    let [left, right] = [1, 1];
    for (let k = 0; k < near.length; k += 4) {
      if ((k / 4) % 16 < 8) left += near[k + 1];
      else right += near[k + 1];
    }
    // The picture is mirrored: its left is the camera's right.
    const from = clamp(((left - right) / (left + right)) * 4, -0.9, 0.9);
    const { light } = this;
    const step = this.count < 3 ? 1 : 0.2;
    light.from += (from - light.from) * step;
    light.gain = light.gain.map((v, k) => v + (gain[k] - v) * step);
  }
}
