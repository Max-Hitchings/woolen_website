import { decoder } from "./film-decoder";

/**
 * One .film file: a header, the deflated motion data, then one H.264 sample per
 * frame. It is read as it arrives and picks up where it left off after a
 * dropped connection.
 */
export type Header = {
  w: number;
  h: number;
  codec: string;
  desc: string;
  gop: number;
  /** Number every frame has in the full-size film. */
  k: number[];
  /** Grid of the hat's motion, of the room's motion, size of the hat outline and of the background. */
  gw: number;
  gh: number;
  rw: number;
  rh: number;
  mw: number;
  mh: number;
  bw: number;
  bh: number;
  /** The first frames, with their crisp contact shadow, have outlines this many times finer. */
  fine: number;
  scale: number;
  /** Frames that still show the room. */
  room: number;
  /** Byte length of the motion data. */
  side: number;
  /** Shot time (0..2) of every frame. */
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

export type Motion = {
  hat: Int8Array<ArrayBuffer>;
  room: Int8Array<ArrayBuffer>;
  masks: Uint8Array<ArrayBuffer>;
  backs: Uint8Array<ArrayBuffer>;
  inner: Int8Array<ArrayBuffer>;
  innerMasks: Uint8Array<ArrayBuffer>;
};

/** Where frame f starts in the outlines. */
export const cell = (h: Header, f: number) => h.mw * h.mh * (f + Math.min(f, h.fine) * (h.scale * h.scale - 1));

/** Tries left to a server that says no, or before any film has begun. */
const TRIES = 5;

/** The line coming back cuts the wait short, all but a moment, so one that comes and goes sets off no rush of requests. */
const sleep = (ms: number) =>
  new Promise<void>((done) => {
    const back = () => {
      clearTimeout(timer);
      setTimeout(done, 500);
    };
    const timer = setTimeout(() => {
      window.removeEventListener("online", back);
      done();
    }, ms);
    window.addEventListener("online", back, { once: true });
  });

/** Safari's engine can leave a read waiting for good once its connection has died, so a long silence counts as a dead line. */
const heard = <T>(coming: Promise<T>) =>
  new Promise<T>((done, fail) => {
    const timer = setTimeout(() => fail(new Error("film stalled")), 20000);
    coming.then(done, fail).finally(() => clearTimeout(timer));
  });

export class Reel {
  head?: Header;
  motion?: Motion;
  samples: Uint8Array<ArrayBuffer>[] = [];
  /** Called whenever more of the film has arrived. */
  readonly heard = new Set<() => void>();
  /** Settles once everything has arrived; rejects when it never will. */
  readonly done: Promise<void>;

  private static all = new Map<string, Reel>();
  /** Whether any film has begun to arrive, so that only the line can be in the way of the rest. */
  private static begun = false;
  /** Every film is fetched once, however many canvases show it. */
  static of(url: string, after?: Reel) {
    let reel = Reel.all.get(url);
    if (!reel) {
      Reel.all.set(url, (reel = new Reel(url, after)));
      reel.done.catch(() => Reel.all.delete(url));
    }
    return reel;
  }

  private constructor(
    private url: string,
    /** The film that goes first, so that the two do not share the line. */
    after?: Reel,
  ) {
    this.done = after ? after.done.catch(() => {}).then(() => this.load()) : this.load();
  }

  /**
   * The file's bytes in order, resumed where they stopped. Once a film has begun, a
   * dead line is waited out, however long; only a server that says no ends it.
   */
  private async *bytes(): AsyncGenerator<Uint8Array<ArrayBuffer>, never> {
    let have = 0;
    for (let tries = 0, noes = 0; ; ) {
      let no = !Reel.begun;
      const stop = new AbortController();
      let reader: ReadableStreamDefaultReader<Uint8Array<ArrayBuffer>> | undefined;
      try {
        const early = have ? undefined : window.__films?.[this.url];
        if (early) delete window.__films![this.url];
        // Chromium keeps a compressed film that ended early as if it were whole, and would answer from that.
        const rest: RequestInit = have ? { cache: "no-store", headers: { Range: `bytes=${have}-` } } : {};
        const res = await heard(early ?? fetch(this.url, { ...rest, signal: stop.signal }));
        no ||= !res.ok;
        // A network's sign-in page can come in place of the film.
        if (!res.ok || !res.body || res.headers.get("content-type")?.includes("html")) throw new Error(`film ${res.status}`);
        // A server that ignores the range starts again from the top.
        let skip = res.status === 206 ? 0 : have;
        reader = res.body.getReader();
        for (;;) {
          const { done, value } = await heard(reader.read());
          // Nobody reads on after the last frame, so an end met here came too early.
          if (done) throw new Error("film ended early");
          const part = skip ? value.subarray(Math.min(skip, value.length)) : value;
          skip -= value.length - part.length;
          have += part.length;
          if (!part.length) continue;
          Reel.begun = true;
          tries = noes = 0;
          yield part;
        }
      } catch (e) {
        // The early request can only be stopped through its reader.
        stop.abort();
        reader?.cancel().catch(() => {});
        if (no && ++noes > TRIES) throw e;
        await sleep(500 * 2 ** Math.min(tries++, 4));
      }
    }
  }

  private async load() {
    const source = this.bytes();
    let buf = new Uint8Array(1 << 19);
    let have = 0;
    let pos = 0;
    const need = async (n: number) => {
      while (have - pos < n) {
        const { value } = await source.next();
        if (have + value.length > buf.length) {
          const next = new Uint8Array(Math.max(buf.length, have - pos + value.length + (1 << 18)));
          next.set(buf.subarray(pos, have));
          have -= pos;
          pos = 0;
          buf = next;
        }
        buf.set(value, have);
        have += value.length;
      }
      pos += n;
      return buf.slice(pos - n, pos);
    };
    const size = new DataView((await need(8)).buffer).getUint32(4, true);
    const head: Header = JSON.parse(new TextDecoder().decode(await need(size)));
    const side = await need(head.side);
    void decoder()
      .unpack(head, side)
      .then((m) => {
        this.motion = m;
        this.heard.forEach((f) => f());
      });
    this.head = head;
    for (let i = 0; i < head.s.length; i++) {
      this.samples[i] = await need(head.s[i]);
      this.heard.forEach((f) => f());
    }
  }

  /** The two frames around full-size frame x, and how far between them it is. */
  at(x: number) {
    const k = this.head!.k;
    let lo = 0;
    let hi = k.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (k[m] <= x) lo = m;
      else hi = m;
    }
    const t = Math.min(Math.max((x - k[lo]) / (k[hi] - k[lo]), 0), 1);
    // This close to a frame, only that frame is needed.
    if (t < 0.002) return { i: lo, t: 0 };
    if (t > 0.998) return { i: hi, t: 0 };
    return { i: lo, t };
  }
}
