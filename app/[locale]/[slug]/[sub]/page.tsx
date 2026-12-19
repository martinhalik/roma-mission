import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { resolveRoute } from "@/lib/i18n/routes";
import { buildLocaleMetadata } from "@/lib/i18n/metadata";
import { filmPath, type Film } from "@/lib/film";
import { findFilm } from "@/lib/films";
import { ytThumb } from "@/lib/media-data";
import FilmPage from "../../_components/FilmPage";
import LiturgyTextPage from "../../_components/LiturgyTextPage";

/**
 * Two-segment routes. `ROUTE_SLUGS` stores these with the slash in the slug
 * (`liturgy/text`, `liturgia/text`), so both segments are joined before being
 * resolved — the same lookup the one-segment catch-all does.
 */
function resolveSubRoute(locale: string, slug: string, sub: string) {
  if (!isLocale(locale)) return null;
  return resolveRoute(locale, `${slug}/${sub}`);
}

/** A film under the Media page of its language, `/sk/media/<film>`. */
function resolveFilm(locale: string, slug: string, sub: string): Film | undefined {
  if (!isLocale(locale) || resolveRoute(locale, slug) !== "media") return undefined;
  return findFilm(locale, sub);
}

function filmMetadata(film: Film): Metadata {
  const title = `${film.title} — film so slovenskými titulkami`;
  const image = { url: ytThumb(film.videoId), width: 480, height: 360, alt: film.title };
  return {
    title,
    description: film.description,
    alternates: { canonical: filmPath(film) },
    openGraph: {
      title,
      description: film.description,
      url: filmPath(film),
      type: "video.other",
      locale: film.locale,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description: film.description, images: [image.url] },
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string; sub: string }>;
}): Promise<Metadata> {
  const { locale, slug, sub } = await params;
  const film = resolveFilm(locale, slug, sub);
  if (film) return filmMetadata(film);
  const routeKey = resolveSubRoute(locale, slug, sub);
  if (!routeKey || !isLocale(locale)) return {};
  return buildLocaleMetadata(locale, routeKey);
}

export default async function LocaleSubPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string; sub: string }>;
}) {
  const { locale, slug, sub } = await params;
  if (!isLocale(locale)) notFound();

  const film = resolveFilm(locale, slug, sub);
  if (film) return <FilmPage film={film} />;

  const routeKey = resolveSubRoute(locale, slug, sub);
  if (routeKey !== "liturgyText") notFound();

  return <LiturgyTextPage locale={locale} />;
}
