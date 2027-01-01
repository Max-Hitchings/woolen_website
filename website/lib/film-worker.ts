import type { Header } from "./film-reel";

export type ToDecoder =
  | { type: "unpack"; id: number; head: Header; side: Uint8Array<ArrayBuffer> }
  | { type: "open"; feed: number; config: VideoDecoderConfig }
  | { type: "decode"; feed: number; id: number; key: boolean; want: boolean; data: Uint8Array<ArrayBuffer> }
  | { type: "flush"; feed: number }
  | { type: "close"; feed: number }
  | { type: "recycle"; buf: Uint8Array<ArrayBuffer> };

/** A decoded frame: its raw planes or, where a phone will not give those up, a finished picture. */
export type Picture =
  | { buf: Uint8Array<ArrayBuffer>; nv12: boolean; full: boolean; planes: PlaneLayout[] }
  | { bmp: ImageBitmap };

export type FromDecoder =
  | { type: "motion"; id: number; raw: ArrayBuffer }
  | { type: "picture"; feed: number; id: number; pic: Picture }
  | { type: "skip"; feed: number; id: number }
  | { type: "error"; feed: number; message: string };

/**
 * Decodes the films and unpacks their motion data off the main thread. Copying
 * a decoded frame out takes several milliseconds, which would otherwise drop
 * frames while the reader scrolls.
 *
 * The page turns this function into the worker's source, so the worker starts
 * without another request. It can use nothing from outside itself.
 */
export function work() {
  type Feed = { config: VideoDecoderConfig; decoder?: VideoDecoder; unwanted: Set<number>; canvas?: OffscreenCanvas };

  const post = (m: FromDecoder, move: Transferable[] = []) =>
    (self as unknown as { postMessage(m: FromDecoder, t: Transferable[]): void }).postMessage(m, move);

  const feeds = new Map<number, Feed>();
  const pool: Uint8Array<ArrayBuffer>[] = [];
  let copies = true;

  /** Inflate the motion data and undo its row deltas. */
  async function unpack(id: number, h: Header, side: Uint8Array<ArrayBuffer>) {
    const stream = new Blob([side]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const raw = new Uint8Array(await new Response(stream).arrayBuffer());
    let at = 0;
    const rows = (size: number, width: number, step: number) => {
      for (const end = at + size; at < end; at += width) for (let i = at + step; i < at + width; i++) raw[i] += raw[i - step];
    };
    rows(h.gw * h.gh * 2 * h.s.length, h.gw * 2, 2);
    rows(h.rw * h.rh * 2 * h.room, h.rw * 2, 2);
    for (let f = 0; f < h.room; f++) {
      const z = f < h.fine ? h.scale : 1;
      rows(h.mw * h.mh * z * z, h.mw * z, 1);
    }
    rows(h.bw * h.bh * 3 * h.room, h.bw * 3, 3);
    rows(h.gw * h.gh * 2 * h.is.length, h.gw * 2, 2);
    rows(raw.length - at, h.mw, 1);
    post({ type: "motion", id, raw: raw.buffer }, [raw.buffer]);
  }

  /**
   * Android hands out frames that only point into the video hardware: they cannot
   * be copied, and may be drawn just once and in order. So draw each on arrival.
   */
  function draw(feed: Feed, f: VideoFrame): ImageBitmap {
    const { codedWidth, codedHeight } = feed.config;
    const canvas = (feed.canvas ??= new OffscreenCanvas(codedWidth!, codedHeight!));
    canvas.getContext("2d", { alpha: false })!.drawImage(f, 0, 0, canvas.width, canvas.height);
    return canvas.transferToImageBitmap();
  }

  async function output(n: number, feed: Feed, f: VideoFrame) {
    const id = Math.round(f.timestamp / 1000);
    try {
      if (feed.unwanted.delete(id)) return post({ type: "skip", feed: n, id });
      if (copies && (f.format === "NV12" || f.format === "I420")) {
        const size = f.allocationSize();
        const spare = pool.findIndex((b) => b.length === size);
        const buf = spare < 0 ? new Uint8Array(size) : pool.splice(spare, 1)[0];
        try {
          const planes = await f.copyTo(buf);
          const pic = { buf, planes, nv12: f.format === "NV12", full: !!f.colorSpace.fullRange };
          return post({ type: "picture", feed: n, id, pic }, [buf.buffer]);
        } catch {
          copies = false;
        }
      }
      const bmp = draw(feed, f);
      post({ type: "picture", feed: n, id, pic: { bmp } }, [bmp]);
    } catch (e) {
      post({ type: "error", feed: n, message: (e as Error).message });
    } finally {
      f.close();
    }
  }

  self.onmessage = ({ data: m }: MessageEvent<ToDecoder>) => {
    if (m.type === "unpack") return void unpack(m.id, m.head, m.side);
    if (m.type === "recycle") {
      if (pool.length < 8) pool.push(m.buf);
      return;
    }
    if (m.type === "open") return void feeds.set(m.feed, { config: m.config, unwanted: new Set() });
    const feed = feeds.get(m.feed);
    if (!feed) return;
    if (m.type === "close") {
      if (feed.decoder && feed.decoder.state !== "closed") feed.decoder.close();
      feeds.delete(m.feed);
    } else if (m.type === "flush") {
      if (feed.decoder?.state === "configured") feed.decoder.flush().catch(() => {});
    } else {
      if (!feed.decoder || feed.decoder.state === "closed") {
        if (!m.key) return post({ type: "skip", feed: m.feed, id: m.id });
        feed.unwanted.clear();
        // iOS reclaims decoders in the background; the page asks again and a new one starts here.
        feed.decoder = new VideoDecoder({
          output: (f) => void output(m.feed, feed, f),
          error: (e) => {
            // The page asks again, and then gets whatever decoder there is.
            delete feed.config.hardwareAcceleration;
            post({ type: "error", feed: m.feed, message: e.message });
          },
        });
        feed.decoder.configure(feed.config);
      }
      if (!m.want) feed.unwanted.add(m.id);
      feed.decoder.decode(
        new EncodedVideoChunk({ type: m.key ? "key" : "delta", timestamp: m.id * 1000, data: m.data }),
      );
    }
  };
}
