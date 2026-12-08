import { describe, expect, it } from "vitest";
import { clock, filmPath, lineAt, type FilmLine } from "@/lib/film";
import { FILMS, filmCards, findFilm } from "@/lib/films";
import sitemap from "@/app/sitemap";

const LINES: FilmLine[] = [
  [10, 12, "prvý"],
  [12, 15, "druhý"],
  [20, 22, "tretí"],
];

describe("subtitles in time", () => {
  it("shows the line being spoken and nothing in the silence", () => {
    expect(lineAt(LINES, 0)).toBe(-1);
    expect(lineAt(LINES, 10)).toBe(0);
    expect(lineAt(LINES, 11.9)).toBe(0);
    expect(lineAt(LINES, 12)).toBe(1);
    expect(lineAt(LINES, 16)).toBe(-1);
    expect(lineAt(LINES, 21)).toBe(2);
    expect(lineAt(LINES, 3000)).toBe(-1);
    expect(lineAt([], 5)).toBe(-1);
  });

  it("writes the time as a person reads it", () => {
    expect(clock(10.9)).toBe("0:10");
    expect(clock(754)).toBe("12:34");
    expect(clock(3755)).toBe("1:02:35");
  });
});

describe("films", () => {
  it("have a page only in the language of their subtitles", () => {
    expect(filmCards("sk").map(filmPath)).toEqual(["/sk/media/innokentij-sibirjakov"]);
    expect(findFilm("sk", "innokentij-sibirjakov")?.videoId).toBe("42jo6ot_Oxg");
    expect(filmCards("en")).toEqual([]);
    expect(filmCards("sk")[0]).not.toHaveProperty("lines");
    expect(findFilm("en", "innokentij-sibirjakov")).toBeUndefined();
    expect(findFilm("sk", "iny")).toBeUndefined();
  });

  it("are in the sitemap at that one address", () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls.filter((url) => url.includes("innokentij"))).toEqual([
      "https://romamission.eu/sk/media/innokentij-sibirjakov",
    ]);
  });

  it.each(FILMS.map((film) => [film.slug, film] as const))("%s: lines follow each other and can be read", (_, film) => {
    expect(film.lines.length).toBeGreaterThan(100);
    film.lines.forEach(([start, end, text], i) => {
      expect(text.trim()).toBe(text);
      expect(text.length).toBeGreaterThan(0);
      expect(text.length).toBeLessThanOrEqual(130);
      expect(end).toBeGreaterThan(start);
      const next = film.lines[i + 1];
      if (next) expect(next[0]).toBeGreaterThanOrEqual(end);
    });
  });

  it("carry no Russian letters in the Slovak subtitles", () => {
    for (const film of FILMS) {
      expect(film.lines.filter(([, , text]) => /[Ѐ-ӿ]/.test(text))).toEqual([]);
    }
  });
});
