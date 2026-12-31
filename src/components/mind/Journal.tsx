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

  const friendly = (d: string) => new Date(d + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

  return (
    <div className="grid items-start gap-x-16 gap-y-14 lg:grid-cols-[1.7fr_1fr]">
      <div>
        <div className="mb-6 flex items-center justify-between gap-4">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "morning", label: "Morning" },
              { value: "evening", label: "Evening" },
            ]}
          />
          <span className="font-sans text-[14px] tabular text-parchment-dim">
            {words} {words === 1 ? "word" : "words"}
          </span>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
            <p className="mb-5 font-headline text-[30px] leading-[1.06] md:text-[40px]">{tab === "morning" ? "What must be done today, and what kind of person will do it?" : m.prompt}</p>
            <textarea
              className="input min-h-[300px] resize-y !text-[20px] !leading-[34px]"
              value={entry[tab]}
              onChange={(e) => update({ [tab]: e.target.value })}
              aria-label={tab === "morning" ? "Morning intention" : "Evening review"}
              placeholder="Write freely"
            />
          </motion.div>
        </AnimatePresence>

        <label className="mt-9 block">
          <span className="font-sans text-[15px] font-semibold">Three things I am grateful for</span>
          <input className="input mt-1" value={entry.gratitude} onChange={(e) => update({ gratitude: e.target.value })} />
        </label>
      </div>

      <div className="space-y-12">
        <figure>
          <blockquote className="font-serif text-[25px] italic leading-[1.28]">{m.text}</blockquote>
          <figcaption className="mt-3 font-sans text-[14px] text-parchment-dim">{m.author}</figcaption>
        </figure>

        {past.length > 0 && (
          <section>
            <h3 className="mb-3 font-headline text-[30px] font-normal leading-none">Earlier pages</h3>
            <ul>
              {past.map(([d, e]) => (
                <li key={d}>
                  <button onClick={() => setViewing(viewing === d ? null : d)} aria-expanded={viewing === d} className="group flex min-h-[44px] w-full items-baseline gap-4 py-1.5 text-left">
                    <span className="w-[92px] shrink-0 font-sans text-[14px] font-semibold group-hover:text-gold">{friendly(d)}</span>
                    {viewing !== d && <span className="min-w-0 truncate text-[17px] text-parchment-dim">{e.morning || e.evening || e.gratitude}</span>}
                  </button>
                  {viewing === d && (
                    <div className="space-y-4 pb-5 text-[18px] leading-relaxed">
                      {(
                        [
                          ["Morning", e.morning],
                          ["Evening", e.evening],
                          ["Grateful for", e.gratitude],
                        ] as const
                      )
                        .filter(([, text]) => text)
                        .map(([l, text]) => (
                          <div key={l}>
                            <p className="font-sans text-[14px] font-semibold text-parchment-dim">{l}</p>
                            <p className="whitespace-pre-line [overflow-wrap:anywhere]">{text}</p>
                          </div>
                        ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
