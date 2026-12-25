import { readHat } from "./hat-model";

/** Unfolds the hat's shape away from the page, so a swipe is never held up by it. */
self.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
  const model = readHat(data);
  const { shape, light, index, threads, threadLight } = model;
  self.postMessage(model, { transfer: [shape, light, index, threads, threadLight].map((a) => a.buffer) });
};
