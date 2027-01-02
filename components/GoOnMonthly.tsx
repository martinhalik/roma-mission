"use client";

import { useEffect, useRef, useState } from "react";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { Coffee } from "lucide-react";
import { coffees } from "@/lib/coffee";
import { isDonationCurrency, type DonationCurrency } from "@/lib/donations";
import { readGeoCountry } from "@/lib/geo";
import { giftSource } from "@/lib/gift-source";
import type { Begun } from "@/lib/go-on";
import { formatCurrency, formatDate } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";
import { useTranslation } from "./LanguageProvider";

// Whoever has just given once is asked to go on every month, right under the thanks (lib/go-on.ts; Martin, 31 Dec 2026: "make it
// easy to start giving monthly after each donate"): three sums, the middle one picked, and one button. Their e-mail is filled in
// and nothing is taken today. Why a regular gift helps, and what the sum picked costs them in coffees where they are (2 Jan 2027:
// "better explain why the regular gift helps and maybe compare it with what's the sacrifice, 4 coffees less").

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

/** What a month of a child's tutoring takes stands in the middle: 15 € and 300 Kč (Martin, 19 Dec 2026), the others near it. */
const SUMS: Record<DonationCurrency, readonly [number, number, number]> = {
  eur: [5, 15, 30],
  usd: [5, 15, 30],
  czk: [100, 300, 600],
  ron: [25, 75, 150],
  rsd: [600, 1800, 3600],
  mkd: [300, 900, 1800],
};

/** The day and its month stay on one line. Some dates end in a dot ("31 января 2027 г."): a sentence that ends there keeps one. */
export const sayDay = (day: string, locale: Locale): string => formatDate(day, locale).replace(" ", "\u00a0");

type Offer = { first: string; currency: DonationCurrency; gift: string };
export type GoOn = { waiting: boolean; offer: Offer | null; begun: (Begun & { currency: DonationCurrency }) | null };
const NOTHING: GoOn = { waiting: false, offer: null, begun: null };

/**
 * What the thank-you page learns of the gift just given, by the number Stripe brought back. What stands under the offer waits
 * for it, three seconds at most; an answer that comes later changes nothing, so nothing moves under the finger.
 */
export function useGoOn(): GoOn {
  const [state, setState] = useState<GoOn>(NOTHING);
  const asked = useRef(false);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const gift = query.get("session_id") ?? query.get("payment");
    if (!gift || asked.current) return;
    asked.current = true;
    // the number is for this visit alone, not for an address that is passed on
    window.history.replaceState(window.history.state, "", window.location.pathname);
    setState({ ...NOTHING, waiting: true });
    const settle = (next: GoOn) => setState((now) => (now.waiting ? next : now));
    setTimeout(() => settle(NOTHING), 3000);
    fetch("/api/stripe/offer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gift }) })
      .then((answer) => (answer.ok ? answer.json() : null))
      .then((said: { offer?: { first: string; currency: string } | null; begun?: Begun } | null) => {
        const currency = said?.begun?.currency ?? said?.offer?.currency;
        if (!isDonationCurrency(currency)) return settle(NOTHING);
        settle({ waiting: false, begun: said?.begun ? { ...said.begun, currency } : null, offer: said?.offer ? { first: said.offer.first, currency, gift } : null });
      })
      .catch(() => settle(NOTHING));
  }, []);
  return state;
}

export default function GoOnMonthly({ offer }: { offer: Offer }) {
  const { t, dict, locale } = useTranslation();
  const sums = SUMS[offer.currency];
  const [sum, setSum] = useState<number>(sums[1]);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "opening" | "failed">("idle");
  const say = (one: number) => formatCurrency(one, locale, offer.currency);
  // drawn only in the browser, after the site answered, so the cookie is there to read
  const cups = coffees(sum, offer.currency, readGeoCountry());
  const forms = dict.thankYou.goOn.coffee;
  const less = cups && (forms[new Intl.PluralRules(locale).select(cups) as keyof typeof forms] ?? forms.other).replace("{n}", String(cups));

  const open = async () => {
    setState("opening");
    try {
      const answer = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ after: offer.gift, amount: sum, currency: offer.currency, isMonthly: true, locale, from: giftSource() }),
      });
      const made = (await answer.json()) as { clientSecret?: string };
      if (!made.clientSecret) throw new Error("no checkout");
      setClientSecret(made.clientSecret);
      setState("idle");
    } catch {
      setState("failed");
    }
  };

  return (
    <div data-testid="go-on" className="w-full flex flex-col gap-4 border border-[var(--gold)] bg-[var(--bg-card)] p-6">
      <h2 className="text-[20px] font-bold leading-[1.25] text-[var(--text-primary)]">{t("thankYou.goOn.title")}</h2>
      <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">{t("thankYou.goOn.why")}</p>
      <p className="text-[14px] font-bold leading-[1.6] text-[var(--text-primary)]">{t("thankYou.goOn.helps").replace("{sum}", say(sums[1]))}</p>
      <div role="radiogroup" aria-label={t("thankYou.goOn.label")} className="grid grid-cols-3 gap-2">
        {sums.map((one) => (
          <label key={one} className="relative cursor-pointer">
            <input type="radio" name="go-on" checked={one === sum} onChange={() => setSum(one)} className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            <span className="block whitespace-nowrap border border-[var(--border-strong)] py-3.5 text-[16px] font-bold text-[var(--text-secondary)] peer-checked:border-[var(--gold)] peer-checked:text-[var(--gold)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--gold)]">
              {say(one)}
            </span>
          </label>
        ))}
      </div>
      {/* two lines are kept for it on a phone, so the button under it stays where it is whichever sum is picked */}
      {less && (
        <p aria-live="polite" data-testid="coffee" className="flex min-h-[42px] items-center justify-center gap-2 text-[14px] leading-[1.5] sm:min-h-0 text-[var(--text-secondary)]">
          <Coffee size={18} aria-hidden="true" className="shrink-0 text-[var(--gold)]" />
          {less}
        </p>
      )}
      <button type="button" onClick={open} disabled={state === "opening"} className="w-full bg-[var(--gold)] px-4 py-4 text-[14px] font-bold text-[var(--on-accent)] transition-opacity hover:opacity-90 disabled:opacity-60">
        {t("thankYou.goOn.give").replace("{sum}", say(sum))}
      </button>
      {state === "failed" && <p role="alert" className="text-[12px] text-red-400">{t("donation.error")}</p>}
      <p className="text-[12px] leading-[1.6] text-[var(--text-muted)]">{t("thankYou.goOn.when").replace("{day}", sayDay(offer.first, locale)).replace("..", ".")}</p>
      {clientSecret && <Payment clientSecret={clientSecret} label={t("thankYou.goOn.label")} close={t("donation.close")} onClose={() => setClientSecret(null)} />}
    </div>
  );
}

/** Stripe's own form over the page; it returns to the thank-you page, which then says when the first one is taken. */
function Payment({ clientSecret, label, close, onClose }: { clientSecret: string; label: string; close: string; onClose: () => void }) {
  const [stripe] = useState(() => (publishableKey ? loadStripe(publishableKey) : null));
  const shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && shut.current();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="max-h-full w-full max-w-[540px] overflow-y-auto bg-white">
        <div className="flex justify-end p-2">
          <button type="button" aria-label={close} onClick={onClose} className="h-11 w-11 text-[24px] leading-none text-black">×</button>
        </div>
        <EmbeddedCheckoutProvider stripe={stripe} options={{ clientSecret }}>
          <EmbeddedCheckout />
        </EmbeddedCheckoutProvider>
      </div>
    </div>
  );
}
