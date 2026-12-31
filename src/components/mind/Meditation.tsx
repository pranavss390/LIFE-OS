"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { NumberInput } from "@/components/ui/NumberInput";
import { chime, startAmbient, type AmbientKind } from "@/lib/audio";
import { dayKey, formatClock } from "@/lib/utils";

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

const SOUNDS: { kind: AmbientKind; label: string }[] = [
  { kind: "rain", label: "Rain" },
  { kind: "hearth", label: "Fire" },
  { kind: "ocean", label: "Sea" },
  { kind: "drone", label: "Singing bowl" },
];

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

  const setting = "grid grid-cols-[84px_1fr] items-baseline gap-x-4";

  return (
    <div className="grid items-center gap-x-16 gap-y-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* The breath: one circle of ink that grows and shrinks with it */}
      <div className="relative mx-auto flex aspect-square w-full max-w-[300px] items-center justify-center md:max-w-[480px]">
        <motion.div
          className="absolute inset-0 rounded-full bg-parchment"
          initial={false}
          animate={{ scale: running ? scale : 0.8 }}
          transition={{ duration: running && pattern ? secs : 1.2, ease: "easeInOut" }}
        />
        <AnimatePresence mode="wait">
          <motion.p
            key={running ? label + phase : "idle"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="relative px-10 text-center font-headline text-[34px] leading-none text-obsidian md:text-[52px]"
          >
            {running ? label : "Be still"}
          </motion.p>
        </AnimatePresence>
      </div>

      <div>
        <p className="-ml-[0.03em] font-headline text-[clamp(104px,34vw,170px)] leading-[0.86] tracking-[-0.03em] tabular md:text-[clamp(130px,15vw,224px)]" role="timer" aria-label={`${formatClock(remaining)} left`}>
          {formatClock(remaining)}
        </p>
        <div className="mt-6 h-2 bg-obsidian-600" aria-hidden>
          <div className="h-full origin-left bg-gold transition-transform duration-300 ease-linear" style={{ transform: `scaleX(${1 - remaining / total})` }} />
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button className="btn-gold min-h-[50px] min-w-[136px] px-6" onClick={start}>
            {running ? "Pause" : remaining < total ? "Carry on" : "Begin"}
          </button>
          {(running || remaining < total) && (
            <button
              className="link py-2"
              onClick={() => {
                setRunning(false);
                setRemaining(total);
              }}
            >
              Start again
            </button>
          )}
          <span className="font-sans text-[14px] text-parchment-dim">{todayMin ? `${todayMin} minutes sat today` : "Not sat yet today"}</span>
        </div>

        <div className="mt-9 space-y-4">
          <div className={setting}>
            <span className="font-sans text-[15px] font-semibold">Minutes</span>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              {[3, 5, 10, 20, 30].map((m) => (
                <button key={m} disabled={running} onClick={() => setMinutes(m)} aria-pressed={minutes === m} aria-label={`${m} minutes`} className="pick min-w-[24px] tabular">
                  {m}
                </button>
              ))}
              <NumberInput aria-label="Minutes" min={1} max={180} disabled={running} className="input w-16 py-1 text-center font-sans tabular" value={minutes} onChange={setMinutes} />
            </div>
          </div>
          <div className={setting}>
            <span className="font-sans text-[15px] font-semibold">Breath</span>
            <Segmented
              value={guide}
              onChange={setGuide}
              options={[
                { value: "box", label: "Box" },
                { value: "478", label: "4, 7, 8" },
                { value: "silent", label: "Silent" },
              ]}
            />
          </div>
          <div className={setting}>
            <span className="font-sans text-[15px] font-semibold">Sound</span>
            <div>
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {SOUNDS.map(({ kind, label }) => (
                  <button key={kind} onClick={() => toggleSound(kind)} aria-pressed={active.includes(kind)} className="pick">
                    {label}
                  </button>
                ))}
              </div>
              {active.length > 0 && (
                <label className="mt-3 flex max-w-[280px] items-center gap-3 font-sans text-[14px] text-parchment-dim">
                  Volume
                  <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-full accent-gold" />
                </label>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
