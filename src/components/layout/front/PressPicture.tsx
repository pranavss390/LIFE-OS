"use client";

import { useEffect, useRef } from "react";
import { cn, dayKey } from "@/lib/utils";

/**
 * The photographs: each chapter's object, lit for the hour it is, printed as halftone dots
 * in the inks of the current edition. The frames are plain grey renders in public/press.
 */
const HOURS = [8, 12, 16.5, 20];
/** `edge`: where the subject ends in the frame, as a share of its width. `rest`: which part is kept when cropped, 0 top to 1 bottom. */
const SCENES = {
  court: { hours: [6.3, 8, 10, 12, 14, 16, 17.7, 20], edge: 0.69, rest: 0.75, alt: "The steps of a courthouse" },
  books: { hours: HOURS, edge: 1, rest: 0.45, alt: "A stack of old law reports" },
  note: { hours: HOURS, edge: 1, rest: 0.5, alt: "An open notebook, a pen and a bottle of ink" },
  bell: { hours: HOURS, edge: 1, rest: 0.45, alt: "Three kettlebells" },
  bowl: { hours: HOURS, edge: 1, rest: 0.5, alt: "A singing bowl and two smooth stones" },
  clock: { hours: HOURS, edge: 1, rest: 0.4, alt: "An alarm clock" },
};
export type SceneName = keyof typeof SCENES;
type Scene = (typeof SCENES)[SceneName];

const PRINTED = "sepra-printed";

const frames = new Map<string, Promise<HTMLImageElement>>();
const frame = (scene: SceneName, hour: number, night: boolean) => {
  const src = `press/${scene}-${String(hour).replace(".", "_")}-${night ? "night" : "day"}.webp`;
  let got = frames.get(src);
  if (!got) {
    got = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        frames.delete(src); // try again next time
        reject(new Error(src));
      };
      img.src = src;
    });
    frames.set(src, got);
  }
  return got;
};

const ink = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--c-${name}`).trim().split(/\s+/).map(Number);

interface Print {
  /** pixels per CSS pixel */
  k: number;
  /** 0 to 1: how far the dots have grown */
  grown: number;
  phone: boolean;
  /** black on white, for a printer */
  paper?: boolean;
}

function print(cv: HTMLCanvasElement, a: HTMLImageElement, b: HTMLImageElement, mix: number, night: boolean, { edge, rest }: Scene, { k, grown, phone, paper }: Print) {
  const W = Math.round(cv.clientWidth * k);
  const H = Math.round(cv.clientHeight * k);
  const x = cv.getContext("2d", { willReadFrequently: true });
  if (!W || !H || !x) return;
  cv.width = W;
  cv.height = H;
  // on a phone an object fills the width; elsewhere the picture stops short of the headline
  const whole = phone && edge === 1;
  const s = Math.max(H / a.height, (W * (whole ? 1 : 0.9)) / (edge * a.width));
  const dw = a.width * s;
  const dh = a.height * s;
  const ox = edge === 1 ? Math.min(0, (W - dw) / 2) : Math.min(0, W * 0.9 - dw * edge);
  const oy = (H - dh) * rest;
  x.fillStyle = night ? "#000" : "#fff";
  x.fillRect(0, 0, W, H);
  x.drawImage(a, ox, oy, dw, dh);
  x.globalAlpha = mix;
  x.drawImage(b, ox, oy, dw, dh);
  x.globalAlpha = 1;

  const I = paper ? [0, 0, 0] : ink("parchment");
  const A = paper ? I : ink("gold");
  const d = x.getImageData(0, 0, W, H);
  const p = d.data;
  // tone → how much ink, and how much of it is the accent
  const tone = new Float32Array(256);
  const hot = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const L = i / 255;
    tone[i] = Math.min(1, Math.max(0, night ? Math.pow(L, 1.15) * 1.08 : 1 - Math.pow(L, 0.8) * 1.04)) * grown;
    hot[i] = night ? (L < 0.12 || L > 0.8 ? 0 : Math.max(0, Math.min(1, (1 - Math.abs(L - 0.42) / 0.38) * 1.5))) : 0;
  }
  // the screen: a grid of dots at 45 degrees
  const f = (Math.PI * Math.SQRT1_2) / ((phone ? 2.6 : 3.1) * k);
  const wave = new Float32Array(W + H);
  for (let i = 0; i < W + H; i++) wave[i] = Math.cos(i * f);
  // fade into the page: to the right beside the headline, downwards on a phone
  const fade = new Float32Array(W).fill(1);
  const right = edge === 1 ? Math.min(1, (ox + dw) / W) : 1;
  const run = edge === 1 ? 0.22 : 0.14;
  if (!phone) for (let i = 0; i < W; i++) fade[i] = 1 - Math.min(1, Math.max(0, (i / W - right + run) / run));
  // an object stands on its own floor, which fades out below it
  const floats = edge === 1;
  const soft = 0.11;
  for (let y = 0, n = 0; y < H; y++) {
    const low = phone ? 1 - Math.min(1, Math.max(0, (y / H - 0.84) / 0.16)) : floats ? 1 - Math.min(1, Math.max(0, (y / H - 0.8) / 0.2)) : 1;
    for (let i = 0; i < W; i++, n += 4) {
      const v = p[n];
      const t = tone[v] * fade[i] * low;
      let q = 0;
      if (t > 0.015) {
        const dot = 0.5 + wave[i + y] * wave[Math.abs(i - y)] * 0.5;
        q = ((t * (1 + 2 * soft) - soft - 1 + dot) / soft) * 0.5 + 0.5;
        q = q < 0 ? 0 : q > 1 ? 1 : q;
      }
      const m = hot[v];
      p[n] = I[0] + (A[0] - I[0]) * m;
      p[n + 1] = I[1] + (A[1] - I[1]) * m;
      p[n + 2] = I[2] + (A[2] - I[2]) * m;
      p[n + 3] = q * 255;
    }
  }
  x.putImageData(d, 0, 0);
}

/** `still`: a small picture of a day gone by, which draws once and stays. `paper`: the same for the printer, black on white. */
export function PressPicture({ scene, now, className, still, paper }: { scene: SceneName; now: Date; className?: string; still?: boolean; paper?: boolean }) {
  const { hours, alt } = SCENES[scene];
  const ref = useRef<HTMLCanvasElement>(null);
  // the light moves slowly: a new print every ten minutes is plenty
  const hour = Math.floor((now.getHours() + now.getMinutes() / 60) * 6) / 6;
  const today = dayKey(now);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let live = true;
    let raf = 0;
    let wait: ReturnType<typeof setTimeout>;

    const draw = async (firstOfDay = false) => {
      const [r, g, b] = ink("obsidian-900");
      const night = !paper && (r * 0.3 + g * 0.59 + b * 0.11) / 255 < 0.4;
      const h = hour < 5.5 || hour > 20 ? 20 : Math.max(hours[0], hour);
      let i = 0;
      while (i < hours.length - 2 && hours[i + 1] <= h) i++;
      const mix = Math.min(1, (h - hours[i]) / (hours[i + 1] - hours[i]));
      let pair: HTMLImageElement[];
      try {
        pair = await Promise.all([frame(scene, hours[i], night), frame(scene, hours[i + 1], night)]);
      } catch {
        cv.dataset.drawn = "none";
        return; // offline before the first visit: the page reads well without it
      }
      if (!live) return;
      const phone = still || paper || window.innerWidth < 768;
      const full = paper ? 3 : Math.min(window.devicePixelRatio || 1, 2);
      const go = (grown: number, k: number) => print(cv, pair[0], pair[1], mix, night, SCENES[scene], { k, grown, phone, paper });
      cancelAnimationFrame(raf);
      if (!firstOfDay) {
        go(1, full);
        cv.dataset.drawn = "yes";
        return;
      }
      // The day's first look: the dots grow into the picture, once
      const t0 = performance.now();
      const step = (t: number) => {
        const x = Math.min(1, Math.max(0, (t - t0) / 900));
        go(1 - Math.pow(1 - x, 3), x < 1 ? 1 : full);
        if (x < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    const seen = scene === "court" ? PRINTED : `${PRINTED}-${scene}`;
    let fresh = false;
    if (!still && !paper) try {
      fresh = !matchMedia("(prefers-reduced-motion: reduce)").matches && localStorage.getItem(seen) !== today;
      localStorage.setItem(seen, today);
    } catch {}
    let size = `${cv.clientWidth}x${cv.clientHeight}`;
    void draw(fresh);
    const again = () => {
      clearTimeout(wait);
      wait = setTimeout(() => live && void draw(), 80);
    };
    const box = new ResizeObserver(() => {
      const s = `${cv.clientWidth}x${cv.clientHeight}`;
      if (s === size) return;
      size = s;
      again();
    });
    box.observe(cv);
    // another edition, or day turning to night
    const look = new MutationObserver(again);
    look.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode", "data-lifeos-theme"] });
    const dark = matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", again);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      clearTimeout(wait);
      box.disconnect();
      look.disconnect();
      dark.removeEventListener("change", again);
    };
  }, [scene, hours, hour, today, still, paper]);

  return <canvas ref={ref} role="img" aria-label={still || paper ? alt : `${alt}, in the light of this hour`} className={cn("block", className)} />;
}
