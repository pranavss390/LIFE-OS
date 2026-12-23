/**
 * Sepra OS themes. Every colour in the UI reads from these CSS variables,
 * so a theme switch recolours panels, charts and the chapter illustrations.
 */
import type { CSSProperties } from "react";

type Tokens = {
  "obsidian-950": string;
  "obsidian-900": string;
  "obsidian-800": string;
  "obsidian-700": string;
  "obsidian-600": string;
  "oxblood-deep": string;
  "oxblood-900": string;
  "oxblood-700": string;
  "oxblood-500": string;
  "racing-deep": string;
  "racing-900": string;
  "racing-700": string;
  "racing-500": string;
  parchment: string;
  "parchment-dim": string;
  "parchment-muted": string;
  gold: string;
  "gold-light": string;
  "gold-dark": string;
  /** College classes, beside the accent used for study. */
  lecture: string;
};

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  motif: string; // short line shown on the picker card
  /** Day edition (light) and night edition (dark) of the same paper and ink. */
  light: Tokens;
  dark: Tokens;
}

/**
 * The Broadsheet look. Token names are historic (obsidian = paper, parchment = ink,
 * gold = the accent ink, oxblood/racing = red and green secondary inks); every
 * component reads them, so each edition only defines its paper and inks.
 */
interface Edition {
  id: string;
  name: string;
  tagline: string;
  motif: string;
  day: { paper: string; ink: string; accent: string; red: string; green: string; lecture: string };
  night: { paper: string; ink: string; accent: string; red: string; green: string; lecture: string };
}

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) =>
  "#" + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");

function dayTokens({ paper, ink, accent, red, green, lecture }: Edition["day"]): Tokens {
  return {
    "obsidian-950": mix(paper, "#ffffff", 0.45),
    "obsidian-900": paper,
    "obsidian-800": mix(paper, "#ffffff", 0.2),
    "obsidian-700": mix(paper, ink, 0.07),
    "obsidian-600": mix(paper, ink, 0.14),
    "oxblood-deep": mix(red, paper, 0.84),
    "oxblood-900": mix(red, paper, 0.74),
    "oxblood-700": mix(red, paper, 0.56),
    "oxblood-500": red,
    "racing-deep": mix(green, paper, 0.84),
    "racing-900": mix(green, paper, 0.74),
    "racing-700": mix(green, paper, 0.56),
    "racing-500": green,
    parchment: ink,
    "parchment-dim": mix(ink, paper, 0.24),
    "parchment-muted": mix(ink, paper, 0.35),
    gold: accent,
    "gold-light": mix(accent, ink, 0.18),
    "gold-dark": mix(accent, ink, 0.35),
    lecture,
  };
}

function nightTokens({ paper, ink, accent, red, green, lecture }: Edition["night"]): Tokens {
  return {
    "obsidian-950": mix(paper, "#000000", 0.35),
    "obsidian-900": paper,
    "obsidian-800": mix(paper, ink, 0.035),
    "obsidian-700": mix(paper, ink, 0.08),
    "obsidian-600": mix(paper, ink, 0.15),
    "oxblood-deep": mix(red, paper, 0.8),
    "oxblood-900": mix(red, paper, 0.62),
    "oxblood-700": mix(red, paper, 0.38),
    "oxblood-500": red,
    "racing-deep": mix(green, paper, 0.8),
    "racing-900": mix(green, paper, 0.62),
    "racing-700": mix(green, paper, 0.38),
    "racing-500": green,
    parchment: ink,
    "parchment-dim": mix(ink, paper, 0.22),
    "parchment-muted": mix(ink, paper, 0.36),
    gold: accent,
    "gold-light": mix(accent, "#ffffff", 0.22),
    "gold-dark": mix(accent, paper, 0.3),
    lecture,
  };
}

const EDITIONS: Edition[] = [
  {
    // ids are the old theme ids, so saved choices and Pro gating carry over
    id: "old-money",
    name: "Newsprint",
    tagline: "Black ink & a red rubric",
    motif: "The morning paper, folded under an arm.",
    day: { paper: "#ECE7DB", ink: "#151311", accent: "#C2301C", red: "#B3301F", green: "#2F6A4E", lecture: "#2B5C8A" },
    night: { paper: "#131210", ink: "#ECE5D4", accent: "#EC5A43", red: "#E2604D", green: "#6FB08D", lecture: "#7FB0DC" },
  },
  {
    id: "bodleian",
    name: "Sepia",
    tagline: "Brown ink on old stock",
    motif: "A reading-room copy, foxed at the edges.",
    day: { paper: "#E8DCC4", ink: "#2A1C11", accent: "#9C491B", red: "#9C3A22", green: "#4E6234", lecture: "#3B5F7D" },
    night: { paper: "#17110B", ink: "#EEDFC2", accent: "#E0A15A", red: "#D9704F", green: "#9DB07A", lecture: "#8FB3CC" },
  },
  {
    id: "racing-green",
    name: "Salmon",
    tagline: "Pink stock, green ink",
    motif: "The markets page, read with coffee.",
    day: { paper: "#F1DFCF", ink: "#1C1714", accent: "#1F5F47", red: "#A8392C", green: "#1F5F47", lecture: "#2C5585" },
    night: { paper: "#15120F", ink: "#F1E1D2", accent: "#E9A58C", red: "#E07360", green: "#7DC0A0", lecture: "#8DB4DE" },
  },
  {
    id: "ink-claret",
    name: "Blue ink",
    tagline: "Cool stock, fountain-pen blue",
    motif: "Margin notes in a royal-blue nib.",
    day: { paper: "#EAEAE5", ink: "#121624", accent: "#2344A8", red: "#A8303F", green: "#2D6A5A", lecture: "#96650F" },
    night: { paper: "#0E1018", ink: "#E3E5EC", accent: "#7F9CFF", red: "#E66A7B", green: "#6CC0A6", lecture: "#E0B25A" },
  },
  {
    id: "marble-hall",
    name: "Mono",
    tagline: "Black, white & nothing else",
    motif: "A gallery catalogue, set in one ink.",
    day: { paper: "#F3F2EE", ink: "#0E0E0E", accent: "#0E0E0E", red: "#9E2B22", green: "#2E5E4B", lecture: "#4A6A86" },
    night: { paper: "#0D0D0D", ink: "#F1F0EC", accent: "#F1F0EC", red: "#E2675B", green: "#7FB79C", lecture: "#9DB6C8" },
  },
];

export const THEMES: Theme[] = EDITIONS.map((e) => ({
  id: e.id,
  name: e.name,
  tagline: e.tagline,
  motif: e.motif,
  light: dayTokens(e.day),
  dark: nightTokens(e.night),
}));

export const DEFAULT_THEME = THEMES[0];

export function hexToChannels(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export type Mode = "auto" | "light" | "dark";

function vars(t: Tokens) {
  return Object.entries(t)
    .map(([k, v]) => `--c-${k}:${hexToChannels(v)};`)
    .join("");
}

/** Day edition by default, night edition when the device is dark (or when forced). */
export function themeCss(t: Theme) {
  const d = vars(t.dark);
  return (
    `:root{color-scheme:light;${vars(t.light)}}` +
    `@media (prefers-color-scheme: dark){:root:not([data-mode="light"]){color-scheme:dark;${d}}}` +
    `:root[data-mode="dark"]{color-scheme:dark;${d}}`
  );
}

export function applyMode(m: Mode) {
  const r = document.documentElement;
  if (m === "auto") delete r.dataset.mode;
  else r.dataset.mode = m;
}

/**
 * The chapter paintings are night scenes: they always paint with the original
 * night palette, whatever edition or mode the page is in.
 */
export const ART_VARS = Object.fromEntries(
  Object.entries({
    "obsidian-950": "#080908", "obsidian-900": "#0D0F0E", "obsidian-800": "#141716", "obsidian-700": "#1B1F1D", "obsidian-600": "#252A27",
    "oxblood-deep": "#3F1112", "oxblood-900": "#5C1A1B", "oxblood-700": "#802426", "oxblood-500": "#A33A3C",
    "racing-deep": "#0C2119", "racing-900": "#143326", "racing-700": "#1E4D3B", "racing-500": "#2E6B53",
    parchment: "#E5DEC9", "parchment-dim": "#BDB6A2", "parchment-muted": "#8C8676",
    gold: "#B89F5D", "gold-light": "#D4BF85", "gold-dark": "#8A7743",
  }).map(([k, v]) => [`--c-${k}`, hexToChannels(v)]),
) as CSSProperties;

/** Runs before first paint (inlined in <head>) so a saved edition or mode never flashes. */
export function themeBootScript() {
  const map = Object.fromEntries(THEMES.map((t) => [t.id, themeCss(t)]));
  return `try{var m=${JSON.stringify(map)};var g=function(k,d){try{return JSON.parse(localStorage.getItem(k)||'"'+d+'"')}catch(e){return d}};var id=g("lifeos:theme","${DEFAULT_THEME.id}");var s=document.createElement("style");s.id="lifeos-theme";s.textContent=m[id]||m["${DEFAULT_THEME.id}"];document.head.appendChild(s);document.documentElement.dataset.lifeosTheme=m[id]?id:"${DEFAULT_THEME.id}";var mo=g("lifeos:mode","auto");if(mo==="light"||mo==="dark")document.documentElement.dataset.mode=mo}catch(e){}`;
}
