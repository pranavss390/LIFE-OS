import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import { themeBootScript } from "@/lib/themes";
import "./globals.css";

// One editorial serif for headings and quotes, one plain grotesk for the UI,
// and a mono for labels, clocks and figures.
const display = Newsreader({
  subsets: ["latin"],
  variable: "--font-display",
  style: ["normal", "italic"],
  display: "swap",
});
const sans = IBM_Plex_Sans({ subsets: ["latin"], variable: "--font-sans", weight: ["400", "500", "600"], display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], variable: "--font-mono", weight: ["400", "500"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Sepra OS", template: "%s · Sepra OS" },
  description: "A personal operating system for study, body and mind.",
  other: {
    "claude:search":
      "A personal Sepra OS dashboard in a dark academia style: obsidian, oxblood, racing green and antique gold. Plan a time-blocked day, track priorities and reminders, brief law cases, log readings and citations, run a Pomodoro, log workouts, hydration, habits and body metrics, and meditate with breathing guidance, ambient sound, a stoic journal and mood check-ins.",
  },
};

export const viewport: Viewport = {
  themeColor: "#0D0F0E",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript() }} />
        {/* relative paths so the site works at a domain root or in a sub-folder */}
        <link rel="manifest" href="manifest.webmanifest" />
        <link rel="icon" href="icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Sepra OS" />
      </head>
      <body>{children}</body>
    </html>
  );
}
