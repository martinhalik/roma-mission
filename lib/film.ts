import type { Locale } from "@/lib/i18n/locales";
import { buildPath } from "@/lib/i18n/routes";

/** One subtitle: from, to (seconds of the video), words. */
export type FilmLine = [start: number, end: number, text: string];

/** A film as its card shows it: everything but the subtitles. */
export interface FilmCard {
  slug: string;
  /** The language of the subtitles: the film has a page only there. */
  locale: Locale;
  videoId: string;
  title: string;
  originalTitle: string;
  subtitle: string;
  description: string;
  year: string;
  duration: string;
  audio: string;
  director: string;
  channel: string;
  channelUrl: string;
}

/**
 * A film that belongs to someone else. It plays from its author's own YouTube
 * channel and is never uploaded again; our subtitles run beside it in time.
 */
export interface Film extends FilmCard {
  lines: FilmLine[];
}

/** Films live under the Media page of their language: `/sk/media/<slug>`. */
export function filmPath(film: FilmCard): string {
  return `${buildPath(film.locale, "media")}/${film.slug}`;
}

/** The subtitle at this second of the video, or -1 when nobody speaks. */
export function lineAt(lines: FilmLine[], second: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid][0] <= second) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found >= 0 && second < lines[found][1] ? found : -1;
}

/** 3755 → "1:02:35" */
export function clock(second: number): string {
  const s = Math.floor(second);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
