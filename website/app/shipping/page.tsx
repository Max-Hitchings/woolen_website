import type { Metadata } from "next";
import ContentPageShell, { ContentSection } from "@/components/content-page-shell";

export const metadata: Metadata = {
  title: "Shipping | Woolen",
  description:
    "Shipping information for Woolen products. UK and international delivery details.",
};

export default function ShippingPage() {
  return (
    <ContentPageShell
      title="Shipping"
      subtitle="We haven’t launched yet. This applies once orders open."
    >
      <ContentSection title="UK delivery">
        <p>
          Standard delivery across the UK is free on all orders. We dispatch within 1–2 working days, with delivery
          typically arriving within 3–5 working days via Royal Mail Tracked.
        </p>
        <p>
          Express delivery is available at checkout for next-day delivery on orders placed before 2pm on weekdays.
        </p>
      </ContentSection>
      <ContentSection title="Rest of world">
        <p>
          We ship to Europe, the US, Canada, and Australia. International delivery typically takes 5–10 working days
          depending on your location. Shipping costs are calculated at checkout.
        </p>
        <p>
          Please note that international orders may be subject to local customs duties and taxes, which are the
          responsibility of the recipient.
        </p>
      </ContentSection>
      <ContentSection title="Tracking">
        <p>
          You will receive a confirmation email with tracking details once your order has been dispatched. If you have any
          questions about your delivery, contact us at <a href="mailto:hello@wearwoolen.com">hello@wearwoolen.com</a>.
        </p>
      </ContentSection>
    </ContentPageShell>
  );
}
