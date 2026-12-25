import type { Metadata } from "next";
import Image from "next/image";
import ContentPageShell, { ContentSection, Figures } from "@/components/content-page-shell";

export const metadata: Metadata = {
  title: "Our Materials | Woolen",
  description:
    "100% merino wool felt. No synthetics, no metal, no shortcuts. Every material in a Woolen product is sauna-safe and built to last.",
};

export default function OurMaterialsPage() {
  return (
    <ContentPageShell
      title="Our materials"
      subtitle="Every component is chosen for a reason. Nothing synthetic, nothing that compromises in heat."
    >
      <ContentSection title="100% merino wool">
        <p>
          We use responsibly sourced merino wool with full supply chain traceability. Merino is naturally
          temperature-regulating, antibacterial, and moisture-wicking — properties that are impossible to replicate with
          synthetics and essential in a sauna environment.
        </p>
        <p>
          The wool is rated safe well beyond the temperatures any sauna produces. It will not melt, deform, or release
          harmful compounds. It simply does what it has evolved to do — regulate temperature.
        </p>
        <Figures
          items={[
            { value: "100%", label: "merino wool — no blends, no synthetics" },
            { value: "280°C", label: "wool ignition point — far above any sauna temperature" },
          ]}
        />
      </ContentSection>
      <ContentSection title="Wet-felted, not woven">
        <p>
          Our hats are made through wet felting — a process where wool fibres are interlocked using heat, moisture, and
          pressure. The result is a dense material that holds its shape and maintains its structure through repeated use.
          The brim is then folded under and stitched once, all the way round.
        </p>
        <Image
          src="/home/brim.webp"
          width={2000}
          height={1125}
          sizes="(min-width: 760px) 40vw, 100vw"
          alt="The front of the hat, close up, with the woolen wordmark and the stitched brim"
        />
        <p>
          The density of the felt is calibrated to balance insulation with breathability. Too thin and it fails to
          protect. Too thick and it becomes uncomfortable. We tested extensively to arrive at the right weight for
          sustained sauna use.
        </p>
      </ContentSection>
      <ContentSection title="What we leave out">
        <p>
          No elastic bands. No polyester lining. No metal eyelets or rivets. No plastic labels. Every component of a
          Woolen hat is safe to use in extreme heat.
        </p>
        <p>
          This is a deliberate constraint. Metal heats up and can burn skin. Elastic degrades in heat and loses shape.
          Synthetics off-gas. We removed everything that does not belong in a sauna, and kept everything that does.
        </p>
      </ContentSection>
    </ContentPageShell>
  );
}
