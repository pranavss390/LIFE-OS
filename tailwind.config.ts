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
        serif: ["var(--font-display)", "Georgia", "serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      // Flat, printed surfaces: tight corners, no soft glows. Overriding the scale
      // here re-cuts every rounded-* in the app without touching the modules.
      borderRadius: {
        sm: "2px",
        DEFAULT: "3px",
        md: "3px",
        lg: "4px",
        xl: "5px",
        "2xl": "6px",
        "3xl": "8px",
      },
      boxShadow: {
        glass: "0 1px 0 0 rgb(0 0 0 / 0.35)",
        glow: "0 0 0 1px rgb(var(--c-gold) / 0.55)",
        pop: "0 12px 32px -12px rgb(0 0 0 / 0.8), 0 0 0 1px rgb(var(--c-parchment) / 0.06)",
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
