import type { NextConfig } from "next";

const cache = (value: string) => [{ key: "Cache-Control", value }];

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.0.15"],
  headers: async () => [
    // Pictures keep their names when they change, so they are checked again after a day.
    { source: "/:dir(hero|home|hat)/:file*", headers: cache("public, max-age=86400, stale-while-revalidate=604800") },
    { source: "/hat/:file(.*\\.usdz)", headers: [{ key: "Content-Type", value: "model/vnd.usdz+zip" }] },
    { source: "/hat/:file(.*\\.glb)", headers: [{ key: "Content-Type", value: "model/gltf-binary" }] },
    // Films are named after their content.
    { source: "/hero/:file(.*\\.film)", headers: cache("public, max-age=31536000, immutable") },
  ],
  images: { formats: ["image/avif", "image/webp"] },
};

export default nextConfig;
