import HomeWaitlistForm from "./home-waitlist-form";
import SiteFooter from "./site-footer";
import SiteHeader from "./site-header";
import s from "./site.module.css";

interface ContentPageShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  showWaitlist?: boolean;
}

/** The supporting pages: a title, ruled sections, the waitlist and the shared footer. */
export default function ContentPageShell({ title, subtitle, children, showWaitlist = true }: ContentPageShellProps) {
  return (
    <>
      <SiteHeader />
      <main className={s.page}>
        <div className={s.head}>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {children}
        {showWaitlist && (
          <section id="waitlist" className={`${s.section} ${s.last}`}>
            <h2>The Sauna Hat, £45</h2>
            <div>
              <HomeWaitlistForm id="waitlist-email" />
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

export function ContentSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={s.section}>
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

/** Two figures side by side, for the few numbers that carry an argument. */
export function Figures({ items }: { items: { value: string; label: string }[] }) {
  return (
    <dl className={s.figures}>
      {items.map((i) => (
        <div key={i.label}>
          <dt>{i.label}</dt>
          <dd>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
