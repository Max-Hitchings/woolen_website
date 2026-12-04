import type { Metadata } from "next";
import ContentPageShell from "@/components/content-page-shell";

const description =
  "Why Woolen chose felt for its sauna hat, and how wool’s structure helps it insulate.";

export const metadata: Metadata = {
  title: "Why We Chose Felt | Woolen",
  description,
  openGraph: { title: "Why We Chose Felt | Woolen", description },
};

export default function SciencePage() {
  return (
    <ContentPageShell sectionLabel="Learn" title="Why we chose felt">
      <section className="bg-off-white px-6 py-14">
        <h2 className="font-serif text-[26px] font-normal leading-[1.25] text-charcoal mb-5">
          How felt insulates
        </h2>
        <p className="text-sm font-light leading-[1.7] text-warm-brown max-w-lg">
          The natural waviness in wool fibres creates small pockets of air in
          the material. These pockets help slow heat transfer. That’s the
          principle behind using wool felt as a layer between your head and the
          hot air around it.
        </p>
      </section>

      <section className="bg-cream px-6 py-14">
        <h2 className="font-serif text-[26px] font-normal leading-[1.25] text-charcoal mb-5">
          Keep the sauna at your own pace
        </h2>
        <p className="text-sm font-light leading-[1.7] text-warm-brown max-w-lg mb-5">
          Take breaks and step out if you feel weak or unwell. Wearing a hat
          doesn&apos;t change that advice.
        </p>
        <a
          href="https://infofinland.fi/en/leisure/finnish-sauna"
          className="text-sm text-charcoal underline underline-offset-2 transition-colors hover:text-warm-brown"
        >
          Finnish sauna guidance
        </a>
      </section>
    </ContentPageShell>
  );
}
