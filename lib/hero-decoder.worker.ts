/**
 * Decodes the hero film off the main thread. Copying a decoded frame out takes
 * several milliseconds, which would otherwise drop frames on a fast scroll.
 */
export type ToDecoder =
  | { type: "config"; config: VideoDecoderConfig }
  | { type: "decode"; id: number; key: boolean; want: boolean; data: Uint8Array<ArrayBuffer> }
  | { type: "recycle"; buf: Uint8Array<ArrayBuffer> }
  | { type: "flush" };

export type FromDecoder =
  | { type: "frame"; id: number; buf: Uint8Array<ArrayBuffer>; planes: PlaneLayout[]; nv12: boolean; full: boolean }
  | { type: "skip"; id: number }
  | { type: "error"; message: string; fatal?: boolean };

const post = (m: FromDecoder, move: Transferable[] = []) =>
  (self as unknown as { postMessage(m: FromDecoder, t: Transferable[]): void }).postMessage(m, move);

let config: VideoDecoderConfig;
let decoder: VideoDecoder | undefined;
const unwanted = new Set<number>();
const pool: Uint8Array<ArrayBuffer>[] = [];

async function output(f: VideoFrame) {
  const id = Math.round(f.timestamp / 1000);
  try {
    if (unwanted.delete(id)) return post({ type: "skip", id });
    if (f.format !== "NV12" && f.format !== "I420")
      return post({ type: "error", message: `format ${f.format}`, fatal: true });
    const size = f.allocationSize();
    let buf = pool.pop();
    if (!buf || buf.length !== size) buf = new Uint8Array(size);
    const planes = await f.copyTo(buf);
    post({ type: "frame", id, buf, planes, nv12: f.format === "NV12", full: !!f.colorSpace.fullRange }, [buf.buffer]);
  } catch (e) {
    post({ type: "error", message: (e as Error).message });
  } finally {
    f.close();
  }
}

self.onmessage = ({ data: m }: MessageEvent<ToDecoder>) => {
  if (m.type === "config") config = m.config;
  else if (m.type === "recycle") {
    if (pool.length < 6) pool.push(m.buf);
  } else if (m.type === "flush") {
    if (decoder?.state === "configured") decoder.flush().catch(() => {});
  } else {
    if (!decoder || decoder.state === "closed") {
      if (!m.key) return;
      unwanted.clear();
      // iOS reclaims decoders in the background; the page asks again and a new one starts here.
      decoder = new VideoDecoder({
        output: (f) => void output(f),
        error: (e) => post({ type: "error", message: e.message }),
      });
      decoder.configure(config);
    }
    if (!m.want) unwanted.add(m.id);
    decoder.decode(new EncodedVideoChunk({ type: m.key ? "key" : "delta", timestamp: m.id * 1000, data: m.data }));
  }
};
