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

  // MOCK: three looks to pick from
  const look = typeof window === "undefined" ? "a" : ((window as unknown as { __look?: string }).__look ?? "a");
  const W = { sk: { why: "Deti sa učia, keď sa k nim niekto stále vracia.", helps: "{sum} pomôže s mesiacom doučovania dieťaťa", cups: "asi o {n} káv mesačne menej", one: "{n} káv", lesson: "pomoc s mesiacom doučovania", when: "Prvý mesačný dar strhneme až {day}. Kedykoľvek ho môžete zmeniť či zrušiť.", photo: "Foto: Česká televízia" }, en: { why: "Children learn when someone keeps coming back.", helps: "{sum} helps with a month of tutoring for a child", cups: "about {n} cups of coffee less a month", one: "{n} cups of coffee", lesson: "help with a month of tutoring", when: "First gift on {day}. Change or stop it at any time.", photo: "Photo: Czech Television" } }[locale as "sk"]!;
  const grow = (n: number, text: string) => text.replace("{n}", String(n)).replace("5 káv", "5 káv").replace(/\b([234]) káv/, "$1 kávy");
  const Cups = ({ size = 20 }: { size?: number }) => <span aria-hidden="true" className="flex flex-wrap items-center justify-center gap-1 text-[var(--gold)]">{Array.from({ length: Math.min(cups ?? 0, 12) }, (_, i) => <Coffee key={i} size={size} strokeWidth={1.75} />)}</span>;
  const choose = (
    <div role="radiogroup" aria-label={t("thankYou.goOn.label")} className="grid grid-cols-3 gap-2">
      {sums.map((one) => (
        <label key={one} className="relative cursor-pointer">
          <input type="radio" name="go-on" checked={one === sum} onChange={() => setSum(one)} className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          <span className="block whitespace-nowrap border border-[var(--border-strong)] py-3.5 text-[17px] font-bold text-[var(--text-secondary)] peer-checked:border-[var(--gold)] peer-checked:bg-[var(--gold)] peer-checked:text-[var(--on-accent)]">{say(one)}</span>
        </label>
      ))}
    </div>
  );
  const button = <button type="button" onClick={open} disabled={state === "opening"} className="w-full bg-[var(--gold)] px-4 py-4 text-[16px] font-bold text-[var(--on-accent)] transition-opacity hover:opacity-90 disabled:opacity-60">{t("thankYou.goOn.give").replace("{sum}", say(sum))}</button>;
  const when = <p className="text-[12px] leading-[1.5] text-[var(--text-muted)]">{W.when.replace("{day}", sayDay(offer.first, locale))}</p>;
  const row = cups && <div data-testid="coffee" className="flex flex-col items-center gap-1.5"><Cups /><span className="text-[14px] text-[var(--text-secondary)]">{grow(cups, W.cups)}</span></div>;
  const shell = "w-full overflow-hidden border border-[var(--gold)] bg-[var(--bg-card)]";
  const title = t("thankYou.goOn.title");

  if (look === "a") return (
    <div data-testid="go-on" className={shell}>
      <img src="/images/offer-a.jpg" alt="" width={1080} height={810} className="block aspect-[4/3] w-full object-cover" />
      <div className="flex flex-col gap-4 p-5">
        <div><h2 className="text-[26px] font-bold leading-[1.15] tracking-[-0.5px] text-[var(--text-primary)]">{title}</h2><p className="mt-2 text-[15px] leading-[1.5] text-[var(--text-secondary)]">{W.why}</p></div>
        {choose}{row}{button}{when}
      </div>
    </div>
  );
  if (look === "b") return (
    <div data-testid="go-on" className={shell}>
      <div className="bg-[#14100a]"><div className="relative">
        <img src="/images/offer-b.jpg" alt="" width={1080} height={607} className="block aspect-square w-full object-cover object-[16%_50%] sm:aspect-[16/9]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#14100a] to-transparent to-35%" />
        <span className="absolute right-2 top-2 bg-black/40 px-1.5 py-0.5 text-[10px] text-white/90">{W.photo}</span>
      </div>
      <div className="relative -mt-9 px-5 pb-5 text-left text-white"><h2 className="text-[30px] font-bold leading-[1.1] tracking-[-0.5px]">{title}</h2><p className="mt-2 text-[16px] leading-[1.45]">{W.why}</p></div></div>
      <div className="flex flex-col gap-4 p-5">{choose}{row}{button}{when}</div>
    </div>
  );
  return (
    <div data-testid="go-on" className={`${shell} flex flex-col gap-4 p-5`}>
      <div><h2 className="text-[26px] font-bold leading-[1.15] tracking-[-0.5px] text-[var(--text-primary)]">{title}</h2><p className="mt-2 text-[15px] leading-[1.5] text-[var(--text-secondary)]">{W.why}</p></div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
        <div className="flex flex-col"><div className="flex h-[132px] items-center justify-center bg-[var(--bg-elevated)] px-3"><Cups size={30} /></div><span className="mt-2 text-[13px] font-bold leading-[1.35] text-[var(--text-primary)]">{cups && grow(cups, W.one)}</span></div>
        <span aria-hidden="true" className="flex h-[132px] items-center text-[28px] font-bold text-[var(--gold)]">=</span>
        <div className="flex flex-col"><img src="/images/offer-c.jpg" alt="" className="block h-[132px] w-full object-cover object-center" /><span className="mt-2 text-[13px] font-bold leading-[1.35] text-[var(--text-primary)]">{W.lesson}</span></div>
      </div>
      {choose}{button}{when}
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
