import Link from "next/link";
import s from "./home.module.css";

const COLUMNS = [
  [
    { label: "The Sauna Hat", href: "/#product" },
    { label: "Our story", href: "/our-story" },
  ],
  [
    { label: "The science", href: "/the-science" },
    { label: "Materials", href: "/our-materials" },
  ],
  [
    { label: "Contact", href: "/contact" },
    { label: "Shipping", href: "/shipping" },
    { label: "Returns", href: "/returns" },
    { label: "Instagram", href: "https://instagram.com/wearwoolen" },
  ],
];

/** Carries on from the dark end of the closing shot, and gives the source for the temperatures. */
export default function HomeFooter() {
  return (
    <footer className={s.footer}>
      <div>
        <b>woolen</b>
        {COLUMNS.map((links) => (
          <div key={links[0].label}>
            {links.map((l) => (
              <Link key={l.label} href={l.href}>
                {l.label}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <small>
        Temperatures are for a sauna at 95°C. Seat height uses the 18°C difference measured in{" "}
        <a href="https://doi.org/10.1080/23328940.2026.2698162">four cooler Finnish saunas</a> (Laatikainen-Raussi et
        al., 2026; Harvia and Toyota supported the study).
      </small>
      <small>© 2026 Woolen. All rights reserved.</small>
    </footer>
  );
}
