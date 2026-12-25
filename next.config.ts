import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // News to the people who gave: KRM Hub writes the page, this address shows it (Martin, 23 Dec 2026).
  async rewrites() {
    return [
      { source: "/updates/:slug", destination: "https://krm-hub.vercel.app/api/updates/:slug" },
      // A donor's own page and their summary of a year (Martin, 25 Dec 2026): only their own mail holds the address.
      { source: "/my-page/:token", destination: "https://krm-hub.vercel.app/api/donor/:token" },
      { source: "/my-page/:token/:year(20\\d{2})", destination: "https://krm-hub.vercel.app/api/donor/:token/:year" },
    ];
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
