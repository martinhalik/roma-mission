"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, X } from "lucide-react";
import { clock, lineAt, type FilmLine } from "@/lib/film";

interface FilmPlayerProps {
  videoId: string;
  title: string;
  lines: FilmLine[];
}

interface YouTubePlayer {
  getCurrentTime?: () => number;
  seekTo?: (second: number, allowSeekAhead: boolean) => void;
  playVideo?: () => void;
  destroy?: () => void;
}

interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, string | number>;
    },
  ) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const API_SRC = "https://www.youtube.com/iframe_api";
const TICK_MS = 200;

function loadYouTube(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return new Promise((resolve) => {
    const before = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      before?.();
      if (window.YT) resolve(window.YT);
    };
    if (!document.querySelector(`script[src="${API_SRC}"]`)) {
      const script = document.createElement("script");
      script.src = API_SRC;
      document.head.append(script);
    }
  });
}

/**
 * A film from its author's YouTube channel with our subtitles in time under it.
 * YouTube's own full screen would hide them, so it is off and the whole frame,
 * subtitles included, grows to the window instead (iPhones have no full screen
 * for a page's element, so there it covers the page).
 */
export default function FilmPlayer({ videoId, title, lines }: FilmPlayerProps) {
  const frame = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<YouTubePlayer | null>(null);
  const [now, setNow] = useState(-1);
  const [started, setStarted] = useState(false);
  const [large, setLarge] = useState(false);

  useEffect(() => {
    let gone = false;
    const host = holder.current;
    if (!host) return;
    const spot = document.createElement("div");
    host.append(spot);
    void loadYouTube().then((yt) => {
      if (gone) return;
      player.current = new yt.Player(spot, {
        videoId,
        width: "100%",
        height: "100%",
        playerVars: { playsinline: 1, rel: 0, fs: 0, cc_load_policy: 0, hl: "sk" },
      });
    });
    const tick = window.setInterval(() => {
      const second = player.current?.getCurrentTime?.();
      if (typeof second !== "number") return;
      setNow(lineAt(lines, second));
      if (second > 0) setStarted(true);
    }, TICK_MS);
    return () => {
      gone = true;
      window.clearInterval(tick);
      player.current?.destroy?.();
      player.current = null;
      host.replaceChildren();
    };
  }, [videoId, lines]);

  const handleShrink = useCallback(() => {
    setLarge(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);

  useEffect(() => {
    if (!large) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") handleShrink();
    };
    const handleFullscreen = () => {
      if (!document.fullscreenElement) setLarge(false);
    };
    document.addEventListener("keydown", handleKey);
    document.addEventListener("fullscreenchange", handleFullscreen);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("fullscreenchange", handleFullscreen);
      document.body.style.overflow = "";
    };
  }, [large, handleShrink]);

  const handleGrow = () => {
    setLarge(true);
    // Where the browser refuses, the frame still covers the whole page.
    void frame.current?.requestFullscreen?.().catch(() => undefined);
  };

  const handleJump = (second: number) => {
    if (!player.current?.seekTo) return;
    player.current.seekTo(second, true);
    player.current.playVideo?.();
    frame.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const words = now >= 0 ? lines[now][2] : started ? "" : "Titulky sa ukážu tu, keď spustíte film.";

  return (
    <>
      <div
        ref={frame}
        data-large={large}
        className={
          large
            ? "fixed inset-0 z-[70] flex flex-col justify-center bg-black"
            : "scroll-mt-20 bg-black border border-[var(--border-default)]"
        }
      >
        <div
          className={
            large
              ? "relative mx-auto w-full max-w-[calc((100dvh-120px)*16/9)] aspect-video"
              : "relative w-full aspect-video"
          }
        >
          <div
            ref={holder}
            aria-label={title}
            className="absolute inset-0 [&>iframe]:absolute [&>iframe]:inset-0 [&>iframe]:w-full [&>iframe]:h-full"
          />
        </div>
        <div className="relative flex flex-col justify-center px-4 pt-3 md:min-h-[104px] md:px-20 md:py-3">
          <p
            lang="sk"
            data-subtitle
            className={`flex min-h-[92px] items-center justify-center text-center text-balance leading-[1.35] text-white md:min-h-0 ${
              large
                ? "text-[18px] md:text-[28px] [@media(max-height:500px)]:text-[18px]"
                : "text-[17px] md:text-[21px]"
            }`}
          >
            {words}
          </p>
          <button
            type="button"
            onClick={large ? handleShrink : handleGrow}
            aria-label={large ? "Zmenšiť film" : "Film s titulkami na celú obrazovku"}
            className="-mr-3 flex h-11 w-11 items-center justify-center self-end text-white/70 hover:text-white transition-colors md:absolute md:right-2 md:top-1/2 md:mr-0 md:-translate-y-1/2"
          >
            {large ? <X size={22} /> : <Maximize2 size={20} />}
          </button>
        </div>
      </div>

      <details className="group border border-[var(--border-default)] bg-[var(--bg-card)]">
        <summary className="cursor-pointer px-5 py-4 text-[14px] font-semibold text-[var(--text-primary)]">
          Celý text filmu po slovensky
        </summary>
        <ol lang="sk" className="flex flex-col px-2 pb-4 md:px-3">
          {lines.map(([start, , text], index) => (
            <li key={start}>
              <button
                type="button"
                onClick={() => handleJump(start)}
                className={`flex w-full gap-4 px-3 py-2 text-left text-[15px] leading-[1.5] transition-colors hover:bg-[var(--bg-elevated)] ${
                  index === now
                    ? "bg-[var(--bg-elevated)] text-[var(--gold)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <span className="w-12 shrink-0 tabular-nums text-[12px] leading-[1.9] text-[var(--text-muted)]">
                  {clock(start)}
                </span>
                <span className="min-w-0">{text}</span>
              </button>
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}
