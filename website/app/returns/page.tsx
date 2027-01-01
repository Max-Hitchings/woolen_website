import type { Metadata } from "next";
import ContentPageShell, { ContentSection } from "@/components/content-page-shell";

export const metadata: Metadata = {
  title: "Returns | Woolen",
  description:
    "Our returns policy. 30-day returns on unused items in original packaging.",
};

export default function ReturnsPage() {
  return (
    <ContentPageShell
      title="Returns"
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
    </ContentPageShell>
  );
}
