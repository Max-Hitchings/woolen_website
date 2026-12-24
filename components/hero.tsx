"use client";

import { useEffect, useRef, useState } from "react";
import { canPlayFilm, HeroFilm } from "@/lib/hero-film";

const ALT =
  "Woolen merino wool sauna hat resting on a wooden sauna bench in warm, low light";

/** Captions are timed in shot time (0..1), so they always match what is on screen. */
const CAPTIONS = [
  { from: 0.3, to: 0.43, text: "100% merino wool felt, five millimetres thick." },
  { from: 0.47, to: 0.62, text: "The brim is folded under and stitched all the way round." },
  { from: 0.9, to: 2, text: "Embroidered in thread matched to the wool." },
];

/**
 * Safari on iPhone colours the areas behind the Dynamic Island and the toolbar
 * from the fixed element at each edge of the screen, but reads each element only
 * once. A new strip per colour step keeps those areas in step with the film.
 */
class Strips {
  private now: Partial<Record<"top" | "bottom", { el: HTMLElement; c: number[] }>> = {};
  set(side: "top" | "bottom", c?: number[]) {
    const was = this.now[side];
    if (c && was && was.c.every((v, i) => Math.abs(v - c[i]) < 2)) return;
    if (!c && !was) return;
    delete this.now[side];
    if (c) {
      const el = document.createElement("div");
      el.className = "hero-strip";
      el.style[side] = "0";
      el.style.backgroundColor = `rgb(${c.join(" ")})`;
      document.body.append(el);
      this.now[side] = { el, c };
    }
    was?.el.remove();
  }
  clear() {
    this.set("top");
    this.set("bottom");
  }
}

/** Wide screens get their own film; everything portrait gets the iPhone one. */
/** Named after their content, so a cached page never meets a film it cannot read. */
const FILMS = { phone: "/hero/iphone-3b3d502d.film", wide: "/hero/desktop-63588318.film" };
const WIDE = "(min-aspect-ratio: 1/1)";

const ramp = (x: number, a: number, b: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

export default function Hero() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const intro = useRef<HTMLDivElement>(null);
  const captions = useRef<(HTMLParagraphElement | null)[]>([]);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const wide = matchMedia(WIDE);
    const roomy = matchMedia(`${WIDE} and (min-height: 600px)`);
    const phone = matchMedia("(hover: none) and (max-aspect-ratio: 1/1)");
    const strips = new Strips();
    let film: HeroFilm | undefined;
    let raf = 0;
    let last = 0;
    let onScreen = false;
    let shown = -1;

    const paint = (u: number, live: boolean) => {
      const key = Math.round(u * 5000) + (live ? 0.5 : 0);
      if (key === shown) return;
      shown = key;
      const out = ramp(u, 0.03, 0.115);
      // On wide screens the copy rises a little with the push-in, clear of the brim's seam.
      copy.current!.style.transform = roomy.matches ? `translate3d(0, ${-ramp(u, 0.74, 0.92) * 12}svh, 0)` : "";
      const el = intro.current!;
      el.style.opacity = String(1 - out);
      el.style.transform = `translate3d(0, ${-out * 18}px, 0)`;
      el.style.visibility = out === 1 ? "hidden" : "visible";
      CAPTIONS.forEach((c, i) => {
        const p = captions.current[i]!;
        const inn = ramp(u, c.from, c.from + 0.035);
        const off = ramp(u, c.to - 0.03, c.to);
        p.style.opacity = String(inn * (1 - off));
        p.style.transform = `translate3d(0, ${(1 - inn) * 14 - off * 10}px, 0)`;
        p.style.visibility = inn * (1 - off) === 0 ? "hidden" : "visible";
      });
      if (film) {
        const { top, end, light } = film.edges();
        stage.current!.dataset.tone = light ? "light" : "dark";
        section.current!.style.setProperty("--edge-top", `rgb(${top.join(" ")})`);
        section.current!.style.setProperty("--edge-end", `rgb(${end.join(" ")})`);
      }
    };

    const nav = () => {
      const box = section.current!.getBoundingClientRect();
      const over = box.bottom > 72;
      if (!film) stage.current!.dataset.tone = over ? "dark" : "light";
      if (film?.live && phone.matches) {
        const { top, end } = film.edges();
        strips.set("top", over ? top : undefined);
        strips.set("bottom", box.bottom > window.innerHeight ? end : undefined);
      } else strips.clear();
      const tone = over ? stage.current!.dataset.tone : undefined;
      if (root.dataset.hero === tone) return;
      if (tone) root.dataset.hero = tone;
      else delete root.dataset.hero;
    };

    const progress = () => {
      const box = section.current!.getBoundingClientRect();
      const travel = box.height - stage.current!.offsetHeight;
      return travel > 0 ? Math.min(Math.max(-box.top / travel, 0), 1) : 0;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (film) {
        film.tick(progress(), dt);
        if (film.live) {
          canvas.current!.style.opacity = "1";
          paint(film.u, true);
        }
      }
      nav();
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const fallBack = () => {
      stop();
      film?.destroy();
      film = undefined;
      section.current!.style.removeProperty("--edge-top");
      section.current!.style.removeProperty("--edge-end");
      setStill(true);
      paint(0, false);
      nav();
    };

    const start = () => {
      film?.destroy();
      film = undefined;
      shown = -1;
      canvas.current!.style.opacity = "0";
      paint(0, false);
      if (reduced.matches || !canPlayFilm()) return fallBack();
      setStill(false);
      film = new HeroFilm(canvas.current!, wide.matches ? FILMS.wide : FILMS.phone, fallBack);
      void film.load();
      if (onScreen && !raf) raf = requestAnimationFrame(frame);
    };

    const watch = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen && film && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      } else if (!onScreen && raf) {
        stop();
        nav();
        film?.rest();
      }
    });
    watch.observe(section.current!);
    start();
    reduced.addEventListener("change", start);
    wide.addEventListener("change", start);
    window.addEventListener("scroll", nav, { passive: true });

    return () => {
      stop();
      watch.disconnect();
      reduced.removeEventListener("change", start);
      wide.removeEventListener("change", start);
      window.removeEventListener("scroll", nav);
      film?.destroy();
      strips.clear();
      delete root.dataset.hero;
    };
  }, []);

  return (
    <section
      ref={section}
      className="hero-track relative w-full"
      data-still={still || undefined}
    >
      <div
        ref={stage}
        data-tone="dark"
        className="group sticky top-0 h-lvh w-full overflow-hidden"
      >
        <picture>
          <source media={WIDE} srcSet="/hero/desktop.avif" type="image/avif" />
          <source media={WIDE} srcSet="/hero/desktop.jpg" />
          <source srcSet="/hero/iphone.avif" type="image/avif" />
          {/* The still and the film share one framing, so they must be fitted identically. */}
          <img
            src="/hero/iphone.jpg"
            alt={ALT}
            fetchPriority="high"
            decoding="sync"
            className="hero-picture"
          />
        </picture>
        <canvas ref={canvas} aria-hidden="true" className="hero-picture opacity-0" />
        <div className="hero-fade" />

        {/* Copy is laid out in the small viewport, so Safari's toolbar never moves it. */}
        <div className="absolute inset-x-0 top-0 z-10 h-svh px-6 pb-7 wide:px-[min(7vw,max(1.5rem,12vw-4.5rem))] wide:pb-[max(0.5rem,14vh-3rem)]">
          <div ref={copy} className="relative flex h-full flex-col justify-end wide:max-w-[38vw] wide:justify-center">
            <div className="grid items-end wide:items-center">
              <div ref={intro} className="[grid-area:1/1]">
                <h1 className="font-serif text-[clamp(42px,6.6vw,68px)] font-light leading-[1.04] tracking-[-0.015em] text-off-white wide:text-[clamp(36px,min(5.6vw,12.5vh),150px)]">
                  Made for
                  <br />
                  modern rituals
                </h1>
                <p className="mt-3.5 text-[clamp(15px,2vw,20px)] font-light leading-relaxed text-off-white/85 wide:mt-[max(min(1.5rem,3.5vh),1.7vw)] wide:text-[clamp(16px,1.18vw,30px)]">
                  <span className="inline-block">Protect your hair, skin and health.</span>{" "}
                  <span className="inline-block">Extend every session.</span>
                </p>
              </div>
              {CAPTIONS.map((c, i) => (
                <p
                  key={c.text}
                  ref={(el) => {
                    captions.current[i] = el;
                  }}
                  className="invisible max-w-[12em] font-serif lining-nums text-[clamp(27px,3.9vw,40px)] font-normal leading-[1.18] text-charcoal opacity-0 [grid-area:1/1] wide:max-w-[9.5em] wide:text-[clamp(28px,2.7vw,72px)]"
                >
                  {c.text}
                </p>
              ))}
            </div>
            <a
              href="#waitlist"
              className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[3px] bg-off-white px-8 text-[13px] font-medium uppercase tracking-[0.12em] text-charcoal transition-colors duration-300 hover:bg-cream group-data-[tone=light]:bg-charcoal group-data-[tone=light]:text-off-white sm:w-auto sm:self-start wide:mt-[max(min(2.25rem,5vh),2.5vw)] wide:min-h-[max(52px,3.5vw)] wide:px-[max(2rem,2.2vw)] wide:text-[clamp(13px,0.9vw,22px)]"
            >
              Join the waitlist
              <span aria-hidden="true">&rarr;</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
