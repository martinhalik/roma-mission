import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // News to the people who gave: KRM Hub writes the page, this address shows it (Martin, 23 Dec 2026).
  async rewrites() {
    return [
      { source: "/updates/:slug", destination: "https://hub.krm.sk/api/updates/:slug" },
      // A donor's own page and their summary of a year (Martin, 25 Dec 2026): only their own mail holds the address.
      { source: "/my-page/:token", destination: "https://hub.krm.sk/api/donor/:token" },
      { source: "/my-page/:token/:year(20\\d{2})", destination: "https://hub.krm.sk/api/donor/:token/:year" },
      // Without a key: a monthly giver asks for the link with their email, to change, skip or stop the gift (Martin, 31 Dec 2026).
      { source: "/:lang(en|sk|cs)/my-page", destination: "https://hub.krm.sk/api/donor?site=roma&language=:lang" },
      { source: "/:lang(de|el|ro|ru|sr|mk)/my-page", destination: "https://hub.krm.sk/api/donor?site=roma&language=en" },
      // What a giver passes on, a photo of the children, and the page where they change its words first (Martin, 28 Dec 2026).
      { source: "/:lang(en|sk|cs)/children/:at*", destination: "https://hub.krm.sk/api/share/roma/:lang/seen/:at*" },
      { source: "/:lang(en|sk|cs)/send/:at*", destination: "https://hub.krm.sk/api/share/roma/:lang/send/:at*" },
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
