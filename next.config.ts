import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // A customer signs each box separately, so a contract can carry many signature pictures.
    // Vercel accepts up to 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // The proxy sends signed-out users on to /login.
    return [{ source: "/", destination: "/jobs", permanent: false }];
  },
};

export default nextConfig;
