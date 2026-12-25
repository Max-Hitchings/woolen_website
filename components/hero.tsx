"use client";

import { useEffect, useRef, useState } from "react";
import { canPlayFilm, HeroFilm } from "@/lib/hero-film";
import { hatAt } from "@/lib/return-path";
import JoinLink from "./join-link";
import s from "./home.module.css";

/**
 * The opening is one shot from two films. Shot time runs 0..1 through the hero
 * film and 1..2 through the return, which starts on the hero's last frame.
 */

/** Captions are timed in shot time, so they always match what is on screen. */
const CAPTIONS = [
  { from: 0.3, to: 0.43, text: "100% merino wool, five millimetres thick." },
  { from: 0.47, to: 0.62, text: "The brim is folded under and stitched all the way round." },
  { from: 0.9, to: 1.07, text: "Embroidered in thread matched to the wool." },
];

/** Degrees at the head and on the bench. Both warm up from room temperature. */
const HEAT = [
  { label: "At your head", to: 95 },
  { label: "On the bench", to: 77 },
];
const ROOM = 20;
const CREAM = [245, 240, 235];
const NIGHT = [27, 15, 8];

/**
 * Scroll in hundredths of a screen against shot time. The track is LENGTH long.
 * The temperatures stay up for 2.7 screens, more than a hard swipe on a phone
 * travels, so nobody can carry past them without stopping there.
 */
const MAP = [[0, 0], [470, 1], [530, 1.5], [545, 1.6], [815, 1.84], [839, 1.86], [877, 2]];
const LENGTH = 890;
/** Shot time of the picture that stands for the return where no film plays. */
const RETURN_STILL = 1.845;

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

/** Named after their content, so a cached page never meets a film it cannot read. */
const FILMS = {
  phone: ["/hero/iphone-3b3d502d.film", "/hero/return-iphone-2c3e75c8.film"],
  wide: ["/hero/desktop-63588318.film", "/hero/return-desktop-0bf927b4.film"],
};
/** Wide screens get their own films; everything portrait gets the iPhone ones. */
const WIDE = "(min-aspect-ratio: 1/1)";

const clamp = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const shotTime = (scroll: number) => {
  for (let i = 1; i < MAP.length; i++) {
    const [[x0, u0], [x1, u1]] = [MAP[i - 1], MAP[i]];
    if (scroll <= x1) return lerp(u0, u1, (scroll - x0) / (x1 - x0));
  }
  return 2;
};

const show = (el: HTMLElement, opacity: number, y = 0) => {
  el.style.opacity = String(opacity);
  el.style.visibility = opacity < 0.01 ? "hidden" : "visible";
  el.style.translate = `0 ${y}px`;
};

/** Lays out one stage for shot time `u`; `aim` is where the scroll has got to. Returns how dark the shade is. */
function dress(stage: HTMLElement, u: number, aim: number, light: boolean) {
  const part = (name: string) => stage.querySelector<HTMLElement>(`[data-part="${name}"]`);
  const wide = matchMedia(WIDE).matches;
  const v = clamp(u - 1);
  /** On phones the temperatures follow the scroll, so they never wait for a film that is late. */
  const seen = wide ? v : clamp(aim - 1);
  const gone = 1 - ramp(seen, 0.86, 0.885);
  const words = ramp(seen, 0.5, 0.6);
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  /** Height of the whole picture, which covers the stage. */
  const ih = Math.max(w / (wide ? 16 / 9 : 1206 / 2622), h);
  const { crown: crownAt, rest } = hatAt(v, wide);

  const intro = part("intro");
  if (intro) {
    const out = ramp(u, 0.03, 0.115);
    show(intro, 1 - out, -out * 18);
  }
  stage.querySelectorAll<HTMLElement>('[data-part="caption"]').forEach((el, i) => {
    const { from, to } = CAPTIONS[i];
    const inn = ramp(u, from, from + 0.035);
    const off = ramp(u, to - 0.03, to);
    show(el, inn * (1 - off) * (1 - words), (1 - inn) * 14 - off * 10);
  });
  stage.dataset.tone = light ? "light" : "dark";

  // On phones the picture slides up, first to keep the brim clear of its caption, then to frame the room.
  const py0 = w / h > 0.625 ? 60 : 82;
  const py1 = wide ? 50 : Math.min(50, ((rest.crown * ih - 100) / Math.max(ih - h, 1)) * 100);
  const py = wide
    ? 50
    : lerp(lerp(py0, Math.min(py0 + 18, 100), ramp(u, 0.3, 0.45)), py1, ramp(v, 0.08, 0.5));
  stage.style.setProperty("--py", `${py}%`);

  // The hat ends as large as the room above the words allows, a little above the middle of it.
  const heat = part("heat")!;
  const copy = part("copy")!;
  const cta = part("cta")!;
  // On wide screens the copy rises with the push-in, clear of the brim's seam.
  const rise = wide && h >= 600 ? 19 * ramp(u, 0.74, 0.92) * (1 - ramp(v, 0.1, 0.45)) : 0;
  copy.style.transform = rise ? `translateY(${-rise}svh)` : "";
  const crown = ((h - ih) * py) / 100 + crownAt * ih;
  const tall = (rest.brim - rest.crown) * ih;
  const foot =
    copy.offsetHeight - parseFloat(getComputedStyle(copy).paddingBottom) - cta.offsetHeight - heat.offsetHeight;
  const room = foot - 64;
  const zoom = wide ? 1.24 : clamp((room - 56) / tall, 1, 1.42);
  const hatX = wide ? (w - (ih * 16) / 9) * 0.62 + ((ih * 16) / 9) * 0.664 : w / 2;
  const grow = ramp(v, 0.34, 0.8);
  const goal = wide ? (h - tall * zoom) * 0.36 : 64 + (room - tall * zoom) * 0.46;
  const end = ((h - ih) * py1) / 100 + rest.crown * ih;
  const scale = 1 + (zoom - 1) * grow;
  // Never so far down that the picture's top edge comes into view.
  const dy = Math.min(clamp(goal - end, -end, Math.max(0, end * (zoom - 1))) * grow, crown * (scale - 1));
  // And the brim is lifted clear of its caption; the film's own cream shows below it.
  const lift = wide ? 0 : 30 * ramp(u, 0.4, 0.47) * (1 - ramp(u, 0.63, 0.72));
  const move = grow
    ? `translateY(${dy}px) scale(${scale})`
    : lift
      ? `translateY(${-lift}px)`
      : "none";
  stage.querySelectorAll<HTMLElement>(".hero-picture").forEach((el) => {
    el.style.transformOrigin = `${hatX}px ${crown}px`;
    el.style.transform = move;
  });
  stage.style.background = lift ? "#f0ece7" : "";

  show(heat, words * gone, (1 - words) * 14);
  // Both arrive together, the air at your head always ahead.
  const warm = ramp(seen, 0.52, 0.64);
  heat.querySelectorAll("b").forEach((el, i) => {
    const now = String(Math.round(lerp(ROOM, HEAT[i].to, warm)));
    if (el.textContent !== now) el.textContent = now;
  });
  const shade = ramp(seen, 0.42, 0.58) * gone;
  part("shade")!.style.opacity = String(shade);
  // The words can be up while a late film is still on its light part.
  cta.toggleAttribute("data-shaded", shade > 0.5);
  show(cta, Math.min(1 - ramp(v, 0.86, 0.9), 1 - ramp(aim - 1, 0.88, 0.95)));
  return shade;
}

function Heat() {
  return (
    <div data-part="heat" className={s.heat}>
      <h2>It is hotter where your head is.</h2>
      <dl>
        {HEAT.map(({ label, to }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <span className="sr-only">{to}°C</span>
              <b aria-hidden="true" className="font-light">{to}</b>
              <i aria-hidden="true">°C</i>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function Hero() {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const second = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLCanvasElement>(null);
  const next = useRef<HTMLCanvasElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const wide = matchMedia(WIDE);
    const phone = matchMedia("(hover: none) and (max-aspect-ratio: 1/1)");
    const strips = new Strips();
    let hero: HeroFilm | undefined;
    let back: HeroFilm | undefined;
    /** The film on screen. */
    let film: HeroFilm | undefined;
    let raf = 0;
    let last = 0;
    let aim = 0;
    let onScreen = false;
    let veiled = false;
    let edge: { top: number[]; end: number[] } | undefined;

    /** Everything that follows the scroll itself rather than the film. */
    const follow = () => {
      const box = track.current!.getBoundingClientRect();
      const travel = box.height - stage.current!.offsetHeight;
      if (hero) aim = shotTime(clamp(-box.top / Math.max(travel, 1)) * LENGTH);
      // The body slides over the end of the shot, so its seam waits for the picture to clear.
      track.current!.parentElement!.style.setProperty("--seam", String(hero ? ramp(aim, 1.945, 1.985) : 1));
      const over = box.bottom > 36;
      const tone = !over ? undefined : veiled || stage.current!.dataset.tone === "light" ? "light" : "dark";
      if (tone) root.dataset.hero = tone;
      else delete root.dataset.hero;
      track.current!.toggleAttribute("data-passed", !over || veiled);
      if (edge && phone.matches && !veiled) {
        // The body fades in over the last of the picture, and the lower strip with it.
        const vh = window.innerHeight;
        const covered = clamp((vh * 1.4 - box.bottom) / (vh * 0.4));
        strips.set("top", over ? edge.top : undefined);
        strips.set("bottom", covered < 1 ? edge.end.map((c, i) => Math.round(lerp(c, CREAM[i], covered))) : undefined);
      } else strips.clear();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      follow();
      if (!hero) return;
      // The last frame of one film is the first of the other, so the change cannot be seen.
      if (film !== back || !back) {
        hero.tick(Math.min(aim, 1), dt);
        back?.tick(1, dt);
        if (aim > 1 && hero.u > 0.9995 && back?.live) film = back;
      } else {
        back.tick(Math.max(aim, 1), dt);
        hero.tick(1, dt);
        if (aim < 1 && back.u < 1.002) film = hero;
      }
      if (!film?.live) return;
      const returning = film === back;
      first.current!.style.opacity = "1";
      next.current!.style.opacity = returning ? "1" : "0";
      const u = returning ? Math.max(film.u, 1) : film.u;
      const { top, end, light } = film.edges();
      // A scroll that outruns the return meets plain cream instead of a hat left behind.
      veiled = aim > 1.93 && u < 1.84;
      veil.current!.toggleAttribute("data-on", veiled);
      const shade = dress(stage.current!, u, aim, light);
      edge = { top, end: end.map((c, i) => Math.round(lerp(c, NIGHT[i], shade))) };
      track.current!.style.setProperty("--edge-top", `rgb(${edge.top.join(" ")})`);
      track.current!.style.setProperty("--edge-end", `rgb(${edge.end.join(" ")})`);
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const drop = () => {
      hero?.destroy();
      back?.destroy();
      hero = back = film = edge = undefined;
      veiled = false;
      veil.current!.removeAttribute("data-on");
      first.current!.style.opacity = next.current!.style.opacity = "0";
      track.current!.style.removeProperty("--edge-top");
      track.current!.style.removeProperty("--edge-end");
    };

    const layStills = () => {
      dress(stage.current!, 0, 0, false);
      dress(second.current!, RETURN_STILL, RETURN_STILL, false);
    };

    const fallBack = () => {
      stop();
      drop();
      // Both stages need their size before they can be laid out.
      track.current!.dataset.still = "true";
      setStill(true);
      layStills();
      follow();
    };

    const start = () => {
      drop();
      dress(stage.current!, 0, 0, false);
      if (reduced.matches || !canPlayFilm()) return fallBack();
      setStill(false);
      const [opening, ending] = wide.matches ? FILMS.wide : FILMS.phone;
      const mine = new HeroFilm(first.current!, opening, fallBack);
      hero = film = mine;
      void mine.load().then(() => {
        if (hero !== mine) return;
        back = new HeroFilm(next.current!, ending, fallBack);
        void back.load();
      });
      if (onScreen && !raf) raf = requestAnimationFrame(frame);
    };

    const watch = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen && hero && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      } else if (!onScreen && raf) {
        stop();
        follow();
        hero?.rest();
        back?.rest();
      }
    });
    const resize = () => {
      if (!hero) layStills();
    };
    watch.observe(track.current!);
    start();
    follow();
    reduced.addEventListener("change", start);
    wide.addEventListener("change", start);
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", resize);

    return () => {
      stop();
      watch.disconnect();
      reduced.removeEventListener("change", start);
      wide.removeEventListener("change", start);
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", resize);
      hero?.destroy();
      back?.destroy();
      strips.clear();
      delete root.dataset.hero;
    };
  }, []);

  return (
    <section ref={track} id="top" className={`hero-track relative ${s.track}`} data-still={still || undefined}>
      <div ref={stage} data-tone="dark" className={s.stage}>
        <picture>
          <source media={WIDE} srcSet="/hero/desktop.avif" type="image/avif" />
          <source media={WIDE} srcSet="/hero/desktop.jpg" />
          <source srcSet="/hero/iphone.avif" type="image/avif" />
          {/* The still and the film share one framing, so they must be fitted identically. */}
          <img
            src="/hero/iphone.jpg"
            alt="The Woolen hat resting on a sauna bench in warm, low light"
            fetchPriority="high"
            decoding="sync"
            className="hero-picture"
          />
        </picture>
        <canvas ref={first} aria-hidden="true" className="hero-picture opacity-0" />
        <canvas ref={next} aria-hidden="true" className="hero-picture opacity-0" />
        <div className="hero-fade" />
        <div data-part="shade" className={s.shade} />
        {/* Copy is laid out in the small viewport, so Safari's toolbar never moves it. */}
        <div data-part="copy" className={s.copy}>
          <div className={s.lines}>
            <div data-part="intro" className={s.intro}>
              <h1>
                Made for
                <br />
                modern rituals
              </h1>
              <p>The merino wool sauna hat. Protect your hair, skin and health. Extend every session.</p>
            </div>
            {CAPTIONS.map((c) => (
              <p key={c.text} data-part="caption" className={s.caption}>
                {c.text}
              </p>
            ))}
            <Heat />
          </div>
          <div data-part="cta" className={s.cta}>
            <JoinLink />
          </div>
        </div>
        <div ref={veil} className={s.veil} />
      </div>

      {/* Reduced motion and browsers without the film get the return as a second still. */}
      <div ref={second} data-tone="dark" className={`${s.stage} ${s.second}`}>
        <picture>
          <source media={WIDE} srcSet="/hero/return-desktop.webp" />
          <img
            src="/hero/return-iphone.webp"
            alt="The hat held high against the sauna wall, above the bench"
            loading="lazy"
            className="hero-picture"
          />
        </picture>
        <div data-part="shade" className={s.shade} />
        <div data-part="copy" className={s.copy}>
          <div className={s.lines}>
            <Heat />
          </div>
          <div data-part="cta" className={s.cta}>
            <JoinLink />
          </div>
        </div>
      </div>
    </section>
  );
}
