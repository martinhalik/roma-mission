import innokentij from "@/content/films/innokentij-sibirjakov.json";
import type { Locale } from "@/lib/i18n/locales";
import type { Film, FilmCard } from "@/lib/film";

/*
 * The films with all their subtitles: for the server only. What the browser
 * needs (types, the line at a second) is in `film.ts`, so a page that merely
 * lists films does not carry an hour of subtitles.
 */
export const FILMS: Film[] = [innokentij as unknown as Film];

export function findFilm(locale: Locale, slug: string): Film | undefined {
  return FILMS.find((film) => film.locale === locale && film.slug === slug);
}

export function filmCards(locale: Locale): FilmCard[] {
  return FILMS.filter((film) => film.locale === locale).map(({ lines: _lines, ...card }) => card);
}
