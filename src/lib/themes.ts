/**
 * Sepra OS themes. Every colour in the UI reads from these CSS variables,
 * so a theme switch recolours panels, charts and the chapter illustrations.
 */
export interface Theme {
  id: string;
  name: string;
  tagline: string;
  motif: string; // short evocative line shown on the picker card
  colors: {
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
  };
}

export const THEMES: Theme[] = [
  {
    id: "old-money",
    name: "Old Money",
    tagline: "Obsidian, oxblood & racing green",
    motif: "Leather club chairs, brass lamps, a decanter at dusk.",
    colors: {
      "obsidian-950": "#080908", "obsidian-900": "#0D0F0E", "obsidian-800": "#141716", "obsidian-700": "#1B1F1D", "obsidian-600": "#252A27",
      "oxblood-deep": "#3F1112", "oxblood-900": "#5C1A1B", "oxblood-700": "#802426", "oxblood-500": "#A33A3C",
      "racing-deep": "#0C2119", "racing-900": "#143326", "racing-700": "#1E4D3B", "racing-500": "#2E6B53",
      parchment: "#E5DEC9", "parchment-dim": "#BDB6A2", "parchment-muted": "#8C8676",
      gold: "#B89F5D", "gold-light": "#D4BF85", "gold-dark": "#8A7743",
    },
  },
  {
    id: "bodleian",
    name: "Bodleian",
    tagline: "Walnut, vellum & brass",
    motif: "Oak reading desks and the smell of old bindings.",
    colors: {
      "obsidian-950": "#0C0805", "obsidian-900": "#140E09", "obsidian-800": "#1D150E", "obsidian-700": "#271C13", "obsidian-600": "#33251A",
      "oxblood-deep": "#3A1A0E", "oxblood-900": "#5A2A15", "oxblood-700": "#7E3C1E", "oxblood-500": "#A6552C",
      "racing-deep": "#1A1D10", "racing-900": "#2A2E19", "racing-700": "#404626", "racing-500": "#5F6838",
      parchment: "#EEDFC2", "parchment-dim": "#C9B898", "parchment-muted": "#94846A",
      gold: "#C49A4A", "gold-light": "#E0BD72", "gold-dark": "#8F6E31",
    },
  },
  {
    id: "racing-green",
    name: "Paddock",
    tagline: "Deep racing green & polished gold",
    motif: "Goodwood mornings, waxed jackets, a green bonnet.",
    colors: {
      "obsidian-950": "#040A07", "obsidian-900": "#07120D", "obsidian-800": "#0C1C15", "obsidian-700": "#11261D", "obsidian-600": "#183326",
      "oxblood-deep": "#3B1416", "oxblood-900": "#561D20", "oxblood-700": "#7A2A2E", "oxblood-500": "#A0403F",
      "racing-deep": "#0B2A1D", "racing-900": "#12402C", "racing-700": "#1B5C40", "racing-500": "#2C8059",
      parchment: "#E8E3CF", "parchment-dim": "#BCC0A8", "parchment-muted": "#7F8A78",
      gold: "#C2A65A", "gold-light": "#DEC680", "gold-dark": "#8E7939",
    },
  },
  {
    id: "ink-claret",
    name: "Ink & Claret",
    tagline: "Midnight ink, claret & pewter",
    motif: "Fountain pens, sealed letters, candle wax.",
    colors: {
      "obsidian-950": "#06070B", "obsidian-900": "#0B0D14", "obsidian-800": "#12151F", "obsidian-700": "#191D2A", "obsidian-600": "#232838",
      "oxblood-deep": "#3A0F1E", "oxblood-900": "#5A1630", "oxblood-700": "#7E2142", "oxblood-500": "#A9345A",
      "racing-deep": "#0E1A26", "racing-900": "#16283A", "racing-700": "#213A54", "racing-500": "#355878",
      parchment: "#E4E2DA", "parchment-dim": "#B7B6B0", "parchment-muted": "#7F8090",
      gold: "#A8ADB8", "gold-light": "#D0D4DC", "gold-dark": "#767B88",
    },
  },
  {
    id: "marble-hall",
    name: "Marble Hall",
    tagline: "Veined stone, verdigris & gilt",
    motif: "Colonnades, cold marble and a gilded clock.",
    colors: {
      "obsidian-950": "#0A0A0A", "obsidian-900": "#111111", "obsidian-800": "#191919", "obsidian-700": "#222222", "obsidian-600": "#2E2E2E",
      "oxblood-deep": "#3A1C1A", "oxblood-900": "#572925", "oxblood-700": "#7A3A33", "oxblood-500": "#A05246",
      "racing-deep": "#0E211F", "racing-900": "#16332F", "racing-700": "#234B45", "racing-500": "#3C6E66",
      parchment: "#ECEAE4", "parchment-dim": "#C2BFB6", "parchment-muted": "#8D8A82",
      gold: "#C8A75E", "gold-light": "#E6CC8C", "gold-dark": "#937A3E",
    },
  },
];

export const DEFAULT_THEME = THEMES[0];

export function hexToChannels(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function themeVars(t: Theme) {
  return Object.entries(t.colors)
    .map(([k, v]) => `--c-${k}:${hexToChannels(v)};`)
    .join("");
}

/** Runs before first paint (inlined in <head>) so a saved theme never flashes. */
export function themeBootScript() {
  const map = Object.fromEntries(THEMES.map((t) => [t.id, themeVars(t)]));
  return `try{var m=${JSON.stringify(map)};var id=JSON.parse(localStorage.getItem("lifeos:theme")||'"${DEFAULT_THEME.id}"');if(m[id]){var s=document.createElement("style");s.id="lifeos-theme";s.textContent=":root{"+m[id]+"}";document.head.appendChild(s);document.documentElement.dataset.lifeosTheme=id}}catch(e){}`;
}
