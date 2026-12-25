"use client";

import { useEffect, useRef } from "react";
import HomeWaitlistForm from "./home-waitlist-form";
import s from "./home.module.css";

const COUNT = 35;
/** Far apart first, so an early scroll already has something close to show. */
const FIRST = [0, 34, 17, 8, 26, 4, 12, 21, 30];
const ORDER = [...FIRST, ...Array.from({ length: COUNT }, (_, i) => i).filter((i) => !FIRST.includes(i))];

const clamp = (x: number) => Math.min(Math.max(x, 0), 1);
const ramp = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The opening shot played backwards: the hat settles onto the bench, and the waitlist appears. */
export default function Closing() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const join = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const root = section.current!;
    const cv = canvas.current!;
    const cx = cv.getContext("2d")!;
    const sets: Record<string, HTMLImageElement[]> = {};
    let at = COUNT - 1;
    let goal = at;
    let run = 0;
    let queued = 0;
    let shown = "";
    let gone = false;

    const load = (kind: string) => {
      if (sets[kind]) return;
      sets[kind] = [];
      for (const i of ORDER) {
        const img = new Image();
        img.onload = () => {
          if (gone) return;
          sets[kind][i] = img;
          shown = "";
          draw();
        };
        img.src = `/home/closing/${kind}/${String(i).padStart(2, "0")}.webp`;
      }
    };

    const near = (kind: string, i: number) => {
      for (let d = 0; d < COUNT; d++) {
        const img = sets[kind][i - d] ?? sets[kind][i + d];
        if (img) return img;
      }
    };

    const draw = () => {
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (!w) return;
      const wide = w >= h;
      const kind = wide ? "desktop" : "iphone";
      load(kind);
      const key = [at.toFixed(2), w, h].join();
      if (key === shown) return;
      const i = Math.floor(at);
      const t = ramp(at - i, 0.3, 0.7);
      const a = near(kind, i);
      // Only true neighbours are blended; while pictures are still arriving, the hat would show double.
      const b = sets[kind][i] && sets[kind][i + 1];
      if (!a) return;
      shown = key;
      const W = Math.min(Math.round(w * Math.min(devicePixelRatio || 1, 2)), 1920);
      const H = Math.round((W * h) / w);
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      const put = (img: HTMLImageElement, alpha: number) => {
        const k = Math.max(W / img.width, H / img.height);
        cx.globalAlpha = alpha;
        cx.drawImage(
          img,
          (W - img.width * k) * (wide ? 0.62 : 0.5),
          (H - img.height * k) * (wide ? 0.5 : 0.82),
          img.width * k,
          img.height * k,
        );
      };
      put(a, 1);
      if (b && t > 0.02) put(b, t);
      cx.globalAlpha = 1;
    };

    const step = () => {
      const d = goal - at;
      at = Math.abs(d) < 0.02 ? goal : at + d * 0.2;
      draw();
      run = at === goal ? 0 : requestAnimationFrame(step);
    };

    const update = () => {
      queued = 0;
      const box = root.getBoundingClientRect();
      if (box.top > window.innerHeight * 2.5) return;
      const travel = box.height - cv.clientHeight;
      const p = calm.matches ? 1 : clamp(-box.top / Math.max(travel, 1));
      // Always rests on a whole frame, so the hat is never seen double.
      goal = Math.round((1 - ramp(p, 0.02, 0.8)) * (COUNT - 1));
      run ||= requestAnimationFrame(step);
      const f = ramp(p, 0.74, 0.95);
      root.style.setProperty("--join", String(f));
      root.style.setProperty("--blend", String(1 - ramp(p, 0.05, 0.3)));
      root.dataset.closing = f > 0.5 && box.top < window.innerHeight / 2 ? "dark" : "light";
      join.current!.toggleAttribute("data-off", f < 0.02);
    };
    const ask = () => {
      queued ||= requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    calm.addEventListener("change", ask);
    return () => {
      gone = true;
      cancelAnimationFrame(run);
      cancelAnimationFrame(queued);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
      calm.removeEventListener("change", ask);
    };
  }, []);

  return (
    <section ref={section} id="closing" className={s.closing}>
      <div>
        <canvas ref={canvas} role="img" aria-label="The hat settles back onto the sauna bench" />
        <div ref={join} className={s.join} data-off="">
          <h2>Made for modern rituals.</h2>
          <p>The Sauna Hat, £45.</p>
          <HomeWaitlistForm id="closing-email" />
        </div>
      </div>
    </section>
  );
}
