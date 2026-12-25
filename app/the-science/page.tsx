import type { Metadata } from "next";
import Image from "next/image";
import ContentPageShell, { ContentSection, Figures } from "@/components/content-page-shell";
import Source from "@/components/source";

export const metadata: Metadata = {
  title: "The Science Behind Sauna Hats | Woolen",
  description:
    "Why head protection matters in the sauna. The physics of heat, the science of merino wool, and what it means for your body.",
};

export default function TheSciencePage() {
  return (
    <ContentPageShell
      title="The science behind sauna hats"
      subtitle="Heat behaves predictably. Your head sits in the hottest air in the sauna, and that is where a hat helps."
    >
      <ContentSection title="It is hotter where your head is">
        <p>
          Hot air rises. In a sauna, this creates a temperature gradient from floor to ceiling. When the air at your head
          is 95°C, the air on the bench is about 77°C. That 18°C difference means your head takes in more heat than the
          rest of your body.
        </p>
        <Figures
          items={[
            { value: "95°C", label: "at your head" },
            { value: "77°C", label: "on the bench" },
          ]}
        />
        <small>
          <Source />
        </small>
      </ContentSection>
      <ContentSection title="Why wool insulates">
        <p>
          Merino felt is full of still air, held between its fibres. That air slows the heat on its way to your head. This
          is the same principle that makes wool effective in cold weather — except in a sauna, it works in reverse,
          keeping excess heat out.
        </p>
        <Image
          src="/home/inside-cut.webp"
          width={1160}
          height={1025}
          sizes="(min-width: 760px) 40vw, 100vw"
          alt="The hat tipped up to show the inside"
        />
        <p>
          Wool also absorbs up to 30% of its weight in moisture without feeling wet. In a sauna environment, this means it
          wicks sweat from your scalp while maintaining its insulating structure. Synthetic materials collapse or become
          uncomfortable when saturated. Wool continues to perform.
        </p>
      </ContentSection>
      <ContentSection title="What happens when you protect your head">
        <p>
          With the hottest air kept off your head, you can stay in the sauna longer and more comfortably. The body
          continues to respond to the heat — increased heart rate, improved circulation, deeper relaxation — without the
          hot head that often makes you leave early.
        </p>
        <p>
          Research on regular sauna use has shown associations with improved cardiovascular health, reduced inflammation,
          and better recovery after exercise.
        </p>
      </ContentSection>
      <ContentSection title="Why merino, not something else">
        <p>
          Cotton absorbs water and becomes heavy, losing its insulating properties. Synthetic fabrics can off-gas at high
          temperatures and feel uncomfortable against wet skin. A wrapped towel provides minimal insulation and slips
          constantly.
        </p>
        <p>
          Wool felt is the material that sauna cultures — Finnish, Russian, Estonian — have relied on for generations. It
          insulates, breathes, and holds its shape at temperatures well above what any sauna produces.
        </p>
      </ContentSection>
    </ContentPageShell>
  );
}
