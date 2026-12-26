import { decoder } from "./film-decoder";
import { cell, Reel, type Film, type Header, type Motion } from "./film-reel";

/**
 * The sharp films, in one file for every group of frames that decodes on its
 * own (render/scripts/split.py). What the reader looks at is fetched first,
 * wherever in the shot that is, and the rest from there outwards. Where a group
 * is missing the quick film simply stays.
 */

/** Times a file may come back wrong before it is left out. */
const TRIES = 6;
/** Milliseconds without a new place to go to that count as resting there. */
const REST = 120;

/** One file, needed between two positions in the shot: the frames just before its first and just after its last. */
type Part = {
  url: string;
  after: number;
  before: number;
  take: (data: Uint8Array<ArrayBuffer>) => Promise<void> | void;
  wrong: number;
  stop?: AbortController;
};

export class SharpReel implements Film {
  head?: Header & { /** Byte length of the motion data of every group. */ sides: number[] };
  motion?: Motion;
  /** A frame is here once its motion is too. */
  samples: Uint8Array<ArrayBuffer>[] = [];
  at = Reel.prototype.at;
  /** Files still to come: the header, and after it the groups. */
  left: Part[];

  private static all = new Map<string, SharpReel>();
  /** Every film is fetched once, however many canvases show it. `start` and `end` are its place in the shot. */
  static of(folder: string, start: number, end: number) {
    let reel = SharpReel.all.get(folder);
    if (!reel) SharpReel.all.set(folder, (reel = new SharpReel(folder, start, end)));
    return reel;
  }

  private constructor(
    private folder: string,
    private start: number,
    private end: number,
  ) {
    this.left = [this.part("head", start || -1, end + 1, (data) => this.open(data))];
  }

  private part(name: string | number, after: number, before: number, take: Part["take"]): Part {
    return { url: `${this.folder}/${name}.film`, after, before, take, wrong: 0 };
  }

  private open(data: Uint8Array<ArrayBuffer>) {
    const h: NonNullable<SharpReel["head"]> = JSON.parse(new TextDecoder().decode(data));
    const { k, gop } = h;
    this.motion = {
      hat: new Int8Array(h.gw * h.gh * 2 * k.length),
      room: new Int8Array(h.rw * h.rh * 2 * h.room),
      masks: new Uint8Array(cell(h, h.room)),
      backs: new Uint8Array(h.bw * h.bh * 3 * h.room),
      inner: new Int8Array(h.gw * h.gh * 2 * h.is.length),
      innerMasks: new Uint8Array(h.is.length && h.mw * h.mh * (h.is.length + 1)),
    };
    this.head = h;
    this.left = h.sides.map((_, g) => {
      const [first, next] = [g * gop, (g + 1) * gop];
      // The second film begins on the last frame of the first, which is drawn from there.
      const after = g ? this.start + k[first - 1] : this.start || -1;
      const part = this.part(g, after, next < k.length ? this.start + k[next] : this.end + 1, async (data) => {
        await this.add(first, h.sides[g], data);
        this.left = this.left.filter((p) => p !== part);
      });
      return part;
    });
  }

  /** Puts a group's motion and samples where they belong in the film. */
  private async add(first: number, side: number, data: Uint8Array<ArrayBuffer>) {
    const h = this.head!;
    const to = this.motion!;
    const s = h.s.slice(first, first + h.gop);
    if (data.length !== s.reduce((sum, n) => sum + n, side)) throw new Error("not the film");
    const inner = Math.max(first - h.i0, 0);
    const m = await decoder().unpack(
      {
        ...h,
        s,
        room: Math.min(Math.max(h.room - first, 0), s.length),
        fine: Math.max(h.fine - first, 0),
        is: h.is.slice(inner, Math.max(first + s.length - h.i0, 0)),
      },
      data.slice(0, side),
    );
    const put = (all: Int8Array | Uint8Array, some: Int8Array | Uint8Array, at: number) => some.length && all.set(some, at);
    put(to.hat, m.hat, h.gw * h.gh * 2 * first);
    put(to.room, m.room, h.rw * h.rh * 2 * first);
    put(to.masks, m.masks, cell(h, first));
    put(to.backs, m.backs, h.bw * h.bh * 3 * first);
    put(to.inner, m.inner, h.gw * h.gh * 2 * inner);
    put(to.innerMasks, m.innerMasks, h.mw * h.mh * inner);
    s.forEach((n, i) => (this.samples[first + i] = data.slice(side, (side += n))));
  }
}

/** The films on screen, the frame drawn, the one the reader has scrolled to, since when, and which part may be fetched. */
let films: SharpReel[] = [];
let shown = 0;
let goal = 0;
let since = 0;
let reach = 0;
let headersOnly = true;

const busy = new Set<Part>();
/** The pause after a failure, which grows until something arrives again. */
let pause = 0;
let paused = 0;

const holds = (p: Part) => p.after < goal && goal < p.before;
/** Frames from a stretch of the shot; those behind it count double. */
const far = (p: Part, from: number, to: number) => Math.max(p.after - to, 2 * (from - p.before), -1);
/** What the picture is about to pass comes first, in that order. A file that came back wrong lets others go first. */
const turn = (p: Part) => far(p, Math.min(shown, goal), Math.max(shown, goal)) + 16 * p.wrong;

/**
 * Call with every picture drawn, and never for a film nobody has seen: it is most of the page's weight.
 * What was seen goes on arriving when it is off screen. False when the sharp picture for this place will never come.
 */
export function look(reels: SharpReel[], x: number, target: number, until: number, early: boolean) {
  if (target !== goal) since = performance.now();
  [shown, goal, headersOnly] = [x, target, early];
  // The closing shows only the start of what the opening does, and must not cut the rest short.
  if (!reels.every((f) => films.includes(f))) [films, reach] = [reels, 0];
  reach = Math.max(reach, until);
  pull();
  return !films.some((f) => f.left.some((p) => holds(p) && p.wrong >= TRIES));
}

function pull() {
  if (paused) return;
  const left = films
    .flatMap((f) => (headersOnly && f.head ? [] : f.left))
    .filter((p) => p.after < reach && p.wrong < TRIES)
    .sort((p, q) => turn(p) - turn(q));
  // Nothing new shares the line with what the reader rests on, and what was for elsewhere makes way.
  // Otherwise two go together.
  const here = performance.now() - since > REST ? left.filter((p) => holds(p) && !p.wrong) : [];
  if (here.length) busy.forEach((p) => far(p, goal, goal) > 32 && p.stop!.abort());
  for (const p of here.length ? here : left.slice(0, 2)) if (busy.size < 3 && !busy.has(p)) void load(p);
}

async function load(p: Part) {
  busy.add(p);
  const stop = (p.stop = new AbortController());
  // A read can hang for good once its connection has died.
  const timer = setTimeout(() => stop.abort(), 60000);
  let came = false;
  try {
    // What came back wrong, half a file or a network's sign-in page, may have been kept by the browser.
    const res = await fetch(p.url, { signal: stop.signal, cache: p.wrong ? "reload" : "default" });
    const data = new Uint8Array(await res.arrayBuffer());
    came = true;
    await p.take(data);
    pause = 0;
  } catch {
    if (came) p.wrong++;
    if (!stop.signal.aborted && !paused) {
      pause = Math.min(pause * 2 || 500, 4000);
      paused = window.setTimeout(() => {
        paused = 0;
        pull();
      }, pause);
    }
  }
  clearTimeout(timer);
  busy.delete(p);
  pull();
}
