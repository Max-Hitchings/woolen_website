"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { openModal } from "@/lib/open-modal";
import { isAndroid } from "@/lib/scroll";
import { useJoined } from "@/lib/use-waitlist";
import JoinButton from "./join-button";
import s from "./site.module.css";

const LINKS = [
  { label: "The Sauna Hat", href: "/#product" },
  { label: "The science", href: "/the-science" },
  { label: "Materials", href: "/our-materials" },
  { label: "Our story", href: "/our-story" },
];

/**
 * One header for every page. While a film runs under it, the page sets
 * html[data-hero="dark" | "light"] and it turns transparent; otherwise it is cream,
 * or night over the footer. Its button steps aside whenever another one is on screen.
 */
export default function SiteHeader({ overFilm = false }: { overFilm?: boolean }) {
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const joined = useJoined();
  const path = usePathname();

  useEffect(() => {
    const el = header.current!;
    // Until the opening has reported its tone, the homepage header assumes the dark first picture.
    const boot = requestAnimationFrame(() => el.removeAttribute("data-boot"));
    const inView = new Set<Element>();
    const forms = new IntersectionObserver(
      (entries) => {
        for (const e of entries) inView[e.isIntersecting ? "add" : "delete"](e.target);
        el.toggleAttribute("data-form", inView.size > 0);
      },
      { rootMargin: "-60px 0px -40px" },
    );
    document.querySelectorAll("[data-waitlist-form]").forEach((f) => forms.observe(f));
    // Is the footer under a line through the middle of the header?
    const footer = document.querySelector("footer");
    let line: IntersectionObserver | undefined;
    const aim = () => {
      line?.disconnect();
      line = new IntersectionObserver(([e]) => el.toggleAttribute("data-foot", e.isIntersecting), {
        rootMargin: `-30px 0px ${-(window.innerHeight - 31)}px`,
      });
      if (footer) line.observe(footer);
    };
    aim();
    window.addEventListener("resize", aim);
    return () => {
      cancelAnimationFrame(boot);
      forms.disconnect();
      line?.disconnect();
      window.removeEventListener("resize", aim);
    };
  }, []);

  /** Chrome on Android paints its own bars in the theme colour, so they go dark and light with the header. */
  useEffect(() => {
    if (!isAndroid()) return;
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"]') ?? document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.append(meta);
    const paint = () => {
      const dark =
        root.dataset.hero === "dark" ||
        root.hasAttribute("data-closing-out") ||
        header.current!.matches("[data-boot], [data-foot]");
      const shade = menu.current!.open || !dark ? "#F5F0EB" : "#1a110c";
      if (meta.getAttribute("content") !== shade) meta.setAttribute("content", shade);
    };
    const watch = new MutationObserver(paint);
    watch.observe(root, { attributeFilter: ["data-hero", "data-closing-out"] });
    watch.observe(header.current!, { attributeFilter: ["data-boot", "data-foot"] });
    watch.observe(menu.current!, { attributeFilter: ["open"] });
    paint();
    return () => watch.disconnect();
  }, []);

  /** On the homepage the product is one jump away, not a ride through the whole film. */
  const go = (e: React.MouseEvent, href: string) => {
    menu.current!.close();
    const target = path === "/" && href.startsWith("/#") && document.getElementById(href.slice(2));
    if (!target) return;
    e.preventDefault();
    history.pushState(null, "", href);
    target.scrollIntoView({ behavior: "instant" });
  };

  const links = LINKS.map((l) => (
    <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined} onClick={(e) => go(e, l.href)}>
      {l.label}
    </Link>
  ));

  return (
    <>
      <header ref={header} className={s.header} data-boot={overFilm ? "" : undefined} data-joined={joined || undefined}>
        <Link href="/" className={s.wordmark} aria-label="Woolen, home">
          woolen
        </Link>
        <nav aria-label="Main">{links}</nav>
        <JoinButton className={s.join} />
        <button
          type="button"
          className={s.menuButton}
          aria-haspopup="dialog"
          data-opens="menu"
          onClick={() => openModal(menu.current!)}
        >
          Menu
        </button>
      </header>
      <dialog ref={menu} id="menu" className={s.menu} aria-label="Menu" suppressHydrationWarning>
        <div>
          <span className={s.wordmark}>woolen</span>
          <button type="button" className={s.menuButton} data-closes onClick={() => menu.current!.close()}>
            Close
          </button>
        </div>
        <nav aria-label="Menu">
          {links}
          <Link href="/contact" aria-current={path === "/contact" ? "page" : undefined} onClick={(e) => go(e, "/contact")}>
            Contact
          </Link>
        </nav>
      </dialog>
    </>
  );
}
