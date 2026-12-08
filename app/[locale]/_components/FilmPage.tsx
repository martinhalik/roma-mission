import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import FilmPlayer from "@/components/FilmPlayer";
import SectionLabel from "@/components/SectionLabel";
import type { Film } from "@/lib/film";
import { buildPath } from "@/lib/i18n/routes";

/**
 * A film with subtitles of ours. It has a page only in the language of its
 * subtitles (Slovak so far), so the words of the page are written here.
 */
export default function FilmPage({ film }: { film: Film }) {
  return (
    <main className="min-h-full bg-[var(--bg-primary)]">
      <Navbar activePage="media" />
      <article className="mx-auto flex max-w-[1000px] flex-col gap-6 px-5 pb-16 pt-28 md:gap-8 md:pb-24 md:pt-36">
        <Link
          href={buildPath(film.locale, "media")}
          className="flex items-center gap-2 self-start py-2 text-[13px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={16} />
          Médiá
        </Link>

        <header className="flex flex-col gap-4">
          <SectionLabel text="Film so slovenskými titulkami" />
          <h1 className="text-[30px] font-bold leading-[1.1] tracking-[-1px] text-[var(--text-primary)] md:text-[44px]">
            {film.title}
          </h1>
          <p className="text-[16px] text-[var(--text-secondary)] md:text-[18px]">{film.subtitle}</p>
        </header>

        <FilmPlayer videoId={film.videoId} title={film.title} lines={film.lines} />

        <p className="text-[15px] leading-[1.7] text-[var(--text-secondary)] md:text-[17px]">{film.description}</p>

        <footer className="flex flex-col gap-1 border-t border-[var(--border-default)] pt-5 text-[13px] leading-[1.6] text-[var(--text-muted)]">
          <p>
            <span lang="ru">{film.originalTitle}</span>, {film.year}, {film.duration}, {film.audio}. Réžia: {film.director}.
          </p>
          <p>
            Film patrí jeho autorom a hrá z ich kanála{" "}
            <a
              href={film.channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-[var(--text-primary)]"
            >
              {film.channel}
            </a>{" "}
            na YouTube. Slovenské titulky sú náš pracovný preklad z ruskej reči.
          </p>
        </footer>
      </article>
      <Footer />
    </main>
  );
}
