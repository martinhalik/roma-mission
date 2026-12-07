import type { Metadata } from "next";
import { headers } from "next/headers";
import { Space_Grotesk } from "next/font/google";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import LanguageProvider from "@/components/LanguageProvider";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { buildPath } from "@/lib/i18n/routes";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

// Microsoft Clarity (project wv1xd8wkj4) and Google Analytics load only through the mission's cookie banner, served by
// KRM Hub with the IDs set there (Channels > Websites), and only after the visitor's yes (Martin, 7 Dec 2026: "Yes add
// it but make it really compliant"). Never load a tracker beside it, not even in a cookieless mode. Vercel Analytics
// stores nothing on the device and stays.
const CONSENT = "https://krm-hub.vercel.app/api/consent?site=romamission.eu";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_URL ?? "https://romamission.eu"
  ),
  title: {
    default: "Christian Roma Mission",
    template: "%s",
  },
  description:
    "10 million Roma across Europe. We live among them, plant churches that last, and disciple the next generation.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const h = await headers();
  const headerLocale = h.get("x-roma-locale");
  const lang = isLocale(headerLocale) ? headerLocale : DEFAULT_LOCALE;

  return (
    <html lang={lang} className="h-full" suppressHydrationWarning>
      <head>
        {/* Prevent flash of wrong theme — runs before paint */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var t=localStorage.getItem('theme');if(!t){t=window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';}document.documentElement.classList.add(t);})();`,
          }}
        />
      </head>
      <body
        className={`${spaceGrotesk.variable} font-primary h-full bg-[var(--bg-primary)] text-[var(--text-primary)] antialiased`}
      >
        <LanguageProvider>{children}</LanguageProvider>
        <Analytics />
        <Script id="krm-consent" src={CONSENT} strategy="afterInteractive" data-privacy={buildPath(lang, "privacy")} />
      </body>
    </html>
  );
}
