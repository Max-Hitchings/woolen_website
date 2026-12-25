import type { Metadata } from "next";
import Image from "next/image";
import ContentPageShell, { ContentSection } from "@/components/content-page-shell";

export const metadata: Metadata = {
  title: "Our Story | Woolen",
  description:
    "Woolen was founded to bring material quality and design standards to sauna accessories. Health-first, not hype-first.",
};

export default function OurStoryPage() {
  return (
    <ContentPageShell
      title="Our story"
      subtitle="Founded from a simple observation: the sauna accessories market deserved better."
    >
      <ContentSection title="A growing culture, poorly served">
        <p>
          Sauna culture is expanding rapidly beyond its Nordic and Eastern European roots. Cold-water immersion,
          breathwork, and heat therapy have moved from niche practice to mainstream wellness. New sauna spaces are
          opening in cities across the UK and beyond.
        </p>
        <p>
          Yet the accessories market has not kept pace. Most sauna hats available today are cheaply made novelty items —
          poorly shaped, loosely felted, or made from synthetic materials that have no place in a heated room. Woolen was
          started to close that gap. To bring the same standard of material quality and considered design to sauna
          accessories that brands like Aesop brought to personal care.
        </p>
      </ContentSection>
      <ContentSection title="Health-first, not hype-first">
        <p>
          We make products backed by material science, not marketing trends. Every decision — from fibre sourcing to felt
          density to the absence of any synthetic component — is grounded in what actually performs in a sauna
          environment.
        </p>
        <p>
          The result is a product that earns confidence through use, not packaging. No exaggerated claims. No wellness
          jargon. Just a properly made tool for people who take their practice seriously.
        </p>
      </ContentSection>
      <ContentSection title="One product, done properly">
        <p>
          We are starting with a single product — the sauna hat — because we believe in getting one thing right before
          moving to the next. Our roadmap is guided by the same principle: every addition to the range must meet the same
          material and design standard. We will expand thoughtfully, not quickly.
        </p>
        <Image
          src="/home/founders.webp"
          width={1080}
          height={864}
          sizes="(min-width: 760px) 40vw, 100vw"
          alt="Max and Jack smiling in front of a wall of postcards"
        />
      </ContentSection>
    </ContentPageShell>
  );
}
