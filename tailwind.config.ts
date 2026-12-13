import type { Config } from "tailwindcss";

/** Colours are CSS variables (rgb channels) so themes can swap them at runtime — see src/lib/themes.ts */
const v = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

/**
 * Sepra OS — "Dark Old Money / Dark Academia" palette.
 * Each family has a DEFAULT (the core brand value) plus a lighter/deeper step.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: {
          DEFAULT: v("obsidian-900"),
          950: v("obsidian-950"),
          900: v("obsidian-900"),
          800: v("obsidian-800"),
          700: v("obsidian-700"),
          600: v("obsidian-600"),
        },
        oxblood: { DEFAULT: v("oxblood-900"), deep: v("oxblood-deep"), 900: v("oxblood-900"), 700: v("oxblood-700"), 500: v("oxblood-500") },
        racing: { DEFAULT: v("racing-900"), deep: v("racing-deep"), 900: v("racing-900"), 700: v("racing-700"), 500: v("racing-500") },
        parchment: { DEFAULT: v("parchment"), dim: v("parchment-dim"), muted: v("parchment-muted") },
        gold: { DEFAULT: v("gold"), light: v("gold-light"), dark: v("gold-dark") },
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glass: "0 1px 0 0 rgb(var(--c-parchment) / 0.04) inset, 0 20px 50px -20px rgba(0,0,0,0.7)",
        glow: "0 0 0 1px rgb(var(--c-gold) / 0.35), 0 0 24px -4px rgb(var(--c-gold) / 0.25)",
      },
      backgroundImage: {
        "gold-rule": "linear-gradient(90deg, transparent, rgb(var(--c-gold) / 0.5), transparent)",
      },
      keyframes: {
        breathe: {
          "0%, 100%": { transform: "scale(0.85)", opacity: "0.6" },
          "50%": { transform: "scale(1.05)", opacity: "1" },
        },
      },
      animation: {
        breathe: "breathe 8s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
