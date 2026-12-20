import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { render } from "@testing-library/react";
import Footer from "@/components/Footer";
import LanguageProvider from "@/components/LanguageProvider";
import { LOCALES, type Locale } from "@/lib/i18n";

// Martin, 20 Dec 2026, of zivotysvatych.sk: "už je všetko prolinkované? … Vedia ľudia všetko nájsť?".
// The lives of saints are read in Slovak and in Czech only, so no other language sends its reader there.
function livesIn(locale: Locale) {
  const { container, unmount } = render(<LanguageProvider locale={locale}><Footer /></LanguageProvider>);
  const links = [...container.querySelectorAll<HTMLAnchorElement>('a[href*="zivotysvatych"]')].map((a) => [a.textContent, a.getAttribute("href")]);
  unmount();
  return links;
}

describe("Footer — the lives of saints", () => {
  // jsdom has no matchMedia, which the footer's light and dark switch asks
  beforeAll(() => { vi.stubGlobal("matchMedia", () => ({ matches: false })); });
  afterAll(() => { vi.unstubAllGlobals(); });

  it("leads to them in Slovak and in Czech, on a computer and on a phone", () => {
    const slovak = ["Životy svätých", "https://zivotysvatych.sk/"];
    const czech = ["Životy svatých", "https://zivotysvatych.cz/"];
    expect(livesIn("sk")).toEqual([slovak, slovak]);
    expect(livesIn("cs")).toEqual([czech, czech]);
  });

  it("does not in the other languages", () => {
    const others = LOCALES.map((one) => one.code).filter((code) => code !== "sk" && code !== "cs");
    expect(others).toHaveLength(7);
    for (const locale of others) expect(livesIn(locale)).toEqual([]);
  });
});
