// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A one-off gift that goes on every month (lib/go-on.ts): whom the thank-you page asks, and when the first one is taken.
const stripe = vi.hoisted(() => ({ create: vi.fn(), session: vi.fn(), payment: vi.fn(), subscriptions: vi.fn() }));
vi.mock("stripe", () => ({
  default: vi.fn().mockImplementation(function () {
    return { checkout: { sessions: { create: stripe.create, retrieve: stripe.session } }, paymentIntents: { retrieve: stripe.payment }, subscriptions: { list: stripe.subscriptions } };
  }),
}));
const { POST: checkout } = await import("../../../app/api/stripe/checkout/route");
const { POST: offer } = await import("../../../app/api/stripe/offer/route");
const { firstAt, monthAfter } = await import("../../../lib/go-on");

const NOW = Date.parse("2026-12-31T14:00:00Z");
const SESSION = "cs_live_a1B2c3D4e5F6";
const PAGE = `/my-page/${"a".repeat(44)}`;
const paid = (more: object = {}) => ({ mode: "payment", payment_status: "paid", currency: "czk", created: NOW / 1000 - 30, customer_details: { email: "Jana@Example.org" }, ...more });
const post = async (handler: (req: NextRequest) => Promise<Response>, body: unknown) => {
  const answer = await handler(new NextRequest("http://localhost:3000/api/stripe/x", { method: "POST", body: JSON.stringify(body) }));
  return { status: answer.status, body: await answer.json() };
};
const giving = (...emails: string[]) => stripe.subscriptions.mockResolvedValue({ has_more: false, data: emails.map((email, n) => ({ id: `sub_${n}`, customer: { email } })) });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_URL = "https://www.romamission.eu";
  stripe.create.mockResolvedValue({ client_secret: "cs_secret", url: "https://checkout.stripe.com/c/pay/cs_new" });
  stripe.session.mockResolvedValue(paid());
  giving("somebody@example.org");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ open: true })));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("when the first monthly gift is taken", () => {
  it("is the same day a month later, the last day of a shorter month", () => {
    expect(["2026-12-31", "2027-01-31", "2028-01-30", "2027-02-28"].map(monthAfter)).toEqual(["2027-01-31", "2027-02-28", "2028-02-29", "2027-03-28"]);
  });

  it("is within the month Stripe allows, and never while a payment page may still be open", () => {
    const at = (day: string, now: string) => { const found = firstAt(day, Date.parse(now)); return found && new Date(found * 1000).toISOString(); };
    expect(at("2027-01-31", "2026-12-31T14:00:00Z")).toBe("2027-01-31T05:00:00.000Z");
    expect(at("2027-01-31", "2026-12-31T02:00:00Z")).toBe("2027-01-31T01:59:00.000Z");
    for (const day of ["2027-01-01", "2026-12-01", "2027-02-02", "2027-13-45", "tomorrow"]) expect(at(day, "2026-12-31T14:00:00Z")).toBeNull();
  });
});

describe("POST /api/stripe/offer", () => {
  it("asks whoever has just given once, in the currency they gave in, and says nothing about them", async () => {
    expect(await post(offer, { gift: SESSION })).toEqual({ status: 200, body: { offer: { first: "2027-01-31", currency: "czk" } } });
    expect(fetch).toHaveBeenCalledWith("https://hub.krm.sk/api/donor/offer", expect.anything());
  });

  it("knows a gift by Apple Pay or Google Pay by its payment", async () => {
    stripe.payment.mockResolvedValue({ status: "succeeded", currency: "usd", created: NOW / 1000, latest_charge: { billing_details: { email: "jana@example.org" } } });
    expect((await post(offer, { gift: "pi_3Sabcdefghijkl" })).body).toEqual({ offer: { first: "2027-01-31", currency: "usd" } });
    stripe.payment.mockResolvedValue({ status: "requires_action", currency: "usd", created: NOW / 1000, latest_charge: null });
    expect((await post(offer, { gift: "pi_3Sabcdefghijkl" })).body).toEqual({ offer: null, why: "not_paid" });
  });

  it("does not ask who gives every month, an older gift, or anyone when Stripe or the hub does not say yes", async () => {
    const why = async () => (await post(offer, { gift: SESSION })).body.why;
    giving("jana@example.org");
    expect(await why()).toBe("monthly");
    giving();
    stripe.session.mockResolvedValue(paid({ created: NOW / 1000 - 2 * 86_400 }));
    expect(await why()).toBe("late");
    stripe.session.mockResolvedValue(paid({ payment_status: "unpaid" }));
    expect(await why()).toBe("not_paid");
    stripe.session.mockResolvedValue(paid());
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ open: false })));
    expect(await why()).toBe("closed");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect(await why()).toBe("closed");
    stripe.subscriptions.mockRejectedValue(new Error("no permission"));
    expect(await why()).toBe("stripe");
    expect((await post(offer, { gift: "../customers" })).status).toBe(400);
  });

  it("says the sum and the day of a monthly gift that has just been set up", async () => {
    stripe.session.mockResolvedValue({ mode: "subscription", payment_status: "no_payment_required", subscription: { currency: "czk", billing_cycle_anchor: Date.parse("2027-01-31T05:00:00Z") / 1000, items: { data: [{ price: { unit_amount: 30000 } }] } } });
    expect((await post(offer, { gift: SESSION })).body).toEqual({ begun: { amount: 300, currency: "czk", first: "2027-01-31" } });
    stripe.session.mockResolvedValue({ mode: "subscription", payment_status: "paid", subscription: null });
    expect((await post(offer, { gift: SESSION })).body).toEqual({ offer: null, why: "monthly" });
  });
});

describe("POST /api/stripe/checkout, going on from a gift", () => {
  it("fills in the e-mail and takes nothing today", async () => {
    expect((await post(checkout, { after: SESSION, amount: 300, currency: "czk", isMonthly: true, locale: "en" })).body).toEqual({ clientSecret: "cs_secret" });
    const made = stripe.create.mock.calls[0]![0];
    expect(made).toMatchObject({
      mode: "subscription", ui_mode: "embedded", customer_email: "Jana@Example.org",
      return_url: "https://www.romamission.eu/en/thank-you?session_id={CHECKOUT_SESSION_ID}",
      subscription_data: { billing_cycle_anchor: Date.parse("2027-01-31T05:00:00Z") / 1000, proration_behavior: "none", metadata: { site: "romamission.eu", lang: "en", offer: "thank-you" } },
    });
    // in crowns, though this page would charge dollars or euros
    expect(made.line_items[0].price_data).toMatchObject({ currency: "czk", unit_amount: 30000, recurring: { interval: "month" } });
  });

  it("opens no payment when a day was promised and cannot be kept", async () => {
    const body = { after: SESSION, amount: 300, currency: "czk", isMonthly: true, locale: "cs" };
    giving("jana@example.org");
    expect((await post(checkout, body)).status).toBe(409);
    giving();
    stripe.session.mockResolvedValue(paid({ created: NOW / 1000 - 2 * 86_400 }));
    expect((await post(checkout, body)).status).toBe(409);
    stripe.session.mockRejectedValue(new Error("down"));
    expect((await post(checkout, body)).status).toBe(502);
    for (const wrong of [{ after: 5 }, { isMonthly: false }, { currency: "gbp" }, { amount: 1 }, { amount: "300" }]) expect((await post(checkout, { ...body, ...wrong })).status).toBe(400);
    expect(stripe.create).not.toHaveBeenCalled();
  });

  it("gives the hub Stripe's own page for a sum tapped in a mail, which returns to the giver's", async () => {
    const begin = { email: "jana@example.org", first: "2027-01-20", back: PAGE };
    expect((await post(checkout, { begin, amount: 300, currency: "czk", isMonthly: true, locale: "cs" })).body).toEqual({ url: "https://checkout.stripe.com/c/pay/cs_new" });
    expect(stripe.create.mock.calls[0]![0]).toMatchObject({
      ui_mode: "hosted", locale: "cs", customer_email: "jana@example.org", success_url: `https://www.romamission.eu${PAGE}?gift=started`, cancel_url: `https://www.romamission.eu${PAGE}`,
      subscription_data: { billing_cycle_anchor: Date.parse("2027-01-20T05:00:00Z") / 1000, metadata: { offer: "own-page" } },
    });
    // in their language, as the page they came from
    expect(stripe.create.mock.calls[0]![0].line_items[0].price_data.product_data).toEqual({ name: "Měsíční dar — Roma Mission", description: "Pomáhejte dětem každý měsíc" });
    // a month after the last gift is over: taken at once
    await post(checkout, { begin: { ...begin, first: null }, amount: 300, currency: "czk", isMonthly: true, locale: "cs" });
    expect(stripe.create.mock.calls[1]![0].subscription_data).not.toHaveProperty("billing_cycle_anchor");
    for (const wrong of [{ back: "https://evil.example/" }, { back: `//evil.example${PAGE}` }, { back: undefined }, { email: "jana" }, { first: "2026-12-31" }, { first: undefined }])
      expect((await post(checkout, { begin: { ...begin, ...wrong }, amount: 300, currency: "czk", isMonthly: true, locale: "cs" })).status).toBe(400);
    expect(stripe.create).toHaveBeenCalledTimes(2);
  });
});
