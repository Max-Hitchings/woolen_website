import type { Metadata } from "next";
import ContentPageShell, { ContentSection } from "@/components/content-page-shell";

export const metadata: Metadata = {
  title: "Returns & Exchanges | Woolen",
  description:
    "Our returns and exchange policy. 30-day returns on unused items in original packaging.",
};

export default function ReturnsPage() {
  return (
    <ContentPageShell
      title="Returns & exchanges"
      subtitle="We haven’t launched yet. This applies once orders open."
    >
      <ContentSection title="30-day return policy">
        <p>
          If you are not satisfied with your purchase, you may return it within 30 days of delivery for a full refund.
          Items must be unused, in their original condition, and in the original packaging.
        </p>
        <p>
          To initiate a return, email us at <a href="mailto:hello@wearwoolen.com">hello@wearwoolen.com</a> with your order
          number and we will provide return instructions. Refunds are processed within 5–7 working days of receiving the
          returned item.
        </p>
      </ContentSection>
      <ContentSection title="Exchanges">
        <p>
          If you would like to exchange your item, email us at <a href="mailto:hello@wearwoolen.com">hello@wearwoolen.com</a>{" "}
          and we will arrange the exchange. We cover return shipping costs on all exchanges within the UK. International
          exchange shipping is calculated on a case-by-case basis.
        </p>
      </ContentSection>
    </ContentPageShell>
  );
}
