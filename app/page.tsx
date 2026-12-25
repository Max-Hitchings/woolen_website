import HomeNav from "@/components/home-nav";
import Hero from "@/components/hero";
import HomeBody from "@/components/home-body";
import Closing from "@/components/closing";
import HomeFooter from "@/components/home-footer";
import s from "@/components/home.module.css";

export default function Home() {
  return (
    <main className={s.home}>
      <HomeNav />
      <Hero />
      <HomeBody />
      <Closing />
      <HomeFooter />
    </main>
  );
}
