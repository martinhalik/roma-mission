import type { MetadataRoute } from "next";
import { LOCALES, DEFAULT_LOCALE } from "@/lib/i18n";
import { ROUTE_KEYS, buildPath } from "@/lib/i18n/routes";
import { filmPath } from "@/lib/film";
import { FILMS } from "@/lib/films";

const SITE_URL =
  process.env.NEXT_PUBLIC_URL ?? "https://romamission.eu";

// Lower priority / less frequent updates for utility pages.
const LOW_PRIORITY = new Set(["privacy", "terms", "thankYou"]);
// Flagship content — the reason much of the site's search traffic arrives.
const HIGH_PRIORITY = new Set(["liturgy", "liturgyText", "heritage"]);
const NOINDEX = new Set(["thankYou"]);

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];

  for (const routeKey of ROUTE_KEYS) {
    if (NOINDEX.has(routeKey)) continue;

    // hreflang alternates pointing at every locale's canonical for this route.
    const languages: Record<string, string> = {};
    for (const l of LOCALES) {
      languages[l.code] = `${SITE_URL}${buildPath(l.code, routeKey)}`;
    }
    languages["x-default"] = `${SITE_URL}${buildPath(DEFAULT_LOCALE, routeKey)}`;

    for (const loc of LOCALES) {
      entries.push({
        url: `${SITE_URL}${buildPath(loc.code, routeKey)}`,
        lastModified: new Date(),
        changeFrequency:
          routeKey === "home"
            ? "weekly"
            : LOW_PRIORITY.has(routeKey)
            ? "yearly"
            : "monthly",
        priority:
          routeKey === "home"
            ? 1.0
            : LOW_PRIORITY.has(routeKey)
            ? 0.2
            : HIGH_PRIORITY.has(routeKey)
            ? 0.9
            : 0.7,
        alternates: { languages },
      });
    }
  }

  // Films have a page only in the language of their subtitles.
  for (const film of FILMS) {
    entries.push({
      url: `${SITE_URL}${filmPath(film)}`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    });
  }

  return entries;
}
