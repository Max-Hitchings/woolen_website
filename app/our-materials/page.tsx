import type { Metadata } from "next";
import ContentPageShell from "@/components/content-page-shell";

const description =
  "A felt body and simple detailing. The design choices behind the Woolen Sauna Hat.";

export const metadata: Metadata = {
  title: "Our Materials | Woolen",
  description,
  openGraph: { title: "Our Materials | Woolen", description },
};

export default function MaterialsPage() {
  return (
    <ContentPageShell sectionLabel="Woolen" title="Our materials">
      <section className="bg-off-white px-6 py-14">
        <h2 className="font-serif text-[26px] font-normal leading-[1.25] text-charcoal mb-5">
          Felt and finish
        </h2>
        <p className="text-sm font-light leading-[1.7] text-warm-brown max-w-lg">
          For the Woolen sauna hat, we’ve chosen felt for the body and kept the
          detailing simple.
        </p>
      </section>
    </ContentPageShell>
  );
}
