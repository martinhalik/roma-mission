import { describe, expect, it } from "vitest";
import { coffees } from "../../lib/coffee";

describe("a monthly gift in coffees", () => {
  it("counts with the price where the giver is, in the currency they give in", () => {
    // a cappuccino: 3.10 EUR in Bratislava, 75 CZK in Prague, about 4.80 EUR (5.40 USD) in the United States, 3.90 EUR in Munich
    expect(coffees(15, "eur", "SK")).toBe(5);
    expect(coffees(300, "czk", "CZ")).toBe(4);
    expect(coffees(15, "usd", "US")).toBe(3);
    expect(coffees(15, "eur", "DE")).toBe(4);
    expect(coffees(1800, "rsd", "RS")).toBe(6);
  });

  it("is one at least, and nothing for a country or a currency we have no price for", () => {
    expect(coffees(5, "eur", "CH")).toBe(1);
    for (const country of [null, "", "GR", "XX"]) expect(coffees(15, "eur", country)).toBeNull();
    expect(coffees(15, "gbp", "GB")).toBeNull();
  });
});
