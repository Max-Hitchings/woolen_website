import type { Metadata } from "next";
import ContentPageShell, { ContentSection } from "@/components/content-page-shell";

export const metadata: Metadata = {
  title: "Contact | Woolen",
  description:
    "Get in touch with Woolen. We respond within 24 hours on weekdays.",
};

export default function ContactPage() {
  return (
    <ContentPageShell
      title="Get in touch"
      subtitle="Whether you have a question about our products, your waitlist position, or anything else, we are happy to help."
      showWaitlist={false}
    >
      <ContentSection title="Email">
        <p><a href="mailto:hello@wearwoolen.com">hello@wearwoolen.com</a></p>
        <p>We respond within 24 hours on weekdays.</p>
      </ContentSection>
    </ContentPageShell>
  );
}
