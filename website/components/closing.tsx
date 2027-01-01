"use client";

import { useEffect, useRef, useState } from "react";
import { canPlayFilm, FORMATS, WIDE } from "@/lib/films";
import { FilmPlayer } from "@/lib/film-player";
import { clamp, lerp, onScroll, put, ramp } from "@/lib/scroll";
import HomeWaitlistForm from "./home-waitlist-form";
import s from "./opening.module.css";

/** The frame of the opening where the hat hangs in the studio, before it has moved on. */
const AWAY = { phone: 40, wide: 32 };
/** Of the pinned scroll, 1 part plays the shot and this much more holds the form. Matches the height in the CSS. */
const HOLD = 0.7;
/** Where the hat sits in the picture on the bench: crown and brim, 0 top to 1 bottom. */
const HAT = [0.31, 0.566];

/** The opening played backwards: the hat settles onto the bench, and the waitlist appears. */
export default function Closing() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const join = useRef<HTMLDivElement>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const [sec, st, box, words] = [section.current!, stage.current!, film.current!, join.current!];
    const wide = matchMedia(WIDE);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let player: FilmPlayer | undefined;
    /** The film cannot be shown here, so there is no use in trying again at every scroll. */
    let failed = false;
    let y = window.scrollY;
    let [top, travel, vh] = [0, 1, 1];
    /** Where the last words before the shot, which scroll up over its first moments, have left the screen. */
    let clear = 0;
    let raf = 0;
    let last = 0;
    /** How the picture moves aside for the form on phones, once the hat is down. */
    let aside = { dy: 0, scale: 1, at: 0 };
    const away = () => (wide.matches ? AWAY.wide : AWAY.phone);

    const measure = () => {
      top = sec.getBoundingClientRect().top + window.scrollY;
      clear = sec.previousElementSibling!.lastElementChild!.getBoundingClientRect().bottom + window.scrollY;
      vh = window.innerHeight;
      travel = Math.max(sec.offsetHeight - st.offsetHeight, 1);
      aside = { dy: 0, scale: 1, at: 0 };
      if (!wide.matches) {
        const [w, h] = [st.clientWidth, st.clientHeight];
        const ih = Math.max(w / FORMATS.phone.aspect, h);
        const py = w / h > 0.625 ? 0.6 : 0.82;
        const [crown, brim] = HAT.map((k) => (h - ih) * py + k * ih);
        const floor = words.offsetTop - 28;
        const scale = clamp((floor - 56) / (brim - crown), 0.6, 1);
        if (brim > floor) aside = { scale, at: crown, dy: floor - (brim - crown) * scale - crown };
      }
      if (player) player.resized = true;
    };

    const frame = (now: number) => {
      raf = 0;
      const late = (now - last) / 1000;
      const dt = clamp(late, 0, 0.034);
      last = now;
      const p = clamp((y - top) / (travel / (1 + HOLD)));
      const full = away();
      let busy = false;
      let light = false;
      let down = 1;
      if (player) {
        const landed = ramp(p, 0.04, 0.72);
        // Back up at the words, the room clears twice as fast to make way for them.
        busy = player.tick(full * (1 - landed), dt, full / (y < clear ? 0.35 : 0.7), full, late);
        // If the film has just failed, the player is gone and a frame without it is on its way.
        if (!player) return;
        if (player.live) {
          down = 1 - player.x / full;
          light = player.edges().light;
        } else {
          down = 0;
          light = true;
        }
        const shift = ramp(down, 0.45, 1);
        for (const el of box.querySelectorAll("canvas")) {
          put(el, "transform-origin", `50% ${aside.at.toFixed(1)}px`);
          put(
            el,
            "transform",
            shift && (aside.dy || aside.scale < 1)
              ? `translateY(${(aside.dy * shift).toFixed(1)}px) scale(${lerp(1, aside.scale, shift).toFixed(4)})`
              : "none",
          );
          // A smaller picture no longer reaches the sides, so it fades out before them.
          const side = `${(14 * shift).toFixed(1)}%`;
          put(
            el,
            "mask-image",
            shift && aside.scale < 1
              ? `linear-gradient(to right, transparent, #000 ${side}, #000 calc(100% - ${side}), transparent)`
              : "none",
          );
        }
        put(st, "background-color", light ? "var(--cream)" : "var(--night)");
        // Below the page's cream, a room still dark starts softly rather than at a hard line.
        put(st, "--edge-top", light || y < top ? "var(--cream)" : "transparent");
        words.toggleAttribute("data-on", down > (words.hasAttribute("data-on") ? 0.5 : 0.72));
      }
      const tone = light ? "light" : "dark";
      // On a quick scroll back up the room can still be dark when those words return.
      sec.toggleAttribute("data-dark", !!player && !light);
      const near = y > top - vh;
      // The header stays solid until the words have passed behind it.
      if (y > Math.max(top - 36, clear)) root.dataset.closing = root.dataset.hero = tone;
      else if (near || root.hasAttribute("data-closing")) {
        delete root.dataset.hero;
        if (near && light) root.dataset.closing = tone;
        else delete root.dataset.closing;
      }
      // The form scrolls away under the header once the pinned part is over.
      root.toggleAttribute("data-closing-out", y > top + travel + 24);
      if (busy) run();
    };
    const run = () => {
      if (raf || document.hidden) return;
      if (performance.now() - last > 100) last = performance.now() - 16;
      raf = requestAnimationFrame(frame);
    };

    const drop = () => {
      player?.destroy();
      player = undefined;
      sec.removeAttribute("data-dark");
    };
    const fallBack = () => {
      failed = true;
      drop();
      setStill(true);
      words.toggleAttribute("data-on", true);
      measure();
      run();
    };
    /** The canvas is only there while the reader is near. */
    const near = () => {
      const far = Math.max(top - (y + vh), y - (top + travel + vh));
      if (!player && far < vh * 1.5) {
        if (failed) return;
        player = new FilmPlayer(box, wide.matches ? FORMATS.wide : FORMATS.phone, away(), fallBack);
        player.onWake = run;
        void player.sharpen(0).catch(() => {});
      } else if (player && far > vh * 3) drop();
    };

    const follow = (at: number) => {
      y = at;
      near();
      if (player || y > top - vh || root.hasAttribute("data-closing")) run();
    };
    const begin = () => {
      drop();
      failed = false;
      if (canPlayFilm()) {
        setStill(false);
        words.removeAttribute("data-on");
      } else fallBack();
      measure();
      follow(window.scrollY);
    };
    /** Reached by keyboard, the form comes into view with the page. */
    const reach = () => {
      if (y < top + travel - 2 && !words.hasAttribute("data-on"))
        window.scrollTo({ top: top + travel, behavior: "instant" });
    };

    const sizes = new ResizeObserver(() => {
      measure();
      run();
    });
    begin();
    sizes.observe(document.body);
    sizes.observe(st);
    const off = onScroll(follow);
    const hidden = () => (document.hidden ? player?.rest() : run());
    words.addEventListener("focusin", reach);
    document.addEventListener("visibilitychange", hidden);
    wide.addEventListener("change", begin);
    reduced.addEventListener("change", begin);
    return () => {
      off();
      sizes.disconnect();
      cancelAnimationFrame(raf);
      words.removeEventListener("focusin", reach);
      document.removeEventListener("visibilitychange", hidden);
      wide.removeEventListener("change", begin);
      reduced.removeEventListener("change", begin);
      drop();
      delete root.dataset.closing;
      root.removeAttribute("data-closing-out");
    };
  }, []);

  return (
    <section ref={section} id="closing" className={s.closing} data-still={still || undefined}>
      <div ref={stage} className={s.stage}>
        {still && (
          <picture>
            <source media={WIDE} srcSet="/hero/desktop.avif" type="image/avif" />
            <img src="/hero/iphone.avif" alt="" loading="lazy" />
          </picture>
        )}
        <div ref={film} className={s.film} role="img" aria-label="The hat settles back onto the sauna bench" />
        <div className={s.ends} />
        <div className={s.copy}>
          <div ref={join} className={s.join}>
            <div className={s.floor} />
            <div>
              <h2>
                Made for
                <br />
                modern rituals.
              </h2>
              <p>The Sauna Hat, £45.</p>
              <HomeWaitlistForm id="closing-email" tone="dark" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
