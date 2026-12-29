import { work, type FromDecoder, type Picture, type ToDecoder } from "./film-worker";
import { isAndroid } from "./scroll";
import { cell, type Header, type Motion } from "./film-reel";

export type { Picture };

/** The page's side of the decoding worker. One worker serves every film. */
class Decoder {
  private worker = new Worker(URL.createObjectURL(new Blob([`(${work})()`], { type: "text/javascript" })));
  private feeds = new Map<number, Feed>();
  private unpacking = new Map<number, (raw: ArrayBuffer) => void>();
  private count = 0;

  constructor() {
    this.worker.onmessage = ({ data: m }: MessageEvent<FromDecoder>) => {
      if (m.type === "motion") {
        this.unpacking.get(m.id)?.(m.raw);
        this.unpacking.delete(m.id);
        return;
      }
      const feed = this.feeds.get(m.feed);
      if (feed) feed.receive(m);
      else if (m.type === "picture") this.recycle(m.pic);
    };
  }

  tell(m: ToDecoder, move: Transferable[] = []) {
    this.worker.postMessage(m, move);
  }

  recycle(p: Picture) {
    if ("bmp" in p) p.bmp.close();
    else this.tell({ type: "recycle", buf: p.buf }, [p.buf.buffer]);
  }

  async unpack(head: Header, side: Uint8Array<ArrayBuffer>): Promise<Motion> {
    const id = ++this.count;
    const raw = await new Promise<ArrayBuffer>((done) => {
      this.unpacking.set(id, done);
      this.tell({ type: "unpack", id, head, side }, [side.buffer]);
    });
    const { gw, gh, rw, rh, bw, bh, room, s, is } = head;
    let at = 0;
    const next = (size: number) => (at += size) - size;
    const signed = (n: number) => new Int8Array(raw, next(n), n);
    const plain = (n: number) => new Uint8Array(raw, next(n), n);
    return {
      hat: signed(gw * gh * 2 * s.length),
      room: signed(rw * rh * 2 * room),
      masks: plain(cell(head, room)),
      backs: plain(bw * bh * 3 * room),
      inner: signed(gw * gh * 2 * is.length),
      innerMasks: plain(raw.byteLength - at),
    };
  }

  open(feed: Feed, h: Header) {
    const id = ++this.count;
    this.feeds.set(id, feed);
    this.tell({
      type: "open",
      feed: id,
      config: {
        codec: h.codec,
        codedWidth: h.w,
        codedHeight: h.h,
        description: Uint8Array.from(atob(h.desc), (c) => c.charCodeAt(0)),
        optimizeForLatency: true,
        // Video hardware on Android can hand back one picture for many frames, which draws the hat twice.
        ...(isAndroid() && { hardwareAcceleration: "prefer-software" as const }),
      },
    });
    return id;
  }

  close(id: number) {
    this.feeds.delete(id);
    this.tell({ type: "close", feed: id });
  }
}

let shared: Decoder | undefined;
export const decoder = () => (shared ??= new Decoder());

/** Sends one film's samples to be decoded and hands back the pictures by frame. */
export class Feed {
  private id: number;
  private tickets = new Map<number, number>();
  private ticket = 0;
  private lastFed = -2;
  private lastOut = 0;
  private failures = 0;

  constructor(
    private head: Header,
    private samples: Uint8Array<ArrayBuffer>[],
    private got: (frame: number, pic: Picture) => void,
    private failed: () => void,
  ) {
    this.id = decoder().open(this, head);
  }

  get busy() {
    return this.tickets.size;
  }

  waiting() {
    return new Set(this.tickets.values());
  }

  /** Decodes from what was fed last, or from the group's first frame, up to `to`; `want` says which to hand back. */
  fetch(first: number, to: number, want: (i: number) => boolean) {
    const key = first - (first % this.head.gop);
    const from = this.lastFed >= key && this.lastFed < first ? this.lastFed + 1 : key;
    for (let i = from; i <= to && this.samples[i] && this.failures <= 6; i++) {
      const id = ++this.ticket;
      if (!this.tickets.size) this.lastOut = performance.now();
      this.tickets.set(id, i);
      decoder().tell({
        type: "decode",
        feed: this.id,
        id,
        key: i % this.head.gop === 0,
        want: want(i),
        data: this.samples[i],
      });
      this.lastFed = i;
    }
  }

  /** A decoder that sits on its last frames needs a push. */
  nudge() {
    if (!this.tickets.size || performance.now() - this.lastOut < 250) return;
    this.lastOut = performance.now();
    this.lastFed = -2;
    decoder().tell({ type: "flush", feed: this.id });
  }

  receive(m: Extract<FromDecoder, { feed: number }>) {
    if (m.type === "error") {
      this.lastFed = -2;
      this.tickets.clear();
      if (++this.failures > 3) this.failed();
      return;
    }
    this.lastOut = performance.now();
    const i = this.tickets.get(m.id);
    this.tickets.delete(m.id);
    if (m.type === "skip") return;
    if (i === undefined) return decoder().recycle(m.pic);
    this.failures = 0;
    this.got(i, m.pic);
  }

  close() {
    decoder().close(this.id);
    this.tickets.clear();
  }
}
