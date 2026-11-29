import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MediaPage from "@/app/[locale]/_components/MediaPage";
import LanguageProvider from "@/components/LanguageProvider";
import { filmCards } from "@/lib/films";
import type { Locale } from "@/lib/i18n/locales";

beforeEach(() => {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
});

function renderMedia(locale: Locale) {
  return render(
    <LanguageProvider locale={locale}>
      <MediaPage films={filmCards(locale)} />
    </LanguageProvider>,
  );
}

const FILM = "Pomôžte mi, som strašne bohatý!";

describe("Media page — films with our subtitles", () => {
  it("offers the film on the Slovak page and opens its own page", () => {
    renderMedia("sk");
    const card = screen.getByRole("heading", { name: FILM }).closest("a");
    expect(card?.getAttribute("href")).toBe("/sk/media/innokentij-sibirjakov");
  });

  it("is not on the pages whose language has no subtitles", () => {
    renderMedia("en");
    expect(screen.queryByRole("heading", { name: FILM })).toBeNull();
  });

  it("follows the language filter", async () => {
    renderMedia("sk");
    await userEvent.click(screen.getByRole("button", { name: /Nemčina/ }));
    expect(screen.queryByRole("heading", { name: FILM })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Slovenčina/ }));
    expect(screen.getByRole("heading", { name: FILM })).toBeTruthy();
  });
});
