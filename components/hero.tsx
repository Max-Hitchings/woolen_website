"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import styles from "./hero.module.css";

const frames = "/images/bxc2-r02";
const last = 36;

function ease(value: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

export default function Hero() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const product = useRef<HTMLDivElement>(null);
  const poster = useRef<HTMLImageElement>(null);
  const turn = useRef<HTMLCanvasElement>(null);
  const macro = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = section.current!;
    const viewport = stage.current!;
    const hat = product.current!;
    const canvas = turn.current!;
    const context = canvas.getContext("2d");
    if (!context) return;
    const ctx = context;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const loaded = new Map<number, HTMLImageElement>();
    const pending = new Set(Array.from({ length: last }, (_, i) => i + 1));
    let running = 0;
    let requested = 0;
    let displayed = 0;
    let raf = 0;
    let disposed = false;

    function schedule() {
      if (!raf && !disposed && motion.matches) raf = requestAnimationFrame(render);
    }

    // Fetch the angles closest to the visitor's scroll position first.
    function loadFrames() {
      while (pending.size && running < 3 && motion.matches && !disposed) {
        const index = [...pending].reduce((a, b) =>
          Math.abs(a - requested) <= Math.abs(b - requested) ? a : b
        );
        if (Math.abs(index - requested) > 7) return;
        pending.delete(index);
        running++;
        const image = new window.Image();
        image.src = `${frames}/${index}.webp`;
        image.decode().then(() => {
          if (disposed) return;
          loaded.set(index, image);
          schedule();
        }).catch(() => {
          // An unavailable angle leaves the nearest decoded view on screen.
        }).finally(() => {
          running--;
          loadFrames();
        });
      }
    }

    function showFrame() {
      let closest = 0;
      for (const i of loaded.keys()) {
        if (Math.abs(i - requested) < Math.abs(closest - requested)) closest = i;
      }
      if (closest === displayed) return;
      const image = loaded.get(closest);
      if (image) {
        if (canvas.width !== image.width) {
          canvas.width = image.width;
          canvas.height = image.height;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0);
      }
      displayed = closest;
      canvas.hidden = !closest;
      poster.current!.hidden = !!closest;
    }

    function render() {
      raf = 0;
      const { top, height } = root.getBoundingClientRect();
      const { clientWidth: w, clientHeight: h } = viewport;
      if (top < -height || top > h) return;
      const p = Math.max(0, Math.min(1, -top / (height - h || 1)));
      const lift = ease(p, 0, .37);
      const zoom = ease(p, .62, .93);
      const wide = w / h >= 1.12;
      const pop = Math.sin(lift * Math.PI);
      const initial = hat.offsetWidth;
      if (!initial) return;
      const floating = Math.min(w * (wide ? .61 : .99), h * (wide ? 1.12 : .76));
      const close = Math.min(w * (wide ? 2.8 : 4.8), h * (wide ? 3.1 : 2.6));
      const width = initial * (1 - lift) + floating * (lift + .1 * pop - zoom) + close * zoom;
      // The embroidered baseline is just over a fifth of a frame width below centre.
      const x = (wide ? .17 * w * (1 - zoom) : 0) - initial * .282;
      const y = -initial * .114 - (wide ? 0 : h * .10);
      const offsetY = y * lift - h * .075 * pop - (.226 * close + (wide ? h * .14 : 0)) * zoom;
      const angle = 7 * lift - 9 * ease(p, .39, .76) + 2 * zoom;
      hat.style.transform = `translate3d(${x * lift}px,${offsetY}px,0) rotate(${angle}deg) scale(${width / initial})`;

      requested = Math.round(18 * (ease(p, .025, .38) + ease(p, .4, .72)));
      if (p > 0) {
        loadFrames();
        // Keep only the nearby angles decoded, especially on small devices.
        for (const i of loaded.keys()) {
          if (Math.abs(i - requested) > 10 && i !== displayed) {
            loaded.delete(i);
            pending.add(i);
          }
        }
      }
      if (p > .28 && !macro.current!.dataset.load) macro.current!.dataset.load = "true";
      showFrame();
      root.style.setProperty("--bench", String(1 - ease(p, .05, .41)));
      root.style.setProperty("--contact", String(1 - ease(p, 0, .16)));
      root.style.setProperty("--intro", String(1 - ease(p, .04, .2)));
      root.style.setProperty("--button", String(1 - ease(p, .13, .23)));
      root.style.setProperty("--felt", String(ease(p, .24, .36) - ease(p, .49, .61)));
      root.style.setProperty("--logo", String(ease(p, .79, .92)));
      macro.current!.style.opacity = displayed === last ? String(ease(p, .72, .79)) : "0";
    }

    function setup() {
      if (motion.matches) {
        root.dataset.motion = "true";
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule);
        schedule();
      } else {
        stop();
        root.removeAttribute("data-motion");
        root.removeAttribute("style");
        hat.removeAttribute("style");
        macro.current!.style.opacity = "0";
        requested = 0;
        showFrame();
      }
    }

    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    }

    motion.addEventListener("change", setup);
    setup();
    return () => {
      disposed = true;
      stop();
      motion.removeEventListener("change", setup);
    };
  }, []);

  return (
    <section ref={section} className="group relative data-[motion]:h-[260svh]">
      <div ref={stage} className="sticky top-0 h-[100svh] overflow-hidden bg-cream">
        <div className={styles.scene}>
          <div className="absolute inset-0 opacity-[var(--bench,1)]">
            <Image src="/images/sauna-bench.webp" alt="" fill unoptimized priority />
            <div className={styles.shadow} />
          </div>
          <div ref={product} className={styles.hat} role="img" aria-label="Woolen merino felt sauna hat with a turned, lockstitched brim and tonal satin embroidery">
            <Image ref={poster} src={`${frames}/0.webp`} alt="" fill unoptimized priority />
            <canvas ref={turn} hidden className="absolute inset-0 w-full h-full" />
            <div ref={macro} className={styles.detail} />
          </div>
        </div>

        <div className={`${styles.intro} absolute inset-x-0 bottom-0 px-6 pb-[84px] pt-10 pointer-events-none opacity-[var(--intro,1)]`}>
          <h1 className="font-serif font-light text-[32px] leading-[1.15] text-off-white mb-3 -tracking-[0.01em]">
            Made for<br />modern rituals
          </h1>
          <p className="text-sm font-light text-off-white/75 leading-relaxed mb-6 max-w-[300px]">
            Protect your hair, skin and health. Extend every session.
          </p>
        </div>

        <div className={`${styles.caption} hidden group-data-[motion]:block`}>
          <div className="opacity-[var(--felt,0)]">
            <p className="text-[11px] uppercase tracking-[0.18em] text-warm-brown">The material</p>
            <h2 className="mt-2 font-serif text-[clamp(23px,5vw,32px)] [@media(min-aspect-ratio:112/100)]:text-[clamp(19px,3vw,32px)]">100% merino wool felt</h2>
          </div>
          <div className="opacity-[var(--logo,0)]">
            <p className="text-[11px] uppercase tracking-[0.18em] text-warm-brown">The detail</p>
            <h2 className="mt-2 font-serif text-[clamp(23px,5vw,32px)] [@media(min-aspect-ratio:112/100)]:text-[clamp(19px,3vw,32px)]">Tonal satin embroidery</h2>
          </div>
        </div>

        <a href="#waitlist" className="absolute bottom-8 left-6 inline-flex items-center gap-2 border border-sand/80 text-off-white rounded-[3px] px-8 py-3.5 font-sans text-[13px] font-medium tracking-[0.12em] uppercase hover:bg-sand/20"
          style={{ color: "color-mix(in srgb, var(--off-white) calc(var(--button, 1) * 100%), var(--charcoal))" }}>
          Join the waitlist <span aria-hidden="true">&rarr;</span>
        </a>
      </div>
    </section>
  );
}
