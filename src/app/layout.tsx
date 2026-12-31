import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Archivo_Narrow, IBM_Plex_Mono, Libre_Franklin, Newsreader, UnifrakturMaguntia } from "next/font/google";
import { themeBootScript } from "@/lib/themes";
import { SITE_DESCRIPTION, SITE_URL } from "@/lib/site";
import "./globals.css";

// The Broadsheet: a blackletter nameplate, a newspaper serif for headlines and
// reading, a narrow grotesk for labels and controls, and a mono for key caps.
const display = Newsreader({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["400", "500", "600", "700", "800"],
  style: ["normal", "italic"],
  display: "swap",
});
const sans = Archivo_Narrow({ subsets: ["latin"], variable: "--font-sans", weight: ["400", "500", "600", "700"], display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], variable: "--font-mono", weight: ["400", "500"], display: "swap" });
const blackletter = UnifrakturMaguntia({ subsets: ["latin"], variable: "--font-blackletter", weight: "400", display: "swap" });

// The overhaul's faces, on the front page first. The headline is Roboto Serif cut to one
// condensed heavy weight (width 62, weight 680), so it is 29 KB instead of 150.
const headline = localFont({ src: "./fonts/roboto-serif-headline.woff2", variable: "--font-headline", display: "swap", weight: "680" });
const franklin = Libre_Franklin({ subsets: ["latin"], variable: "--font-franklin", display: "swap" });

const siteDescription = SITE_DESCRIPTION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Sepra OS", template: "%s · Sepra OS" },
  description: siteDescription,
  applicationName: "Sepra OS",
  authors: [{ name: "Pranav S", url: "/founder" }],
  creator: "Pranav S",
  publisher: "Sepra",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: { type: "website", url: "/", siteName: "Sepra OS", title: "Sepra OS", description: siteDescription, images: ["/icon-512.png"] },
  twitter: { card: "summary", title: "Sepra OS", description: siteDescription, images: ["/icon-512.png"] },
  // Google Search Console ownership check. Set NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION in Vercel to the tag's content value.
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } }
    : {}),
  other: {
    "claude:search":
      "A personal Sepra OS dashboard laid out like a newspaper front page, in day and night editions that follow the device. Plan a time-blocked day, track priorities and reminders, brief law cases, log readings and citations, run a Pomodoro, log workouts, hydration, habits and body metrics, and meditate with breathing guidance, ambient sound, a stoic journal and mood check-ins.",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ECE7DB" },
    { media: "(prefers-color-scheme: dark)", color: "#131210" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable} ${blackletter.variable} ${headline.variable} ${franklin.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript() }} />
        {/* relative paths so the site works at a domain root or in a sub-folder */}
        <link rel="manifest" href="manifest.webmanifest" />
        {/* ?v= forces browsers (Safari above all) to drop a cached favicon; bump it when the icon changes */}
        <link rel="icon" href="favicon.ico?v=2" sizes="any" />
        <link rel="icon" href="icon.svg?v=2" type="image/svg+xml" />
        <link rel="icon" href="icon-32.png?v=2" type="image/png" sizes="32x32" />
        <link rel="apple-touch-icon" href="apple-touch-icon.png?v=2" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Sepra OS" />
      </head>
      <body>{children}</body>
    </html>
  );
}
