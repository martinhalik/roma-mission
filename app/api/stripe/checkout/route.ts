import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { CURRENCIES, isDonationCurrency, resolveCharge, type DonationCurrency } from "@/lib/donations";
import { minorUnitsFromNumber } from "@/lib/donation-amount";
import {
  countryOverrideAllowed,
  GEO_COUNTRY_COOKIE,
  resolveVisitorCountry,
} from "@/lib/geo";
import { beginning, type Beginning } from "@/lib/go-on";
import { DICTIONARIES } from "@/lib/i18n";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/locales";
import { buildPath } from "@/lib/i18n/routes";
import { giftMetadata } from "@/lib/gift-source";
import { createStripeClient } from "@/lib/stripe-server";

const stripe = createStripeClient();

// Preset amounts live in lib/donations.ts and are rendered by DonationModal.
// Every amount, preset or custom, is an inline price_data line item. Legacy
// USD Prices (lookup_key monthly_donation_<amount>) are not queried.
const DONATION_DESCRIPTION =
  "Supporting Orthodox mission to Roma communities in Eastern Europe";

type LineItem = Stripe.Checkout.SessionCreateParams.LineItem;

function visitorCountry(req: NextRequest): string | null {
  return resolveVisitorCountry({
    headerCountry: req.headers.get("x-vercel-ip-country"),
    queryCountry: req.nextUrl.searchParams.get("country"),
    cookieCountry: req.cookies.get(GEO_COUNTRY_COOKIE)?.value ?? null,
    allowOverride: countryOverrideAllowed(),
  });
}

const MONTHLY = { name: "Monthly Donation — Roma Mission", description: DONATION_DESCRIPTION };

function buildMonthlyLineItem(unitAmount: number, currency: DonationCurrency, words = MONTHLY): LineItem {
  return {
    price_data: {
      currency,
      product_data: words,
      unit_amount: unitAmount,
      recurring: { interval: "month" },
    },
    quantity: 1,
  };
}

function buildOneTimeLineItem(unitAmount: number, currency: DonationCurrency): LineItem {
  return {
    price_data: {
      currency,
      product_data: {
        name: "One-Time Donation — Roma Mission",
        description: DONATION_DESCRIPTION,
      },
      unit_amount: unitAmount,
    },
    quantity: 1,
  };
}

/**
 * A monthly gift that goes on from a one-off one (lib/go-on.ts): the e-mail is filled in and the first one is taken a month after
 * that gift. In the currency they gave in, whatever the page's language charges otherwise.
 */
async function goOn(body: Record<string, unknown>): Promise<NextResponse> {
  const { amount, currency } = body;
  const minor = typeof amount === "number" ? minorUnitsFromNumber(amount) : { ok: false as const };
  if (body.isMonthly !== true || !isDonationCurrency(currency) || !minor.ok || minor.minor < CURRENCIES[currency].minimum * 100) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const begun = await beginning(stripe, body);
  if ("error" in begun) return NextResponse.json({ error: begun.error }, { status: begun.status });

  const locale = typeof body.locale === "string" && isLocale(body.locale) ? body.locale : DEFAULT_LOCALE;
  const { label, title } = DICTIONARIES[locale].thankYou.goOn;
  const metadata = { ...giftMetadata(locale, body.from), offer: begun.back ? "own-page" : "thank-you" };
  const baseUrl = process.env.NEXT_PUBLIC_URL ?? "http://localhost:3000";
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [buildMonthlyLineItem(minor.minor, currency, { name: `${label} — Roma Mission`, description: title })],
    customer_email: begun.email,
    // the sum on the button, not the same money in the currency of the visitor's country
    adaptive_pricing: { enabled: false },
    metadata,
    subscription_data: { metadata, ...firstLater(begun) },
    ...(begun.back
      ? { ui_mode: "hosted" as const, locale: STRIPE_LOCALE[locale] ?? "auto", success_url: `${baseUrl}${begun.back}?gift=started`, cancel_url: `${baseUrl}${begun.back}` }
      : { ui_mode: "embedded" as const, return_url: thankYouAddress(baseUrl, locale) }),
  });
  return NextResponse.json(begun.back ? { url: session.url } : { clientSecret: session.client_secret });
}

const firstLater = ({ at }: Beginning) => (at === null ? {} : { billing_cycle_anchor: at, proration_behavior: "none" as const });

// The mail and the giver's own page speak these three; Stripe's page follows them.
const STRIPE_LOCALE: Partial<Record<Locale, "sk" | "cs" | "en">> = { sk: "sk", cs: "cs", en: "en" };

/** The thank-you page with the number of the payment, by which it knows whether to offer a monthly gift. */
const thankYouAddress = (baseUrl: string, locale: Locale): string => `${baseUrl}${buildPath(locale, "thankYou")}?session_id={CHECKOUT_SESSION_ID}`;

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (body.after !== undefined || body.begin !== undefined) return goOn(body);
  const resolved = resolveCharge({
    locale: body.locale,
    currency: body.currency,
    country: visitorCountry(req),
    amount: body.amount,
  });

  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
  }

  const baseUrl = process.env.NEXT_PUBLIC_URL ?? "http://localhost:3000";
  const unitAmount = resolved.minor;
  const lineItem = body.isMonthly
    ? buildMonthlyLineItem(unitAmount, resolved.currency)
    : buildOneTimeLineItem(unitAmount, resolved.currency);
  const metadata = giftMetadata(resolved.locale ?? DEFAULT_LOCALE, body.from);

  const session = await stripe.checkout.sessions.create({
    ui_mode: "embedded",
    mode: body.isMonthly ? "subscription" : "payment",
    line_items: [lineItem],
    return_url: thankYouAddress(baseUrl, resolved.locale ?? DEFAULT_LOCALE),
    metadata,
    ...(body.isMonthly ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } }),
  });

  return NextResponse.json({ clientSecret: session.client_secret });
}
