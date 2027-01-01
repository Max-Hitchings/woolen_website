import Link from "next/link";
import Source from "./source";
import s from "./site.module.css";

const COLUMNS = [
  [
    { label: "The Sauna Hat", href: "/#product" },
    { label: "The science", href: "/the-science" },
    { label: "Materials", href: "/our-materials" },
    { label: "Our story", href: "/our-story" },
  ],
  [
    { label: "Contact", href: "/contact" },
    { label: "Shipping", href: "/shipping" },
    { label: "Returns", href: "/returns" },
    { label: "Instagram", href: "https://instagram.com/wearwoolen" },
  ],
];

/** One footer for every page, with the source for the temperatures wherever they are shown. */
export default function SiteFooter({ source = false }: { source?: boolean }) {
  return (
    <footer className={s.footer}>
      <div className={s.brand}>
        <span className={s.wordmark}>woolen</span>
        {/* The homepage has just ended on this line. */}
        {!source && <p>Made for modern rituals.</p>}
      </div>
      {COLUMNS.map((links) => (
        <ul key={links[0].label}>
          {links.map((l) => (
            <li key={l.label}>
              <Link href={l.href}>{l.label}</Link>
            </li>
          ))}
        </ul>
      ))}
      <div className={s.legal}>
        {source && (
          <small id="source">
            <Source />
          </small>
        )}
        <small>© 2026 Woolen. All rights reserved.</small>
      </div>
    </footer>
  );
}
