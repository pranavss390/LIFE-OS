"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CloudRain, Flame, Pause, Play, RotateCcw, Volume2, Waves, Wind, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { chime, startAmbient, type AmbientKind } from "@/lib/audio";
import { cn, dayKey, formatClock } from "@/lib/utils";

export type Guide = "silent" | "box" | "478";
export interface MeditationPrefs {
  minutes: number;
  guide: Guide;
}
export const MEDITATION_DEFAULTS: MeditationPrefs = { minutes: 10, guide: "box" };

/** Breath patterns: [label, seconds, target scale] */
const PATTERNS: Record<Exclude<Guide, "silent">, [string, number, number][]> = {
  box: [
    ["Breathe in", 4, 1],
    ["Hold", 4, 1],
    ["Breathe out", 4, 0.55],
    ["Hold", 4, 0.55],
  ],
  "478": [
    ["Breathe in", 4, 1],
    ["Hold", 7, 1],
    ["Breathe out", 8, 0.55],
  ],
};

const SOUNDS: { kind: AmbientKind; label: string; icon: LucideIcon }[] = [
  { kind: "rain", label: "Rain on glass", icon: CloudRain },
  { kind: "hearth", label: "Library hearth", icon: Flame },
  { kind: "ocean", label: "Distant sea", icon: Waves },
  { kind: "drone", label: "Singing bowl", icon: Wind },
];

const C = (n: string, a = 1) => `rgb(var(--c-${n}) / ${a})`;

/** A tiny painted vignette for each ambience; animates while it plays. */
function SoundArt({ kind, on }: { kind: AmbientKind; on: boolean }) {
  return (
    <svg viewBox="0 0 160 80" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      {kind === "rain" && (
        <>
          <rect width="160" height="80" style={{ fill: C("racing-deep") }} />
          <path d="M0 62 Q 40 50 80 58 T 160 54 V80 H0 Z" style={{ fill: C("obsidian-950") }} />
          {Array.from({ length: 18 }).map((_, i) => (
            <motion.line
              key={i}
              x1={(i * 37) % 160}
              x2={((i * 37) % 160) - 4}
              y1={-10}
              y2={2}
              style={{ stroke: C("parchment", 0.35) }}
              strokeWidth={1}
              animate={on ? { y: [0, 90] } : { y: 10 + ((i * 13) % 50) }}
              transition={on ? { duration: 0.9 + (i % 4) * 0.15, repeat: Infinity, delay: (i % 6) * 0.12, ease: "linear" } : { duration: 0.4 }}
            />
          ))}
        </>
      )}
      {kind === "hearth" && (
        <>
          <rect width="160" height="80" style={{ fill: C("oxblood-deep") }} />
          <rect x="44" y="14" width="72" height="66" rx="4" style={{ fill: C("obsidian-950") }} />
          <path d="M44 14 h72 v6 h-72 z" style={{ fill: C("gold-dark") }} />
          <motion.path
            d="M80 30 C 96 46, 96 62, 80 70 C 64 62, 64 46, 80 30 Z"
            style={{ fill: C("gold"), originX: "80px", originY: "70px" }}
            animate={on ? { scaleY: [1, 1.15, 0.92, 1.08, 1] } : { scaleY: 0.8 }}
            transition={{ duration: 1.6, repeat: on ? Infinity : 0 }}
          />
          <path d="M80 46 C 88 54, 88 64, 80 70 C 72 64, 72 54, 80 46 Z" style={{ fill: C("gold-light") }} />
          <rect x="58" y="70" width="44" height="5" rx="2" style={{ fill: C("oxblood-700") }} />
        </>
      )}
      {kind === "ocean" && (
        <>
          <rect width="160" height="80" style={{ fill: C("obsidian-900") }} />
          <circle cx="120" cy="22" r="9" style={{ fill: C("parchment", 0.8) }} />
          {[0, 1, 2].map((i) => (
            <motion.path
              key={i}
              d={`M-20 ${44 + i * 12} Q 10 ${36 + i * 12} 40 ${44 + i * 12} T 100 ${44 + i * 12} T 160 ${44 + i * 12} T 220 ${44 + i * 12} V80 H-20 Z`}
              style={{ fill: C(i === 0 ? "racing-700" : i === 1 ? "racing-900" : "racing-deep") }}
              animate={on ? { x: [0, -30, 0] } : { x: 0 }}
              transition={{ duration: 5 + i * 1.5, repeat: on ? Infinity : 0, ease: "easeInOut" }}
            />
          ))}
        </>
      )}
      {kind === "drone" && (
        <>
          <rect width="160" height="80" style={{ fill: C("obsidian-800") }} />
          {[0, 1, 2].map((i) => (
            <motion.ellipse
              key={i}
              cx="80"
              cy="48"
              rx={30 + i * 18}
              ry={10 + i * 6}
              style={{ fill: "none", stroke: C("gold", 0.5 - i * 0.14) }}
              animate={on ? { scale: [1, 1.12, 1], opacity: [0.8, 0.3, 0.8] } : { scale: 1 }}
              transition={{ duration: 3, repeat: on ? Infinity : 0, delay: i * 0.4 }}
            />
          ))}
          <path d="M58 40 Q 80 70 102 40 Z" style={{ fill: C("gold-dark") }} />
          <ellipse cx="80" cy="40" rx="22" ry="4" style={{ fill: C("gold-light") }} />
        </>
      )}
    </svg>
  );
}

export function Meditation() {
  const [prefs, , { hydrated: prefsReady }] = useLocalStorage<MeditationPrefs>("meditation-prefs", MEDITATION_DEFAULTS);
  const [minutes, setMinutes] = useState(MEDITATION_DEFAULTS.minutes);
  const [guide, setGuide] = useState<Guide>(MEDITATION_DEFAULTS.guide);
  // Start each visit from the defaults set in Mind › Settings
  useEffect(() => {
    if (!prefsReady) return;
    setMinutes(prefs.minutes || MEDITATION_DEFAULTS.minutes);
    setGuide(prefs.guide || MEDITATION_DEFAULTS.guide);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsReady]);
  const [remaining, setRemaining] = useState(600);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState(0);
  const [active, setActive] = useState<AmbientKind[]>([]);
  const [volume, setVolume] = useState(0.35);
  const [log, setLog] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const players = useRef<Partial<Record<AmbientKind, ReturnType<typeof startAmbient>>>>({});
  const endsAt = useRef(0);
  const total = minutes * 60;

  useEffect(() => {
    if (!running) setRemaining(minutes * 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minutes]);

  // Countdown
  useEffect(() => {
    if (!running) return;
    endsAt.current = Date.now() + remaining * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, Math.round((endsAt.current - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        clearInterval(id);
        setRunning(false);
        chime(1.2);
        const k = dayKey();
        setLog((l) => ({ ...l, [k]: (l[k] ?? 0) + minutes }));
      }
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // Breath phase cycling
  useEffect(() => {
    if (!running || guide === "silent") return;
    const pattern = PATTERNS[guide];
    let i = 0;
    setPhase(0);
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(() => {
        i = (i + 1) % pattern.length;
        setPhase(i);
        next();
      }, pattern[i][1] * 1000);
    };
    next();
    return () => clearTimeout(t);
  }, [running, guide]);

  // Ambient layers
  const toggleSound = (kind: AmbientKind) => {
    const p = players.current[kind];
    if (p) {
      p.stop();
      delete players.current[kind];
      setActive((a) => a.filter((k) => k !== kind));
    } else {
      players.current[kind] = startAmbient(kind, volume);
      setActive((a) => [...a, kind]);
    }
  };
  useEffect(() => {
    Object.values(players.current).forEach((p) => p?.setVolume(volume));
  }, [volume]);
  useEffect(() => () => Object.values(players.current).forEach((p) => p?.stop()), []);

  const start = () => {
    if (!running && remaining === total) chime(0.8);
    setRunning((r) => !r);
  };

  const pattern = guide !== "silent" ? PATTERNS[guide] : null;
  const [label, secs, scale] = pattern ? pattern[phase % pattern.length] : ["Rest in awareness", 0, 0.8];
  const todayMin = log[dayKey()] ?? 0;

  return (
    <Panel title="Meditation" eyebrow="Guided & custom sittings" icon={Wind} tone="green">
      <div className="grid gap-8 lg:grid-cols-[1fr_260px]">
        <div className="flex flex-col items-center">
          {/* Breathing orb */}
          <div className="relative flex h-72 w-72 items-center justify-center">
            <div className="absolute inset-0 rounded-full border border-parchment/25" />
            <div className="absolute inset-6 rounded-full border border-parchment/15" />
            <motion.div
              className="absolute h-56 w-56 rounded-full border-2 border-gold bg-gold/[0.07]"
              animate={{ scale: running ? scale : 0.8 }}
              transition={{ duration: running && pattern ? secs : 1.2, ease: "easeInOut" }}
            />
            <div className="relative text-center">
              <AnimatePresence mode="wait">
                <motion.p
                  key={running ? label + phase : "idle"}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="font-serif text-lg italic text-parchment"
                >
                  {running ? label : "Be still."}
                </motion.p>
              </AnimatePresence>
              <p className="mt-1 font-display text-5xl tabular text-gold-light">{formatClock(remaining)}</p>
            </div>
          </div>

          <div className="mt-4 h-0.5 w-64 overflow-hidden rounded-full bg-obsidian-600">
            <motion.div className="h-full bg-gold" animate={{ width: `${(1 - remaining / total) * 100}%` }} />
          </div>

          <div className="mt-5 flex items-center gap-2">
            <button
              className="icon-btn"
              aria-label="Reset"
              onClick={() => {
                setRunning(false);
                setRemaining(total);
              }}
            >
              <RotateCcw size={16} />
            </button>
            <button className="btn-gold w-32" onClick={start}>
              {running ? <Pause size={15} /> : <Play size={15} />}
              {running ? "Pause" : remaining < total ? "Resume" : "Begin"}
            </button>
          </div>
          <p className="mt-3 text-xs text-parchment-muted">{todayMin} min sat today</p>
        </div>

        <div className="space-y-5">
          <div>
            <p className="eyebrow mb-2">Duration</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {[3, 5, 10, 20, 30].map((m) => (
                <button
                  key={m}
                  disabled={running}
                  onClick={() => setMinutes(m)}
                  className={cn(
                    "chip px-2.5 py-1 tabular",
                    minutes === m ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-muted hover:text-parchment",
                  )}
                >
                  {m}m
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={180}
                disabled={running}
                className="input w-16 py-1 text-center text-xs tabular"
                value={minutes}
                onChange={(e) => setMinutes(Math.max(1, Math.min(180, Number(e.target.value) || 1)))}
              />
            </div>
          </div>
          <div>
            <p className="eyebrow mb-2">Guidance</p>
            <Segmented
              value={guide}
              onChange={setGuide}
              options={[
                { value: "box", label: "Box" },
                { value: "478", label: "4·7·8" },
                { value: "silent", label: "Silent" },
              ]}
            />
          </div>
          <div>
            <p className="eyebrow mb-2">Ambience</p>
            <div className="grid grid-cols-2 gap-2">
              {SOUNDS.map(({ kind, label, icon: Icon }) => {
                const on = active.includes(kind);
                return (
                  <motion.button
                    key={kind}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => toggleSound(kind)}
                    aria-pressed={on}
                    className={cn(
                      "relative h-20 overflow-hidden rounded-xl border text-left text-xs transition",
                      on ? "border-gold/60 shadow-glow" : "border-parchment/[0.08] opacity-70 hover:border-gold/30 hover:opacity-100",
                    )}
                  >
                    <SoundArt kind={kind} on={on} />
                    <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-obsidian-950/90 to-transparent px-2.5 pb-2 pt-4 text-parchment">
                      <Icon size={13} className={on ? "text-gold" : ""} />
                      {label}
                    </span>
                    {on && <span className="absolute right-2 top-2 h-2 w-2 animate-pulse rounded-full bg-gold" />}
                  </motion.button>
                );
              })}
            </div>
            <label className="mt-3 flex items-center gap-2 text-parchment-muted">
              <Volume2 size={14} />
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-full accent-gold"
              />
            </label>
          </div>
        </div>
      </div>
    </Panel>
  );
}
