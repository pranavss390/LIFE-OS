"use client";

import { motion } from "framer-motion";
import { BatteryFull, BatteryLow, BatteryMedium, Cloud, CloudLightning, CloudRain, CloudSun, Focus, Gauge, Sun, Zap, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty, focusField } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cn, uid } from "@/lib/utils";

type Dim = "mood" | "focus" | "energy";
export interface CheckIn {
  id: string;
  at: string;
  mood: number;
  focus: number;
  energy: number;
  note: string;
}

const DIMS: { key: Dim; label: string; low: string; high: string; color: string; icons: LucideIcon[]; words: string[] }[] = [
  { key: "mood", label: "Mood", low: "Melancholy", high: "Serene", color: "bg-gold", icons: [CloudLightning, CloudRain, Cloud, CloudSun, Sun], words: ["Stormy", "Grey", "Overcast", "Bright spells", "Clear"] },
  { key: "focus", label: "Focus", low: "Scattered", high: "Lucid", color: "bg-racing-500", icons: [Focus, Focus, Focus, Focus, Focus], words: ["Scattered", "Drifting", "Present", "Sharp", "Lucid"] },
  { key: "energy", label: "Energy", low: "Depleted", high: "Vigorous", color: "bg-oxblood-500", icons: [BatteryLow, BatteryLow, BatteryMedium, BatteryFull, Zap], words: ["Depleted", "Tired", "Steady", "Strong", "Vigorous"] },
];

export function CheckIns() {
  const [items, setItems] = useLocalStorage<CheckIn[]>("checkins", []);
  const [draft, setDraft] = useState<Record<Dim, number>>({ mood: 3, focus: 3, energy: 3 });
  const [note, setNote] = useState("");

  const recent = [...items].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 14);
  const avg = (k: Dim) => (recent.length ? recent.reduce((s, c) => s + c[k], 0) / recent.length : 0);

  const submit = () => {
    setItems((all) => [...all, { id: uid(), at: new Date().toISOString(), ...draft, note: note.trim() }]);
    setNote("");
  };

  return (
    <Panel eyebrow="Mood · Focus · Energy" icon={Gauge} delay={0.1}>
      <div className="space-y-4">
        {DIMS.map((d) => (
          <div key={d.key}>
            <div className="font-sans mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-parchment">{d.label}</span>
              <span className="font-serif text-parchment-muted">
                {d.low} — {d.high}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => {
                const Icon = d.icons[n - 1];
                const on = draft[d.key] === n;
                return (
                  <motion.button
                    key={n}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setDraft({ ...draft, [d.key]: n })}
                    title={d.words[n - 1]}
                    aria-label={`${d.label}: ${d.words[n - 1]}`}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[13px] transition",
                      on
                        ? "border-gold bg-gold text-obsidian"
                        : n <= draft[d.key]
                          ? "border-gold/30 bg-gold/10 text-gold-light"
                          : "border-parchment/[0.08] text-parchment-muted hover:border-gold/30",
                    )}
                  >
                    <Icon size={d.key === "focus" ? 10 + n * 2.5 : 18} strokeWidth={1.6} />
                    <span className="hidden sm:block">{d.words[n - 1]}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        ))}
        <input className="input" placeholder="One line on why (optional)" aria-label="One line on why (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn-gold w-full" onClick={submit}>
          Record check-in
        </button>
      </div>

      <div className="mt-6 border-t border-parchment/20 pt-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="eyebrow">Last {recent.length || 0} check-ins</p>
          {recent.length > 0 && (
            <div className="font-sans flex gap-3 text-[13px] tabular text-parchment-muted">
              {DIMS.map((d) => (
                <span key={d.key} className="flex items-center gap-1">
                  <span className={cn("h-1.5 w-1.5 rounded-full", d.color)} />
                  {avg(d.key).toFixed(1)}
                </span>
              ))}
            </div>
          )}
        </div>
        {recent.length === 0 ? (
          <Empty art="weather" title="No check-ins yet." action={{ label: "Record how you are", onClick: () => focusField(`${DIMS[0].label}: ${DIMS[0].words[draft[DIMS[0].key] - 1]}`) }}>
            How are you, truly? Pick a word for each above and your weather builds up here.
          </Empty>
        ) : (
          <>
            <div className="flex h-24 items-end gap-1">
              {[...recent].reverse().map((c) => (
                <div key={c.id} className="group relative flex flex-1 items-end gap-px" title={c.note || undefined}>
                  {DIMS.map((d) => (
                    <motion.div
                      key={d.key}
                      className={cn("flex-1 rounded-t-sm opacity-80", d.color)}
                      initial={{ height: 0 }}
                      animate={{ height: `${(c[d.key] / 5) * 88}px` }}
                    />
                  ))}
                </div>
              ))}
            </div>
            <ul className="font-sans mt-3 max-h-32 space-y-1 overflow-y-auto text-xs">
              {recent
                .filter((c) => c.note)
                .map((c) => (
                  <li key={c.id} className="text-parchment-dim">
                    <span className="tabular text-parchment-muted" suppressHydrationWarning>
                      {new Date(c.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                    </span>{" "}
                    — <span className="font-serif">{c.note}</span>
                  </li>
                ))}
            </ul>
          </>
        )}
      </div>
    </Panel>
  );
}
