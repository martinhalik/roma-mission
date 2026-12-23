// Where a gift came from (Martin, 23 Dec 2026: "we need to track the source (YouTube, if it was a campaign and what
// campaign, or email etc.)", "or if from zivotysvatych etc."). The page reads it from its own address, or from the site
// that linked here, and sends it with the payment; KRM Hub shows it beside the gift. Nothing is kept on the device, and
// the number of an advert's click never goes along. krm.sk does the same (its public/live.js, krmFrom).

export interface GiftSource {
  utm_source: string;
  utm_medium?: string;
  utm_campaign?: string;
}

const CLICKS = ["gad_source", "gad_campaignid", "gclid", "gbraid", "wbraid"];
const OURS = /(^|\.)(romamission\.eu|stripe\.com)$/;

/** The campaign named in the address, a Google or Facebook click, else the site before this one. */
export function readSource(search: string, referrer: string): GiftSource | null {
  const query = new URLSearchParams(search);
  const named = query.get("utm_source");
  if (named) return { utm_source: named, utm_medium: query.get("utm_medium") ?? undefined, utm_campaign: query.get("utm_campaign") ?? undefined };
  if (CLICKS.some((key) => query.get(key))) return { utm_source: "google-ads", utm_medium: "cpc", utm_campaign: query.get("gad_campaignid") ?? undefined };
  if (query.get("fbclid")) return { utm_source: "facebook", utm_medium: "social" };
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    return host && !OURS.test(host) ? { utm_source: host, utm_medium: "referral" } : null;
  } catch {
    return null;
  }
}

// Read once, as the site opens: going from page to page changes the address, not where the visitor came from.
const came = typeof window === "undefined" ? null : readSource(window.location.search, document.referrer);

/** What the page sends with a payment; undefined when it is not known, so the request stays as it was. */
export const giftSource = (): GiftSource | undefined => came ?? undefined;

const LABELS = ["utm_source", "utm_medium", "utm_campaign"] as const;

/** The labels as Stripe keeps them: these three alone, plain and short, whatever the page sent. */
export function sourceMetadata(from: unknown): Record<string, string> {
  const given = (from && typeof from === "object" ? from : {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const key of LABELS) {
    const value = given[key];
    const clean = typeof value === "string" ? value.replace(/[^\p{L}\p{N} ._:/~-]+/gu, " ").trim().slice(0, 80) : "";
    if (clean) out[key] = clean;
  }
  return out;
}

/**
 * What every payment says of itself: this site (Stripe's account is shared with krm.sk) and the language it was given in,
 * so KRM Hub's short mail to the giver is the right one (Martin, 23 Dec 2026), then where the giver came from.
 */
export const giftMetadata = (locale: string, from: unknown): Record<string, string> => ({ site: "romamission.eu", lang: locale, ...sourceMetadata(from) });
