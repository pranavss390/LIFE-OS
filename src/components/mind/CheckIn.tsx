"use client";

import { motion } from "framer-motion";
import { BatteryFull, BatteryLow, BatteryMedium, Cloud, CloudLightning, CloudRain, CloudSun, Focus, Gauge, Sun, Trash2, Zap, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty, focusField } from "@/components/ui/Empty";
import { dropItem } from "@/components/ui/Feedback";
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
    <div className="grid items-start gap-x-16 gap-y-14 lg:grid-cols-[1.15fr_1fr]">
      <div>
        <div className="space-y-9">
          {DIMS.map((d) => (
            <fieldset key={d.key}>
              <legend className="font-headline text-[34px] leading-none">{d.label}</legend>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-0.5 text-[21px]">
                {d.words.map((w, i) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setDraft({ ...draft, [d.key]: i + 1 })}
                    aria-pressed={draft[d.key] === i + 1}
                    aria-label={`${d.label}: ${w}`}
                    className="min-h-[44px] border-b-[3px] border-transparent text-parchment-muted transition-colors hover:text-parchment aria-pressed:border-parchment aria-pressed:text-parchment"
                  >
                    {w}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <input className="input mt-8" placeholder="One line on why, if you like" aria-label="One line on why (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn-gold mt-6 min-h-[50px] px-6" onClick={submit}>
          Save check-in
        </button>
      </div>

      <section>
        <h3 className="font-headline text-[34px] font-normal leading-none">Your weather</h3>
        {recent.length === 0 ? (
          <Empty art="weather" title="No check-ins yet." action={{ label: "Record how you are", onClick: () => focusField(`${DIMS[0].label}: ${DIMS[0].words[draft[DIMS[0].key] - 1]}`) }}>
            How are you, truly? Pick a word for each and your weather builds up here.
          </Empty>
        ) : (
          <>
            <div className="mt-6 space-y-7">
              {DIMS.map((d) => (
                <div key={d.key}>
                  <p className="flex items-baseline justify-between font-sans text-[15px]">
                    <span className="font-semibold">{d.label}</span>
                    <span className="text-parchment-dim">Mostly {d.words[Math.min(5, Math.max(1, Math.round(avg(d.key)))) - 1].toLowerCase()}</span>
                  </p>
                  <div className="mt-2 flex h-16 items-end gap-1" aria-hidden>
                    {[...recent].reverse().map((c) => (
                      <div key={c.id} title={c.note || undefined} className={cn("max-w-[36px] flex-1", d.color)} style={{ height: `${Math.min(1, c[d.key] / 5) * 100}%` }} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <ul className="mt-9 space-y-4">
              {recent.map((c) => {
                const when = new Date(c.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
                return (
                  <li key={c.id} className="group flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[19px] leading-snug [overflow-wrap:anywhere]">{c.note || DIMS.map((d) => d.words[Math.min(5, Math.max(1, Math.round(c[d.key]))) - 1]).join(", ")}</p>
                      <p className="font-sans text-[14px] text-parchment-dim" suppressHydrationWarning>
                        {when}
                      </p>
                    </div>
                    <button
                      className="icon-btn shrink-0 transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                      aria-label={`Delete the check-in from ${when}`}
                      onClick={() => dropItem("checkins", c.id, `Check-in, ${when}`)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
