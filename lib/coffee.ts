// What a monthly gift costs its giver, said in coffees (Martin, 2 Jan 2027: "compare it with what's the sacrifice, 4 coffees
// less (check the user location)"). Only "about {n}" is ever shown. The hub says the same in its mail and on the giver's own page
// (krm-hub, web/src/modules/channels/coffee.ts): change both together.

/**
 * An ordinary cappuccino in a café, in euros, by country: the median on cafés' own menus, 2 November 2026, several cities of one
 * country averaged. Source: doXmenu Cappuccino Index 2026, https://www.doxmenu.com/cappuccino-index/ (CC BY 4.0).
 * A country that is not in it gets no comparison rather than a guess.
 * SHORTCUT: prices written down once; read them again about once a year.
 */
const COFFEE: Record<string, number> = {
  AT: 4.5, BE: 4, CA: 3.3, CH: 5.9, CZ: 3.08, DE: 3.9, DK: 6, EE: 3.6, ES: 3, FI: 4.5, FR: 5.5, GB: 4.7, HR: 2.4, HU: 3.3, IE: 4,
  IT: 2.75, LU: 4.2, MT: 2.5, NL: 4, NZ: 2.8, PL: 3.6, PT: 3.8, RO: 3.4, RS: 2.4, SE: 4.4, SK: 3.1, TR: 3.9, US: 4.8, ZA: 2.1,
};
/** One euro in the currencies a gift is given in, as that index counted them; the denar has been held at about 61.5. */
const PER_EURO: Record<string, number> = { eur: 1, usd: 1.116, czk: 24.35, ron: 5.34, rsd: 117.6, mkd: 61.5 };

/** About how many coffees a sum is where the giver is; null when we do not know the country or what a coffee costs there. */
export function coffees(sum: number, currency: string, country: string | null): number | null {
  const price = COFFEE[country ?? ""];
  const rate = PER_EURO[currency];
  return price && rate ? Math.max(1, Math.round(sum / rate / price)) : null;
}
