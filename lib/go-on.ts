import type Stripe from "stripe";

// Whoever has just given once is asked to go on every month (Martin, 31 Dec 2026: "make it easy to start giving monthly after
// each donate"): on the thank-you page here (GoOnMonthly), and from KRM Hub in the mail after the gift and on the giver's own
// page. Nothing is taken on the day itself, the first monthly gift comes a month after the one they gave. Nobody whose e-mail has
// a monthly gift at Stripe is asked, and nobody at all until Martin opens it in the hub. krm.sk does the same (its
// api/stripe/offer.js and checkout.js): change both together.

const HUB = "https://hub.krm.sk/api/donor/offer";
const DAY_MS = 86_400_000;

/** The same day a month later, the last day of a shorter month: "2027-01-31" gives "2027-02-28". */
export function monthAfter(day: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month, Math.min(date, new Date(Date.UTC(year, month + 1, 0)).getUTCDate()))).toISOString().slice(0, 10);
}

/**
 * The moment on that day Stripe takes the first monthly gift, in seconds; null when the day is none, too near for a payment page
 * that may stay open for a day, or further than a month away, which Stripe refuses.
 */
export function firstAt(day: string, now = Date.now()): number | null {
  const wanted = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T05:00:00Z`) : NaN;
  const today = new Date(now).toISOString();
  const month = Date.parse(monthAfter(today.slice(0, 10)) + today.slice(10)) - 60_000;
  if (!(wanted > now + 1.2 * DAY_MS) || wanted > month + DAY_MS / 4) return null;
  return Math.floor(Math.min(wanted, month) / 1000);
}

export type Given = { email: string; currency: string; first: string };
export type Begun = { amount: number; currency: string; first: string };
/** `begun`: it was not a one-off gift but a monthly one that has just been set up, its first payment still to come. */
type Found = { given: Given } | { begun: Begun } | { none: "monthly" | "late" | "not_paid" };

const isPayment = (id: string): boolean => /^pi_[A-Za-z0-9]{10,200}$/.test(id);
/** What Stripe gives the payer back: the number of a checkout, or of a payment by Apple Pay or Google Pay. */
export const isGiftId = (id: unknown): id is string => typeof id === "string" && (/^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(id) || isPayment(id));

/** The gift of the last day behind that number. It may be passed on with the page's address, and the payment form shows the e-mail. */
export async function giftOf(stripe: Stripe, id: string): Promise<Found> {
  const given = (email: string | null | undefined, currency: string | null, created: number): Found => {
    if (!email || !currency) return { none: "not_paid" };
    if (Date.now() - created * 1000 > DAY_MS) return { none: "late" };
    return { given: { email, currency, first: monthAfter(new Date(created * 1000).toISOString().slice(0, 10)) } };
  };
  if (isPayment(id)) {
    const payment = await stripe.paymentIntents.retrieve(id, { expand: ["latest_charge"] });
    const charge = payment.latest_charge && typeof payment.latest_charge === "object" ? payment.latest_charge : null;
    return payment.status === "succeeded" ? given(charge?.billing_details.email, payment.currency, payment.created) : { none: "not_paid" };
  }
  const session = await stripe.checkout.sessions.retrieve(id, { expand: ["subscription"] });
  if (session.mode === "subscription") {
    const plan = typeof session.subscription === "object" ? session.subscription : null;
    const minor = plan?.items.data[0]?.price.unit_amount;
    if (session.payment_status !== "no_payment_required" || !plan || !minor) return { none: "monthly" };
    return { begun: { amount: minor / 100, currency: plan.currency, first: new Date(plan.billing_cycle_anchor * 1000).toISOString().slice(0, 10) } };
  }
  return session.payment_status === "paid" ? given(session.customer_details?.email, session.currency, session.created) : { none: "not_paid" };
}

/** Whether a monthly gift at Stripe has this e-mail. Throws when Stripe does not say. */
export async function givesMonthly(stripe: Stripe, email: string): Promise<boolean> {
  let after: string | undefined;
  do {
    const list = await stripe.subscriptions.list({ limit: 100, expand: ["data.customer"], ...(after ? { starting_after: after } : {}) });
    if (list.data.some(({ customer }) => typeof customer === "object" && "email" in customer && customer.email?.toLowerCase() === email.toLowerCase())) return true;
    after = list.has_more ? list.data.at(-1)?.id : undefined;
  } while (after);
  return false;
}

/** Martin's yes, kept in the hub. No answer is no yes. */
export async function isOpen(): Promise<boolean> {
  try {
    const answer = await fetch(HUB, { signal: AbortSignal.timeout(1500), cache: "no-store" });
    return ((await answer.json()) as { open?: unknown }).open === true;
  } catch {
    return false;
  }
}

/** Who begins, when the first one is taken (null: at once) and which page of theirs it returns to (null: the thank-you page). */
export type Beginning = { email: string; at: number | null; back: string | null };
const OWN_PAGE = /^\/my-page\/[\w-]{44}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@.]{2,}$/;

/**
 * `after`, the number of the gift just given, from the thank-you page; or `begin`, from KRM Hub for a sum tapped in a mail or on
 * the giver's own page. Never a payment at once when a day was promised.
 */
export async function beginning(stripe: Stripe, { after, begin }: { after?: unknown; begin?: unknown }): Promise<Beginning | { error: string; status: number }> {
  if (after !== undefined) {
    if (!isGiftId(after)) return { error: "bad_request", status: 400 };
    try {
      const found = await giftOf(stripe, after);
      if (!("given" in found) || (await givesMonthly(stripe, found.given.email))) return { error: "not_offered", status: 409 };
      return { email: found.given.email, at: firstAt(found.given.first), back: null };
    } catch (error) {
      console.error("the gift to go on from was not read", error instanceof Error ? error.message : "");
      return { error: "stripe_failed", status: 502 };
    }
  }
  const { email, first, back } = (begin ?? {}) as Record<string, unknown>;
  const at = typeof first === "string" ? firstAt(first) : null;
  if (typeof email !== "string" || !EMAIL.test(email) || typeof back !== "string" || !OWN_PAGE.test(back) || (first !== null && at === null)) return { error: "bad_request", status: 400 };
  return { email, at, back };
}
