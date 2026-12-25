import Image from "next/image";
import HomeWaitlistForm from "./home-waitlist-form";
import s from "./body.module.css";

const SPECS = [
  ["Wool", "100% merino, 5 mm"],
  ["Size", "226 × 254 × 120 mm"],
  ["Inside", "57 cm round, 7 cm below the crown"],
  ["Brim", "Turned under and stitched all the way round"],
];

const QUESTIONS = [
  {
    q: "Won’t it make me hotter?",
    a: "It’s insulation. It keeps the hot air off your head, the way a coat keeps cold air off your back.",
  },
  {
    q: "Why not a wet towel?",
    a: "Water passes heat along quickly. Dry wool is full of still air, which doesn’t.",
  },
  {
    q: "Do people really wear them?",
    a: "Yes. Wool hats are traditional in Russian bathhouses, and you’ll see them in Estonian smoke saunas too.",
  },
];

/** Everything between the opening and the ending. */
export default function HomeBody() {
  return (
    <div id="body" className={s.body}>
      <section className={s.actual}>
        <h2>This is five millimetres.</h2>
        <div className={s.strip} role="img" aria-label="A strip of the wool, five millimetres deep" />
        <p className={s.lead}>The wool between your head and that heat, shown <span className={s.wide}>close to</span><span className={s.narrow}>at</span> life size.</p>
        <div className={s.brim}>
          <Image
            src="/home/brim.webp"
            width={2000}
            height={1125}
            sizes="(min-width: 760px) 55vw, 420px"
            alt="The front of the hat, close up, with the woolen wordmark and the stitched brim"
          />
        </div>
        <p className={`${s.lead} ${s.stitches}`}>
          The brim is folded under and stitched once all the way round, 299 stitches in 73 centimetres.
        </p>
      </section>

      <section id="product" className={s.product}>
        <Image
          src="/home/ledge.webp"
          width={1600}
          height={1600}
          sizes="(min-width: 760px) 55vw, 100vw"
          alt="The hat resting on two folded towels on a stone ledge, in morning window light"
        />
        <div>
          <div className={s.name}>
            <h2>The Sauna Hat</h2>
            <p>£45</p>
          </div>
          <p className={s.lead}>Merino wool with a folded, stitched brim. One shape, worn low.</p>
          <dl>
            {SPECS.map(([term, detail]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{detail}</dd>
              </div>
            ))}
          </dl>
          <div id="waitlist" className={s.join}>
            <HomeWaitlistForm id="waitlist-email" />
          </div>
        </div>
      </section>

      <section id="education" className={s.questions}>
        <Image
          src="/home/inside-cut.webp"
          width={1160}
          height={1025}
          sizes="(min-width: 760px) 45vw, 290px"
          alt="The hat tipped up to show the inside"
        />
        <h2>
          A hat?
          <br />
          In a sauna?
        </h2>
        <dl>
          {QUESTIONS.map(({ q, a }) => (
            <div key={q}>
              <dt>{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="founders" className={s.founders}>
        <Image
          src="/home/founders.webp"
          width={1080}
          height={864}
          sizes="(min-width: 760px) 55vw, 100vw"
          alt="Max and Jack smiling in front of a wall of postcards"
        />
        <div>
          <h2>Made by two&nbsp;regulars.</h2>
          <p className={s.lead}>
            We started Woolen because sauna accessories felt like an afterthought in a ritual we care about.
          </p>
          <p className={s.lead}>Max and Jack</p>
        </div>
      </section>

      <figure className={s.quote}>
        <blockquote>“The first sauna accessory that actually looks as good as it performs.”</blockquote>
        <figcaption>Poppy Maguire-Cox</figcaption>
      </figure>
    </div>
  );
}
