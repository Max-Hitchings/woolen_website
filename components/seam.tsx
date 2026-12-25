"use client";

import { useEffect, useRef, useState } from "react";
import s from "./home.module.css";

const PITCH = 2.4538;
const LENGTH = 733.7;

/** The brim's own 299 stitches down the page at life size, counted in the margin on wide screens. */
export default function Seam() {
  const seam = useRef<HTMLDivElement>(null);
  const [marks, setMarks] = useState<{ n: number; top: number }[]>([]);

  useEffect(() => {
    const el = seam.current!;
    const wide = matchMedia("(min-aspect-ratio: 1/1)");
    const measure = () => {
      const mm = parseFloat(getComputedStyle(el).getPropertyValue("--mm"));
      const cut = LENGTH * mm - el.offsetHeight;
      const top = el.getBoundingClientRect().top;
      const photo = document.getElementById("founders")!.getBoundingClientRect();
      setMarks(
        (wide.matches ? [1, 50, 100, 150, 200, 250, 299] : [299])
          .map((n) => ({ n, top: (n - 0.5) * PITCH * mm - cut }))
          .filter((m) => m.top >= 0 && (m.top + top < photo.top - 10 || m.top + top > photo.bottom + 10)),
      );
    };
    const watch = new ResizeObserver(measure);
    watch.observe(el.parentElement!);
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={seam} className={s.seam} aria-hidden="true">
      {marks.map((m) => (
        <span key={m.n} style={{ top: m.top }}>
          {m.n}
        </span>
      ))}
    </div>
  );
}
