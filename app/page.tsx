import Closing from "@/components/closing";
import Hero from "@/components/hero";
import HomeBody from "@/components/home-body";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import s from "@/components/home.module.css";

export default function Home() {
  return (
    <>
      <SiteHeader overFilm />
      <main className={s.home}>
        <Hero />
        <HomeBody />
        <Closing />
      </main>
      <SiteFooter source />
    </>
  );
}
