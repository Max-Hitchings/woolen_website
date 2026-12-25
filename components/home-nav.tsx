"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import JoinButton from "./join-button";
import s from "./home.module.css";

/** The homepage header, and the bar that keeps the waitlist in reach between the two forms. */
export default function HomeNav() {
  const nav = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let queued = 0;
    const update = () => {
      queued = 0;
      const box = (id: string) => document.getElementById(id)!.getBoundingClientRect();
      const [vh, line] = [window.innerHeight, 36];
      const [hero, body, closing, form] = [box("top"), box("body"), box("closing"), box("waitlist")];
      const travel = closing.height - document.getElementById("closing")!.firstElementChild!.clientHeight;
      const settled = travel < 1 || -closing.top / travel > 0.3;
      nav.current!.toggleAttribute("data-dark", closing.top < line && closing.bottom > line && settled);
      nav.current!.toggleAttribute("data-solid", body.top < line && body.bottom > 0);
      nav.current!.toggleAttribute("data-gone", closing.bottom < vh * 0.97);
      bar.current!.toggleAttribute(
        "data-on",
        hero.bottom < vh * 0.96 &&
          !(form.top < vh && form.bottom > 0) &&
          closing.top > vh * 0.3 &&
          !document.querySelector("[data-joined]"),
      );
    };
    const ask = () => {
      queued ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(queued);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
  }, []);

  return (
    <>
      <nav ref={nav} className={s.nav}>
        <Link href="/" aria-label="Go to homepage">
          woolen
        </Link>
      </nav>
      <div ref={bar} className={s.bar}>
        <span>
          <b>The Sauna Hat</b>£45
        </span>
        <JoinButton />
      </div>
    </>
  );
}
