"use client";

import { useEffect, useRef, useState } from "react";
import { canPlayFilm, EARLY, FORMATS, WIDE } from "@/lib/films";
import { FilmPlayer, readAhead } from "@/lib/film-player";
import { dress, gather, type Stage } from "@/lib/opening";
import { clamp, ease, isAndroid, lerp, onScroll, put } from "@/lib/scroll";
import { Strips } from "@/lib/strips";
import { useJoined } from "@/lib/use-waitlist";
import JoinButton from "./join-button";
import s from "./opening.module.css";

/**
 * The opening is one shot with five moments, and one continuous scroll. The
 * picture moves with the page and rests wherever the page rests; it only slows
 * a little as it passes each moment, where its words are on screen.
 */
const BEATS = [
  { id: "intro" },
  { id: "wool", text: "100% merino wool, five millimetres thick." },
  { id: "brim", text: "The brim is folded under and stitched all the way round." },
  { id: "thread", text: "Embroidered in thread matched to the wool." },
  { id: "heat" },
] as const;
const LAST = BEATS.length - 1;
/** The close view of the stitching. */
const THREAD = LAST - 1;

/** Frame of the shot at every stop, and the end. */
const STOPS = { phone: [0, 40, 72, 178, 254, 274], wide: [0, 32, 64, 140, 188, 208] };
/** Shot time of every stop, for the stills. */
const TIMES = [0, 0.32, 0.525, 1, 1.845];
/** Least seconds from each stop to the next. */
const PACE = [0.65, 0.5, 1, 0.85, 0.45];

/** Degrees at the head and on the bench. Both climb from room temperature with the scroll. */
const HEAT = [
  { label: "At your head", to: 95 },
  { label: "On the bench", to: 77 },
];
const ROOM = 20;
const NIGHT = [26, 17, 12];
const CREAM = [245, 240, 235];

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => lerp(v, b[i], t));

// Someone who scrolls the moment the page appears should not wait for React first.
if (typeof window !== "undefined" && window.__films && canPlayFilm())
  readAhead(matchMedia(WIDE).matches ? FORMATS.wide : FORMATS.phone);

function Invite() {
  return <div className={s.cta}>{useJoined() ? <p>You’re on the list.</p> : <JoinButton />}</div>;
}

function Words({ beat, alone }: { beat: number; alone?: boolean }) {
  const on = beat === 0 || alone ? "" : undefined;
  const { id } = BEATS[beat];
  if (id === "intro")
    return (
      <div data-part="intro" data-beat={beat} data-on={on} className={s.intro}>
        <div data-part="floor" className={s.floor} />
        <div>
          <h1>
            Made for <br />
            modern rituals
          </h1>
          <p>The merino wool sauna hat. Protect your hair, skin and health. Extend every session.</p>
          <Invite />
        </div>
      </div>
    );
  if (id === "heat")
    return (
      <div data-part="heat" data-beat={beat} data-on={on} className={s.heat}>
        <div data-part="floor" className={s.floor} />
        <div>
          <h2>It is hotter where your head is.</h2>
          <dl>
            {HEAT.map(({ label, to }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <span className="sr-only">{to}°C</span>
                  <b aria-hidden="true">{to}</b>
                  <i aria-hidden="true">°C</i>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    );
  return (
    <p data-beat={beat} data-on={on} className={s.caption}>
      {"text" in BEATS[beat] && BEATS[beat].text}
    </p>
  );
}

export default function Hero() {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const ends = useRef<HTMLDivElement>(null);
  const free = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLImageElement>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    // Held here, because React empties the refs before it runs the clean-up below.
    const [tr, st, box, rest] = [track.current!, stage.current!, film.current!, free.current!];
    const soft = ends.current!;
    const fine = detail.current!;
    const wide = matchMedia(WIDE);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const phone = matchMedia("(hover: none) and (max-aspect-ratio: 1/1)");
    const android = isAndroid();
    const strips = new Strips();
    const words = [...st.querySelectorAll<HTMLElement>("[data-beat]")];
    const degrees = [...st.querySelectorAll<HTMLElement>("b")];

    let player: FilmPlayer | undefined;
    let set: Stage;
    let stops = STOPS.phone;
    /** Pixels from one stop to the next, all of the track's travel, and its bottom edge. */
    let [step, travel, bottom] = [1, 1, 1];
    /** Scroll spent holding the stitching, and where the last stop is. */
    let [linger, lastAt] = [0, 1];
    /** Where the last stop ends and the body starts to slide over it. */
    let exit = 1;
    let y = window.scrollY;
    /** The stop the scroll is at, or -1 while the page slides over the end. */
    let beat = 0;
    let since = 0;
    let raf = 0;
    let last = 0;
    /** How far the temperatures have climbed, 0 to 1. */
    let warm = 0;
    let onScreen = true;
    let asked = false;
    /** What to go on with once the opening is on screen. */
    const waiting: (() => void)[] = [];
    /** Where the shot begins: at the bench, unless the reader comes back to a page they had scrolled. */
    let from = 0;
    let end = NIGHT;
    let top = NIGHT;

    const finest = () => `/hero/still-${wide.matches ? "wide" : "phone"}-${LAST}.webp`;

    const measure = () => {
      const format = wide.matches ? FORMATS.wide : FORMATS.phone;
      stops = wide.matches ? STOPS.wide : STOPS.phone;
      const at = tr.getBoundingClientRect().top + window.scrollY;
      const marks = tr.querySelectorAll<HTMLElement>("[data-mark]");
      step = marks[1].offsetTop - marks[0].offsetTop || 1;
      lastAt = marks[LAST].offsetTop;
      linger = lastAt - LAST * step;
      exit = rest.offsetTop;
      bottom = at + tr.offsetHeight;
      travel = tr.offsetHeight - st.offsetHeight;
      set = gather(st, format);
      put(rest, "height", "0px");
      put(rest, "height", `${Math.max(root.scrollHeight - (at + exit), 0)}px`);
      if (player) player.resized = true;
      else if (tr.dataset.still !== undefined)
        tr.querySelectorAll<HTMLElement>("[data-scene]").forEach((el) =>
          dress(gather(el, format), TIMES[Number(el.dataset.scene)]),
        );
    };

    /** Which stop the scroll is at, in steps. It stands still for a moment at the stitching. */
    const place = () => (y <= THREAD * step ? y / step : Math.max(THREAD, (y - linger) / step));

    /** The temperatures climb from the moment their words can appear until a short scroll past the stop. */
    const climbAt = () => clamp((place() - (LAST - 0.5)) / (0.5 + (window.innerHeight * (wide.matches ? 0.4 : 0.2)) / step));
    const show = (t: number) =>
      degrees.forEach((el, n) => (el.textContent = String(Math.round(lerp(ROOM, HEAT[n].to, 1 - (1 - t) ** 2)))));

    /** Where in the shot the scroll asks to be: one smooth curve through every stop, which comes to rest at the stitching and at the last. */
    const aim = () => {
      const over = y - exit;
      if (over > 0) return lerp(stops[LAST], stops[LAST + 1], ease(clamp((over / (travel - exit) - 0.1) / 0.4)));
      const pos = clamp(place(), 0, LAST);
      const i = Math.min(Math.floor(pos), LAST - 1);
      const t = pos - i;
      const gap = (n: number) => stops[n + 1] - stops[n];
      // Frames per step while passing a stop. The first already moves, so the page answers the first touch.
      const pass = (n: number) => (n >= THREAD ? 0 : 0.5 * Math.min(gap(n), gap(Math.max(n - 1, 0))));
      return (
        stops[i] + gap(i) * ease(t) + pass(i) * t * (1 - t) ** 2 - pass(i + 1) * t * t * (1 - t)
      );
    };

    const say = (now: number) => {
      const from = player?.live ? player.x : stops[Math.max(beat, 0)];
      const gap = Math.abs(stops[beat] - (stops[from < stops[beat] ? beat - 1 : beat + 1] ?? stops[beat]));
      // Words never wait long for the picture. On phones they have the foot of the screen to themselves; on
      // wide screens they stand beside the hat, and the lines of the temperatures belong to it.
      const [near, limit] = !wide.matches ? [0.75, 120] : beat === LAST ? [0.28, 1500] : [0.45, 600];
      const there = beat >= 0 && (Math.abs(from - stops[beat]) <= gap * near || now - since > limit);
      let changed = false;
      for (const el of words) {
        // The captions belong to the light studio. They cannot be read over the sauna, nor once the hat has sunk behind them.
        const caption = beat > 0 && beat < LAST;
        const dark = st.dataset.tone === "dark";
        // The temperatures are the other way round: after a hard swipe they wait for the sauna.
        const dim = caption
          ? (!!player?.live && dark) || place() > THREAD + 0.2
          : beat === LAST && !!player?.live && !dark;
        const on = there && !dim && Number(el.dataset.beat) === beat;
        if (on !== el.hasAttribute("data-on")) {
          el.toggleAttribute("data-on", on);
          changed = true;
        }
      }
      if (changed) root.toggleAttribute("data-intro", words[0].hasAttribute("data-on"));
      return beat < 0 || there;
    };

    /** The colours around the picture: header, areas behind the iPhone's own bars. */
    const surround = () => {
      const over = bottom - y > 36;
      const tone = st.dataset.tone;
      if (over && tone !== root.dataset.hero) root.dataset.hero = tone;
      else if (!over && root.dataset.hero && !root.hasAttribute("data-closing")) delete root.dataset.hero;
      tr.toggleAttribute("data-passed", !over);
      if (!player || android || !phone.matches) return strips.clear();
      // The body fades in over the last of the picture, and the lower strip with it.
      const vh = window.innerHeight;
      const covered = clamp((vh * 1.52 - (bottom - y)) / (vh * 0.4));
      strips.set("top", over ? top : undefined);
      strips.set("bottom", covered < 1 ? mix(end, CREAM, covered) : undefined);
    };

    const frame = (now: number) => {
      raf = 0;
      // After a late refresh the picture goes on from where it was, rather than leaping to where it should be.
      const late = (now - last) / 1000;
      const dt = clamp(late, 0, 0.034);
      last = now;
      let busy = false;
      if (player) {
        const target = aim();
        // Far behind, it passes the stops between more quickly, but it always passes them.
        const reach = (x: number) => {
          const i = Math.max(stops.findIndex((v) => v >= x), 1);
          return i - 1 + (x - stops[i - 1]) / (stops[i] - stops[i - 1]);
        };
        const x = Math.max(player.x, 0);
        const behind = Math.abs(reach(target) - reach(x));
        const i = Math.min(Math.floor(reach(x)), LAST);
        const cap = ((stops[i + 1] - stops[i]) / PACE[i]) * 1.4 * (1 + Math.max(behind - 1.2, 0));
        busy = player.tick(target, dt, cap, from, late);
        // A film that has just failed has taken the player with it.
        if (player?.live) {
          box.dataset.on = "";
          // The picture keeps drawing nearer while the temperatures stay, so the page never feels stuck.
          const stay = wide.matches ? 0 : clamp((y - lastAt) / (exit - lastAt));
          put(box, "scale", (1 + 0.08 * stay).toFixed(4));
          // Small stitches are lost in the film, so a still takes over where the reader looks longest.
          fine.toggleAttribute("data-on", beat === LAST && Math.abs(player.x - stops[LAST]) < 0.25);
          const u = player.timeAt(player.x);
          // On phones the floor under the temperatures is there as soon as they are.
          const dark = Math.max(dress(set, u), !wide.matches && words[LAST].hasAttribute("data-on") ? 1 : 0);
          const e = player.edges();
          const tone = e.light ? "light" : "dark";
          if (st.dataset.tone !== tone) st.dataset.tone = tone;
          // In the dark room both ends are the night the page starts from.
          const own = clamp((Math.max(e.top[1], e.end[1]) - 90) / 90);
          top = mix(NIGHT, e.top, own);
          end = mix(mix(NIGHT, e.end, own), NIGHT, dark);
          const [a, b] = [top, end].map((c) => `rgb(${c.map((v) => 2 * Math.round(v / 2)).join(" ")})`);
          put(soft, "--edge-top", a);
          put(soft, "--edge-end", b);
          put(tr, "background-color", b);
        }
      }
      const said = say(now);
      const climb = climbAt();
      if (warm !== climb) {
        // A fast swipe still shows them climbing; out of sight they wait where they will be met.
        const seen = words[LAST].hasAttribute("data-on");
        if (seen) warm += clamp(climb - warm, -dt / 0.45, dt / 0.45);
        else if (beat !== LAST) warm = beat < 0 ? 1 : 0;
        show(warm);
        busy ||= seen && warm !== climb;
      }
      surround();
      if (busy || !said) run();
    };
    const run = () => {
      if (raf || !onScreen || document.hidden) return;
      if (performance.now() - last > 100) last = performance.now() - 16;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      player?.rest();
    };

    const follow = (at: number) => {
      y = at;
      const pos = place();
      const was = beat;
      const over = (y - exit) / Math.max(travel - exit, 1);
      // The words leave as the light arrives, so nobody stops at an empty room.
      if (over > 0.25) beat = -1;
      else if (beat < 0 || Math.abs(pos - beat) > 0.54) beat = clamp(Math.round(pos), 0, LAST);
      if (beat !== was) since = performance.now();
      if (onScreen) run();
      else surround();
    };

    // The sharp films are most of the page's weight, so neither starts while the opening is off screen, as it is
    // for a reader who came for the product. This asks the scroll, because the observer has not spoken yet when
    // the quick films are already in memory. The next page scrolls to its top while this one is still being
    // cleared away, hence isConnected.
    const here = () => tr.isConnected && window.scrollY < bottom;
    const met = () => new Promise<void>((done) => (here() ? done() : waiting.push(done)));
    const scrolled = (at: number) => {
      follow(at);
      if (!here()) return;
      if (!asked && y > 20) {
        asked = true;
        fine.src = finest();
        void player?.sharpen(1).catch(() => {});
      }
      waiting.splice(0).forEach((go) => go());
    };
    const sharpen = async (mine: FilmPlayer) => {
      await mine.ready;
      // After the back button the page is scrolled to where it was a moment after it is built.
      await new Promise((done) => setTimeout(done));
      const below = !here();
      await met();
      // Coming up from the page below, the end of the shot is needed first.
      if (below && asked && player === mine) await mine.sharpen(1).catch(() => {});
      await met();
      if (player !== mine) return;
      await mine.sharpen(0);
      if (!asked) await new Promise((done) => setTimeout(done, 3000));
      await met();
      if (player === mine) await mine.sharpen(1);
    };

    const drop = () => {
      player?.destroy();
      player = undefined;
      delete box.dataset.on;
      put(soft, "--edge-top", "");
      put(soft, "--edge-end", "");
      put(tr, "background-color", "");
    };
    const fallBack = () => {
      drop();
      strips.clear();
      tr.dataset.still = "";
      setStill(true);
      degrees.forEach((el, n) => (el.textContent = String(HEAT[n % 2].to)));
      st.dataset.tone = "dark";
      measure();
      surround();
    };
    const start = () => {
      drop();
      if (!canPlayFilm()) return fallBack();
      delete tr.dataset.still;
      setStill(false);
      measure();
      const mine = new FilmPlayer(box, wide.matches ? FORMATS.wide : FORMATS.phone, stops[LAST + 1], fallBack);
      player = mine;
      mine.onWake = run;
      show(warm);
      set = gather(st, wide.matches ? FORMATS.wide : FORMATS.phone);
      void sharpen(mine).catch(() => {});
      follow(window.scrollY);
      const [visit] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
      if (visit && visit.type !== "navigate") from = aim();
    };

    /** A phone turned on its side stays at the stop it was at. */
    const turn = () => {
      const at = onScreen ? beat : -1;
      start();
      if (asked) fine.src = finest();
      if (at < 0) return;
      window.scrollTo({ top: tr.querySelectorAll<HTMLElement>("[data-mark]")[at].offsetTop, behavior: "instant" });
      from = stops[at];
    };

    const seen = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen) run();
      else {
        stop();
        // A jump down the page leaves no frame in which the words could go.
        words.forEach((el) => el.removeAttribute("data-on"));
        root.removeAttribute("data-intro");
      }
      surround();
    });
    const hidden = () => (document.hidden ? stop() : run());
    const sizes = new ResizeObserver(() => {
      measure();
      scrolled(window.scrollY);
    });

    start();
    root.toggleAttribute("data-intro", beat === 0);
    seen.observe(tr);
    sizes.observe(st);
    sizes.observe(document.body);
    const off = onScroll(scrolled);
    document.addEventListener("visibilitychange", hidden);
    reduced.addEventListener("change", start);
    wide.addEventListener("change", turn);
    return () => {
      stop();
      off();
      seen.disconnect();
      sizes.disconnect();
      document.removeEventListener("visibilitychange", hidden);
      reduced.removeEventListener("change", start);
      wide.removeEventListener("change", turn);
      drop();
      strips.clear();
      delete root.dataset.hero;
      root.removeAttribute("data-intro");
    };
  }, []);

  return (
    <section ref={track} id="top" className="hero-track" data-still={still ? "" : undefined}>
      {BEATS.map(({ id }, i) => (
        <div key={id} data-mark className={s.mark} style={{ top: `calc(${i} * var(--step)${i > THREAD ? " + var(--linger)" : ""})` }} />
      ))}
      <div ref={free} className={s.free} />
      <div ref={stage} data-tone="dark" data-scene="0" className={s.stage}>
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
          />
        </picture>
        <script dangerouslySetInnerHTML={{ __html: EARLY }} />
        <div ref={film} className={s.film}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={detail} alt="" className={s.fine} />
        </div>
        <div ref={ends} className={s.ends} />
        {/* Words are laid out in the small viewport, so Safari's toolbar never moves them. */}
        <div className={s.copy}>
          {BEATS.map(({ id }, i) => (
            <Words key={id} beat={i} />
          ))}
        </div>
      </div>

      {/* Reduced motion and browsers without the film get a still for every stop. */}
      {BEATS.slice(1).map(({ id }, n) => (
        <div
          key={id}
          data-scene={n + 1}
          data-tone={n + 1 === LAST ? "dark" : "light"}
          className={`${s.stage} ${s.still}`}
        >
          <picture>
            <source media={WIDE} srcSet={`/hero/still-wide-${n + 1}.webp`} />
            <img src={`/hero/still-phone-${n + 1}.webp`} alt="" loading="lazy" />
          </picture>
          <div className={s.ends} />
          <div className={s.copy}>
            <Words beat={n + 1} alone />
          </div>
        </div>
      ))}
    </section>
  );
}
