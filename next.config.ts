import type { NextConfig } from "next";

const cache = (value: string) => [{ key: "Cache-Control", value }];

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.0.15"],
  headers: async () => [
    // Pictures keep their names when they change, so they are checked again after a day.
    { source: "/:dir(hero|home)/:file*", headers: cache("public, max-age=86400, stale-while-revalidate=604800") },
    // Films are named after their content.
    { source: "/hero/:file(.*\\.film)", headers: cache("public, max-age=31536000, immutable") },
    // The site as it was before the speed work, for comparing: see docs/context/RECENT_DECISIONS.md.
    { source: "/before/:file*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
    { source: "/before/_next/static/:file*", headers: cache("public, max-age=31536000, immutable") },
  ],
  rewrites: async () => [{ source: "/before/:page*", destination: "/before/:page*/index.html" }],
  images: { formats: ["image/avif", "image/webp"] },
};

export default nextConfig;
