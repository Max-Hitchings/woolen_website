"use client";

import s from "./home.module.css";

/** Goes to the waitlist form in the buy section and puts the cursor in it. */
export default function JoinButton() {
  return (
    <a
      href="#waitlist"
      className={s.button}
      onClick={(e) => {
        const box = document.getElementById("waitlist");
        if (!box) return;
        e.preventDefault();
        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
        box.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
        box.querySelector<HTMLElement>("input, [tabindex]")?.focus({ preventScroll: true });
      }}
    >
      Join the waitlist
    </a>
  );
}
