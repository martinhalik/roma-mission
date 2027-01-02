import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ThankYouPage from "../../app/[locale]/_components/ThankYouPage";
import LanguageProvider from "../../components/LanguageProvider";
import { DICTIONARIES } from "../../lib/i18n";
import { LOCALES } from "../../lib/i18n/locales";

vi.mock("@stripe/stripe-js", () => ({ loadStripe: vi.fn().mockResolvedValue({}) }));
vi.mock("@stripe/react-stripe-js", () => ({
  EmbeddedCheckout: () => <div data-testid="embedded-checkout" />,
  EmbeddedCheckoutProvider: ({ children, options }: { children: React.ReactNode; options: { clientSecret: string } }) => <div data-secret={options.clientSecret}>{children}</div>,
  Elements: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  PaymentRequestButtonElement: () => null,
  useStripe: () => null,
}));
vi.mock("../../components/Navbar", () => ({ default: () => null }));
vi.mock("../../components/Footer", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => "/en/thank-you", useRouter: () => ({ push: vi.fn() }) }));

const words = DICTIONARIES.en.thankYou.goOn;
let said: unknown;
let asked: { url: string; body: Record<string, unknown> }[];
const at = (query: string) => window.history.replaceState(null, "", `/en/thank-you${query}`);
const open = () => render(<LanguageProvider><ThankYouPage /></LanguageProvider>);

beforeEach(() => {
  asked = [];
  said = { offer: { first: "2027-01-31", currency: "usd" } };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    asked.push({ url, body: JSON.parse(String(init?.body ?? "{}")) });
    return Response.json(url.endsWith("/offer") ? said : { clientSecret: "cs_secret" });
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the thank-you page offers to go on every month", () => {
  it("shows three sums with the middle one picked, and opens the payment with the one tapped", async () => {
    at("?session_id=cs_live_a1B2c3D4e5F6");
    open();
    expect(await screen.findByText(words.title)).toBeInTheDocument();
    expect(asked[0]).toEqual({ url: "/api/stripe/offer", body: { gift: "cs_live_a1B2c3D4e5F6" } });
    // the number of the payment does not stay in an address that may be passed on
    expect(window.location.search).toBe("");
    expect(screen.getAllByRole("radio").map((one) => (one as HTMLInputElement).checked)).toEqual([false, true, false]);
    expect(screen.getByText("Your first monthly gift will be charged on January 31, 2027. Nothing more will be charged today. You can change or stop it yourself at any time.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Give $15 a month" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("radio")[2]!);
    fireEvent.click(screen.getByRole("button", { name: "Give $30 a month" }));
    expect(await screen.findByTestId("embedded-checkout")).toBeInTheDocument();
    expect(asked[1]).toMatchObject({ url: "/api/stripe/checkout", body: { after: "cs_live_a1B2c3D4e5F6", amount: 30, currency: "usd", isMonthly: true, locale: "en" } });
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("embedded-checkout")).not.toBeInTheDocument());
  });

  it("says what the sum picked costs in coffees where the giver is, and nothing where we do not know it", async () => {
    document.cookie = "geo_country=US";
    at("?session_id=cs_live_a1B2c3D4e5F6");
    const { unmount } = open();
    expect(await screen.findByTestId("coffee")).toHaveTextContent("For you, that is about 3 cups of coffee less a month.");
    fireEvent.click(screen.getAllByRole("radio")[0]!);
    expect(screen.getByTestId("coffee")).toHaveTextContent("For you, that is about 1 cup of coffee less a month.");
    unmount();
    document.cookie = "geo_country=; Max-Age=0";
    at("?session_id=cs_live_a1B2c3D4e5F6");
    open();
    await screen.findByTestId("go-on");
    expect(screen.queryByTestId("coffee")).not.toBeInTheDocument();
  });

  it("asks by the payment of Apple Pay or Google Pay too, and nobody without one", async () => {
    at("?payment=pi_3Sabcdefghijkl");
    const { unmount } = open();
    await screen.findByTestId("go-on");
    expect(asked[0]!.body).toEqual({ gift: "pi_3Sabcdefghijkl" });
    unmount();
    at("");
    open();
    expect(asked).toHaveLength(1);
    expect(screen.queryByTestId("go-on")).not.toBeInTheDocument();
  });

  it("is not there when it is closed or the answer comes late", async () => {
    at("?session_id=cs_live_a1B2c3D4e5F6");
    said = { offer: null, why: "closed" };
    const { unmount } = open();
    await waitFor(() => expect(screen.getByText(DICTIONARIES.en.thankYou.helpSpread).closest(".invisible")).toBeNull());
    expect(screen.queryByTestId("go-on")).not.toBeInTheDocument();
    unmount();

    vi.useFakeTimers();
    let answer: (value: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { answer = resolve; })));
    at("?session_id=cs_live_a1B2c3D4e5F6");
    open();
    const under = () => screen.getByText(DICTIONARIES.en.thankYou.helpSpread).closest(".invisible");
    expect(under()).not.toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(3100); });
    expect(under()).toBeNull();
    await act(async () => { answer(Response.json({ offer: { first: "2027-01-31", currency: "usd" } })); await vi.advanceTimersByTimeAsync(50); });
    expect(screen.queryByTestId("go-on")).not.toBeInTheDocument();
  });

  it("says when a payment does not open", async () => {
    at("?session_id=cs_live_a1B2c3D4e5F6");
    open();
    await screen.findByTestId("go-on");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "not_offered" }, { status: 409 })));
    fireEvent.click(screen.getByRole("button", { name: "Give $15 a month" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(DICTIONARIES.en.donation.error);
  });

  it("says the sum and the day once a monthly gift has been set up", async () => {
    at("?session_id=cs_live_a1B2c3D4e5F6");
    said = { begun: { amount: 15, currency: "usd", first: "2027-01-31" } };
    open();
    expect(await screen.findByTestId("begun")).toHaveTextContent("$15 a month, first charged on January 31, 2027");
    expect(screen.queryByTestId("go-on")).not.toBeInTheDocument();
  });

  it("has its words in every language, with the same places to fill in", () => {
    for (const { code } of LOCALES) {
      const its = DICTIONARIES[code].thankYou.goOn;
      for (const [name, places] of Object.entries({ title: [], why: [], helps: ["{sum}"], label: [], give: ["{sum}"], when: ["{day}"], begun: ["{sum}", "{day}"] })) {
        const text = its[name as Exclude<keyof typeof its, "coffee">];
        expect(text, `${code} ${name}`).toBeTruthy();
        expect((text.match(/\{\w+\}/g) ?? []).sort(), `${code} ${name}`).toEqual([...places].sort());
        if (code !== "en") expect(text, `${code} ${name}`).not.toBe(words[name as Exclude<keyof typeof words, "coffee">]);
      }
      for (const [form, text] of Object.entries(its.coffee)) expect(text.match(/\{\w+\}/g), `${code} coffee ${form}`).toEqual(["{n}"]);
    }
  });
});
