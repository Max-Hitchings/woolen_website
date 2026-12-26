import type { Metadata } from "next";
import { Suspense } from "react";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import JoinDialog from "@/components/join-dialog";
import MetaPixel from "@/components/meta-pixel";
import { SPEED_TEST } from "@/lib/speed-test";
import { BEFORE_REACT } from "@/lib/before-react";
import { RETRY_SCRIPTS } from "@/lib/retry-scripts";
import "./globals.css";

const cormorantGaramond = Cormorant_Garamond({
  variable: "--font-cormorant-garamond",
  subsets: ["latin"],
  weight: ["300", "400"],
  display: "swap",
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  // Link previews need full addresses for app/opengraph-image.jpg.
  metadataBase: new URL("https://wearwoolen.com"),
  title: "Woolen — Made for Modern Rituals",
  description:
    "Premium merino wool sauna hats. Protect your hair, skin and health. Extend every session.",
  icons: {
    icon: "/icon.svg",
  },
  openGraph: {
    title: "Woolen — Made for Modern Rituals",
    description:
      "Premium merino wool sauna hats. Protect your hair, skin and health. Extend every session.",
    type: "website",
    locale: "en_GB",
    siteName: "Woolen",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const metaPixelId = process.env.META_PIXEL_ID;

  return (
    <html
      lang="en"
      className={`${cormorantGaramond.variable} ${dmSans.variable}`}
    >
      <head>
        {/* In the body it would wait for the stylesheets. */}
        <script dangerouslySetInnerHTML={{ __html: BEFORE_REACT }} />
        <script dangerouslySetInnerHTML={{ __html: RETRY_SCRIPTS }} />
      </head>
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: SPEED_TEST("BEFORE") }} />
        <Suspense fallback={null}>
          <MetaPixel pixelId={metaPixelId} />
        </Suspense>
        {children}
        <JoinDialog />
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
