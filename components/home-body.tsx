import Image from "next/image";
import HomeWaitlistForm from "./home-waitlist-form";
import Seam from "./seam";
import s from "./home.module.css";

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

/** Everything between the opening and the ending, held together by the seam. */
export default function HomeBody() {
  return (
    <div id="body" className={s.body}>
      <Seam />

      <section className={s.five}>
        <div className={s.felt} role="img" aria-label="A strip of the wool, five millimetres deep" />
        <h2>This is five millimetres.</h2>
        <p>The wool between your head and that heat, shown at life size.</p>
      </section>

      <section id="product" className={s.buy}>
        <div className={s.split}>
          <Image
            src="/home/ledge.webp"
            width={1600}
            height={1600}
            unoptimized
            className={s.ledge}
            alt="The hat resting on two folded towels on a stone ledge, in morning window light"
          />
          <div>
            <h2>The Sauna Hat</h2>
            <p className={s.price}>£45</p>
            <p>Merino wool with a folded, stitched brim. One shape, worn low.</p>
            <dl>
              {SPECS.map(([term, detail]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{detail}</dd>
                </div>
              ))}
            </dl>
            <div id="waitlist">
              <HomeWaitlistForm id="waitlist-email" />
            </div>
          </div>
        </div>
      </section>

      <section className={s.who}>
        <div id="founders" className={s.print}>
          <Image
            src="/home/founders.webp"
            width={1080}
            height={864}
            unoptimized
            alt="Max and Jack smiling in front of a wall of postcards"
          />
        </div>
        <div>
          <h2>Made by two regulars.</h2>
          <div className={s.words}>
            <p>We started Woolen because sauna accessories felt like an afterthought in a ritual we care about.</p>
            <p>Max and Jack</p>
          </div>
        </div>
      </section>

      <section id="education" className={s.make}>
        <div className={s.split}>
          <Image
            src="/home/inside.webp"
            width={2000}
            height={1125}
            unoptimized
            className={s.inside}
            alt="The hat tipped up to show the inside"
          />
          <h2>
            A hat?
            <br />
            In a sauna?
          </h2>
          <div className={s.questions}>
            {QUESTIONS.map(({ q, a }, i) => (
              <details key={q} open={i === 0}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
          <div className={s.wool} role="img" aria-label="Close view of the wool" />
        </div>
      </section>

      <section>
        <figure className={s.said}>
          <Image
            src="/home/side.webp"
            width={1800}
            height={1147}
            unoptimized
            alt="Close side view of the hat, with the woolen wordmark and the stitched brim"
          />
          <figcaption>
            <blockquote>“The first sauna accessory that actually looks as good as it performs.”</blockquote>
            <p>Poppy Maguire-Cox</p>
          </figcaption>
        </figure>
      </section>

      <section className={s.count}>
        <h2>That was the whole seam.</h2>
        <p>299 stitches and 73 centimetres, once round the brim. It has been running down this page at life size.</p>
      </section>
    </div>
  );
}
