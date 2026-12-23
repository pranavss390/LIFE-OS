"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BookMarked } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useToday } from "@/hooks/useToday";

const MEDITATIONS: { text: string; author: string; prompt: string }[] = [
  { text: "You have power over your mind — not outside events. Realize this, and you will find strength.", author: "Marcus Aurelius", prompt: "What lay outside your control today, and how did you meet it?" },
  { text: "We suffer more often in imagination than in reality.", author: "Seneca", prompt: "Which worry today proved larger in thought than in fact?" },
  { text: "First say to yourself what you would be; and then do what you have to do.", author: "Epictetus", prompt: "Who did you intend to be today? Where did your actions agree?" },
  { text: "Waste no more time arguing about what a good man should be. Be one.", author: "Marcus Aurelius", prompt: "Name one concrete act of virtue you performed, or failed to." },
  { text: "Luck is what happens when preparation meets opportunity.", author: "Seneca", prompt: "What did you prepare today that your future self will thank you for?" },
  { text: "No man is free who is not master of himself.", author: "Epictetus", prompt: "Where did impulse govern you today, and where did reason?" },
  { text: "The happiness of your life depends upon the quality of your thoughts.", author: "Marcus Aurelius", prompt: "Which thought returned most often today? Is it worth keeping?" },
];

export interface Entry {
  morning: string;
  evening: string;
  gratitude: string;
}
const EMPTY: Entry = { morning: "", evening: "", gratitude: "" };

/** Writing that runs past midnight stays on the page it began on until this long after the last keystroke. */
const STILL_WRITING = 10 * 60_000;

export function Journal() {
  const [entries, setEntries] = useLocalStorage<Record<string, Entry>>("journal", {});
  const now = useToday();
  const typedAt = useRef(0);
  const [today, setToday] = useState("");
  const [tab, setTab] = useState<"morning" | "evening">("morning");
  const [viewing, setViewing] = useState<string | null>(null);

  useEffect(() => {
    if (!now) return;
    const turn = () => {
      setToday(now);
      setTab(new Date().getHours() >= 15 ? "evening" : "morning");
    };
    if (Date.now() - typedAt.current >= STILL_WRITING) return turn();
    const id = setInterval(() => Date.now() - typedAt.current >= STILL_WRITING && turn(), 5_000);
    return () => clearInterval(id);
  }, [now]);

  const dayOfYear = today ? Math.floor((Date.parse(today) - Date.parse(today.slice(0, 4) + "-01-01")) / 864e5) : 0;
  const m = MEDITATIONS[dayOfYear % MEDITATIONS.length];
  const entry = entries[today] ?? EMPTY;
  const update = (patch: Partial<Entry>) => {
    if (!today) return;
    typedAt.current = Date.now();
    setEntries((all) => ({ ...all, [today]: { ...(all[today] ?? EMPTY), ...patch } }));
  };

  const past = Object.entries(entries)
    .filter(([d, e]) => d !== today && (e.morning || e.evening || e.gratitude))
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 10);

  const words = (entry.morning + " " + entry.evening + " " + entry.gratitude).trim().split(/\s+/).filter(Boolean).length;

  return (
    <Panel eyebrow="Meditations & reflection" icon={BookMarked} delay={0.05}>
      <figure className="relative mb-5 border-l-2 border-oxblood-500/70 py-1 pl-5">
        
        <blockquote className="font-serif text-xl italic leading-snug text-parchment">{m.text}</blockquote>
        <figcaption className="mt-2 text-xs text-parchment-muted">— {m.author}</figcaption>
      </figure>

      <div className="mb-3 flex items-center justify-between">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "morning", label: "Morning intention" },
            { value: "evening", label: "Evening review" },
          ]}
        />
        <span className="text-[13px] tabular text-parchment-muted">{words} words</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
          <p className="mb-2 font-serif text-[15px] italic text-parchment-dim">
            {tab === "morning" ? "What must be done today, and what kind of person will do it?" : m.prompt}
          </p>
          <textarea
            className="input min-h-[150px] resize-y bg-obsidian-950/40 font-serif text-[17px] leading-relaxed"
            style={{ backgroundImage: "repeating-linear-gradient(transparent, transparent 27px, rgb(var(--c-parchment) / 0.12) 28px)" }}
            value={entry[tab]}
            onChange={(e) => update({ [tab]: e.target.value })}
            aria-label={tab === "morning" ? "Morning intention" : "Evening review"}
            placeholder="Write freely…"
          />
        </motion.div>
      </AnimatePresence>

      <label className="mt-3 block">
        <span className="eyebrow">Three things I am grateful for</span>
        <input className="input mt-1 font-serif text-[15px]" value={entry.gratitude} onChange={(e) => update({ gratitude: e.target.value })} placeholder="…" />
      </label>

      {past.length > 0 && (
        <div className="mt-5 border-t border-parchment/[0.08] pt-4">
          <p className="eyebrow mb-2">Previous pages</p>
          <div className="flex flex-wrap gap-1.5">
            {past.map(([d]) => (
              <button
                key={d}
                onClick={() => setViewing(viewing === d ? null : d)}
                className={viewing === d ? "chip border-gold bg-gold/15 text-gold-light" : "chip border-parchment/10 text-parchment-muted hover:text-parchment"}
              >
                {d}
              </button>
            ))}
          </div>
          <AnimatePresence>
            {viewing && entries[viewing] && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="mt-3 space-y-2 border-t border-parchment/40 pt-3 font-serif text-[15px] text-parchment-dim">
                  {entries[viewing].morning && <p><span className="eyebrow mr-2">AM</span>{entries[viewing].morning}</p>}
                  {entries[viewing].evening && <p><span className="eyebrow mr-2">PM</span>{entries[viewing].evening}</p>}
                  {entries[viewing].gratitude && <p><span className="eyebrow mr-2">Gratitude</span>{entries[viewing].gratitude}</p>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </Panel>
  );
}
