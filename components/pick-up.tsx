"use client";

import { useEffect, useRef, useState } from "react";
import type { HatView, Pose } from "@/lib/hat-view";
import { clamp, lerp, onScroll } from "@/lib/scroll";
import TryOn from "./try-on";
import s from "./pick-up.module.css";

/** The sides worth a closer look. The first is the whole hat, which turns as the page passes. */
const VIEWS: { name: string; text: string; pose: Pose }[] = [
  { name: "Whole", text: "Drag to turn it.", pose: { yaw: 0, pitch: 0.12, zoom: 1, x: 0, y: -8 } },
  { name: "Brim", text: "Folded under and stitched all the way round.", pose: { yaw: 1, pitch: 0.34, zoom: 2.7, x: 0, y: -52 } },
  { name: "Thread", text: "Embroidered in thread matched to the wool.", pose: { yaw: 0, pitch: 0.1, zoom: 5.2, x: 0, y: -44 } },
  { name: "Inside", text: "57 cm round, 7 cm below the crown.", pose: { yaw: -0.35, pitch: -0.74, zoom: 0.98, x: 0, y: -4 } },
];
const KEYS = ["yaw", "pitch", "zoom", "x", "y"] as const;
/** Millimetres across the picture's shorter side. */
const ROOM = 272;
const TURN = Math.PI * 2;

export default function PickUp() {
  const stage = useRef<HTMLDivElement>(null);
  const show = useRef<(view: number) => void>(() => {});
  const [view, setView] = useState(0);

  useEffect(() => {
    const box = stage.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const gone = new AbortController();
    const { signal } = gone;

    let hat: HatView | undefined;
    let canvas: HTMLCanvasElement | undefined;
    let loading = false;
    let onScreen = false;
    let raf = 0;
    let last = 0;
    /** Picture dots per CSS pixel, lowered when the phone cannot keep up. */
    let dots = 1;
    let slow = 0;
    let stale = true;

    const pose: Pose = { ...VIEWS[0].pose };
    const goal: Pose = { ...pose };
    const speed: Pose = { yaw: 0, pitch: 0, zoom: 0, x: 0, y: 0 };
    /** Someone has taken hold of it, so it no longer follows the page. */
    let held = false;
    /** The finger or mouse on it. An upright swipe never turns the hat, so a finger has to move across first. */
    let finger: { id: number; x: number; y: number; at: number; holds: boolean } | undefined;

    const frame = (now: number) => {
      raf = 0;
      if (!hat || !canvas) return;
      const late = now - last;
      last = now;
      // Frames that keep coming late mean fewer dots, never a stutter. A phone saving power draws 30 a second by choice.
      slow = clamp(slow + (late > 40 && late < 200 ? 1 : -0.5), 0, 12);
      if (slow === 12 && dots > 1) {
        dots = Math.max(1, dots * 0.75);
        slow = 0;
        size();
      }
      let left = clamp(late / 1000, 0.001, 0.05);
      let busy = false;
      while (left > 0) {
        const dt = Math.min(left, 0.008);
        left -= dt;
        for (const k of KEYS) {
          const w = finger?.holds ? 34 : k === "zoom" ? 5.2 : 5.6;
          speed[k] += (w * w * (goal[k] - pose[k]) - 2 * w * speed[k]) * dt;
          pose[k] += speed[k] * dt;
        }
      }
      for (const k of KEYS) {
        const fine = k === "x" || k === "y" ? 0.02 : 0.0004;
        if (Math.abs(goal[k] - pose[k]) > fine || Math.abs(speed[k]) > fine * 4) busy = true;
      }
      hat.draw(pose, ROOM);
      box.dataset.live = "";
      stale = false;
      if (busy) run();
    };
    const run = () => {
      if (raf || !hat || !onScreen || document.hidden) return;
      const now = performance.now();
      if (now - last > 100) last = now - 16;
      raf = requestAnimationFrame(frame);
    };

    const size = () => {
      if (!canvas) return;
      const w = Math.round(box.clientWidth * dots);
      const h = Math.round(box.clientHeight * dots);
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      stale = true;
    };

    const follow = () => {
      if (held || reduced.matches) return;
      const { top, height } = box.getBoundingClientRect();
      const vh = window.innerHeight;
      const t = clamp((vh - top) / (vh + height));
      goal.yaw = lerp(0.95, -0.95, t);
      goal.pitch = lerp(-0.12, 0.36, t);
      if (onScreen && hat) run();
    };

    show.current = (n) => {
      held = true;
      Object.assign(goal, VIEWS[n].pose);
      // The short way round, however often it has been turned.
      goal.yaw += TURN * Math.round((pose.yaw - goal.yaw) / TURN);
      if (reduced.matches) {
        Object.assign(pose, goal);
        for (const k of KEYS) speed[k] = 0;
      }
      run();
    };

    const down = (e: PointerEvent) => {
      if (!hat || finger || e.button) return;
      finger = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, holds: false };
      if (e.pointerType === "mouse") box.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== finger?.id) return;
      if (!finger.holds) {
        const [dx, dy] = [Math.abs(e.clientX - finger.x), Math.abs(e.clientY - finger.y)];
        if (Math.max(dx, dy) < 4 || (e.pointerType !== "mouse" && dx < dy)) return;
        finger.holds = held = true;
        Object.assign(goal, pose);
      }
      box.dataset.held = "";
      // The wool stays under the finger: its surface moves as far as the finger does.
      const mm = ROOM / Math.min(box.clientWidth, box.clientHeight) / pose.zoom;
      goal.yaw += ((e.clientX - finger.x) * mm) / 95;
      goal.pitch = clamp(goal.pitch + ((e.clientY - finger.y) * mm) / 95, -1.35, 1.35);
      Object.assign(finger, { x: e.clientX, y: e.clientY, at: e.timeStamp });
      run();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== finger?.id) return;
      // Let go while turning, and it turns on a little.
      if (finger.holds && e.type === "pointerup" && e.timeStamp - finger.at < 80 && !reduced.matches) goal.yaw = pose.yaw + clamp(speed.yaw, -14, 14) * 0.2;
      finger = undefined;
      delete box.dataset.held;
      run();
    };

    const drop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      hat?.destroy();
      hat = undefined;
      canvas?.remove();
      canvas = undefined;
      delete box.dataset.live;
    };
    const load = async () => {
      if (hat || loading) return;
      loading = true;
      try {
        const { fetchHat, HatView } = await import("@/lib/hat-view");
        const parts = await fetchHat();
        if (signal.aborted) return;
        canvas = document.createElement("canvas");
        dots = Math.min(devicePixelRatio, 3, Math.sqrt(2.4e6 / (box.clientWidth * box.clientHeight)));
        size();
        const made = await HatView.start(canvas, parts);
        if (signal.aborted) return made.destroy();
        hat = made;
        canvas.addEventListener("webglcontextlost", drop, { once: true });
        box.append(canvas);
        // It appears as the page would have it by now, without swinging there.
        follow();
        Object.assign(pose, goal);
        run();
      } catch (e) {
        // The still picture stays.
        if (!signal.aborted) console.warn("The live hat could not start.", e);
        drop();
      } finally {
        loading = false;
      }
    };

    const near = new IntersectionObserver(([e]) => e.isIntersecting && void load(), { rootMargin: "200%" });
    const seen = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      follow();
      if (onScreen) run();
    });
    const sizes = new ResizeObserver(() => {
      size();
      if (!stale || !hat) return;
      // A canvas is emptied by its new size, so it is drawn again before anyone sees that.
      cancelAnimationFrame(raf);
      frame(performance.now());
    });
    near.observe(box);
    seen.observe(box);
    sizes.observe(box);
    const off = onScroll(follow);
    box.addEventListener("pointerdown", down, { signal });
    for (const type of ["pointermove", "pointerup", "pointercancel"] as const)
      window.addEventListener(type, type === "pointermove" ? move : up, { signal });
    document.addEventListener("visibilitychange", run, { signal });
    return () => {
      gone.abort();
      near.disconnect();
      seen.disconnect();
      sizes.disconnect();
      off();
      drop();
    };
  }, []);

  return (
    <section id="pick-up" className={s.section}>
      <div className={s.words}>
        <h2>Pick it up.</h2>
        <p>Drawn live from the hat’s own pattern.</p>
      </div>
      <div ref={stage} className={s.stage} role="img" aria-label="The hat, which you can turn to see from every side">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/hat/still.webp" alt="" loading="lazy" width={1180} height={1180} />
      </div>
      <div className={s.controls}>
        <div className={s.views} role="group" aria-label="Look closer">
          {VIEWS.map(({ name }, n) => (
            <button
              key={name}
              type="button"
              aria-pressed={n === view}
              onClick={() => {
                setView(n);
                show.current(n);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <p className={s.text} aria-live="polite">
          {VIEWS[view].text}
        </p>
        <TryOn />
      </div>
    </section>
  );
}
