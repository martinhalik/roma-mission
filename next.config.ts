import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // News to the people who gave: KRM Hub writes the page, this address shows it (Martin, 23 Dec 2026).
  async rewrites() {
    return [{ source: "/updates/:slug", destination: "https://krm-hub.vercel.app/api/updates/:slug" }];
  },
  async redirects() {
    return [
      {
        source: "/donate",
        destination: "/get-involved",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
