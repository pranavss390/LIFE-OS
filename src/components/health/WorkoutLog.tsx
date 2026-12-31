"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Dumbbell, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty, focusField } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useToday } from "@/hooks/useToday";
import { undoBar } from "@/components/ui/Feedback";
import { get, put } from "@/lib/aiStore";
import { cn, dayKey, uid } from "@/lib/utils";

export const SPLITS = ["Push", "Pull", "Legs", "Upper", "Lower", "Conditioning", "Rest"] as const;
export type Split = (typeof SPLITS)[number];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: number;
  weight: number;
}
export interface Session {
  date: string;
  split: Split;
  exercises: Exercise[];
}

const SUGGESTED: Record<Split, string[]> = {
  Push: ["Bench Press", "Overhead Press", "Incline DB Press", "Lateral Raise", "Triceps Pushdown"],
  Pull: ["Deadlift", "Weighted Pull-up", "Barbell Row", "Face Pull", "Hammer Curl"],
  Legs: ["Back Squat", "Romanian Deadlift", "Leg Press", "Walking Lunge", "Calf Raise"],
  Upper: ["Bench Press", "Barbell Row", "Overhead Press", "Pull-up"],
  Lower: ["Front Squat", "Hip Thrust", "Leg Curl", "Calf Raise"],
  Conditioning: ["Rowing 2k", "Sled Push", "Farmer's Carry"],
  Rest: [],
};

export const DEFAULT_PLAN: Split[] = ["Rest", "Push", "Pull", "Legs", "Upper", "Lower", "Conditioning"];

export function WorkoutLog() {
  const [plan, setPlan] = useLocalStorage<Split[]>("workout-plan", DEFAULT_PLAN);
  const [sessions, setSessions] = useLocalStorage<Record<string, Session>>("workout-sessions", {});
  const [draft, setDraft] = useState({ name: "", sets: "3", reps: "8", weight: "" });
  const today = useToday();
  const todayIdx = today ? new Date(today + "T12:00").getDay() : 1;

  const session: Session = sessions[today] ?? { date: today, split: plan[todayIdx], exercises: [] };
  const save = (s: Session) => setSessions((all) => ({ ...all, [today]: s }));

  const remove = (e: Exercise) => {
    const at = session.exercises.indexOf(e);
    save({ ...session, exercises: session.exercises.filter((x) => x.id !== e.id) });
    undoBar(`Deleted “${e.name}”`, () => {
      const all = get<Record<string, Session>>("workout-sessions", {});
      const s = all[session.date];
      if (!s || s.exercises.some((x) => x.id === e.id)) return;
      put("workout-sessions", { ...all, [session.date]: { ...s, exercises: [...s.exercises.slice(0, at), e, ...s.exercises.slice(at)] } });
    });
  };

  const addExercise = (name: string) => {
    if (!name.trim()) return;
    save({
      ...session,
      exercises: [
        ...session.exercises,
        { id: uid(), name: name.trim(), sets: Number(draft.sets) || 0, reps: Number(draft.reps) || 0, weight: Number(draft.weight) || 0 },
      ],
    });
    setDraft((d) => ({ ...d, name: "" }));
  };

  const volume = (s: Session) => s.exercises.reduce((v, e) => v + e.sets * e.reps * e.weight, 0);
  const history = Object.values(sessions)
    .filter((s) => s.date !== today && s.exercises.length)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  return (
    <Panel title="Training Split" eyebrow="Workout logger" icon={Dumbbell}>
      {/* Weekly split */}
      <div className="no-scrollbar -mx-1 mb-5 overflow-x-auto px-1">
      <div className="grid min-w-[540px] grid-cols-7 gap-1.5">
        {DAYS.map((d, i) => (
          <div
            key={d}
            className={cn(
              "rounded-lg border p-1.5 text-center",
              i === todayIdx ? "border-gold/50 bg-racing-700/40 shadow-glow" : "border-parchment/[0.08] bg-obsidian-950/30",
            )}
          >
            <p className={cn("font-sans text-[13px] font-semibold", i === todayIdx ? "text-parchment" : "text-parchment-muted")}>{d}</p>
            <select
              aria-label={`${d} split`}
              className="font-sans mt-1 w-full max-md:py-1.5 cursor-pointer appearance-none bg-transparent text-center text-[13px] text-parchment outline-none"
              value={plan[i]}
              onChange={(e) => setPlan((p) => p.map((x, j) => (j === i ? (e.target.value as Split) : x)))}
            >
              {SPLITS.map((s) => (
                <option key={s} value={s} className="bg-obsidian">
                  {s}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      </div>

      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="eyebrow">Today</p>
          <p className="font-headline text-2xl">{session.split} Day</p>
        </div>
        <div className="text-right">
          <p className="eyebrow">Volume</p>
          <p className="font-headline text-2xl tabular">{volume(session).toLocaleString()}</p>
        </div>
      </div>

      {session.split === "Rest" ? (
        <Empty>A rest day. Walk, stretch, sleep well.</Empty>
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addExercise(draft.name);
            }}
            className="mb-2 grid grid-cols-[1fr_56px_56px_72px_auto] gap-1.5"
          >
            <input className="input" placeholder="Exercise" aria-label="Exercise" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <input className="input px-1 text-center tabular" type="number" min={1} step={1} title="Sets" aria-label="Sets" value={draft.sets} onChange={(e) => setDraft({ ...draft, sets: e.target.value })} />
            <input className="input px-1 text-center tabular" type="number" min={1} step={1} title="Reps" aria-label="Reps" value={draft.reps} onChange={(e) => setDraft({ ...draft, reps: e.target.value })} />
            <input className="input px-1 text-center tabular" placeholder="kg" type="number" min={0} step="any" title="Weight" aria-label="Weight in kg" value={draft.weight} onChange={(e) => setDraft({ ...draft, weight: e.target.value })} />
            <button className="btn-gold px-2.5" type="submit" aria-label="Add exercise">
              <Plus size={15} />
            </button>
          </form>
          <div className="mb-4 flex flex-wrap gap-1">
            {SUGGESTED[session.split]
              .filter((n) => !session.exercises.some((e) => e.name === n))
              .map((n) => (
                <button key={n} className="chip border-parchment/20 text-parchment-muted hover:border-gold/40 hover:text-parchment" onClick={() => setDraft({ ...draft, name: n })}>
                  + {n}
                </button>
              ))}
          </div>

          {session.exercises.length === 0 ? (
            <Empty art="weights" title="No sets logged yet." action={{ label: "Log your first lift", onClick: () => focusField("Exercise") }}>
              Name the exercise, or tap one of the suggestions above.
            </Empty>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="font-sans text-[13px] font-semibold text-parchment-muted">
                  <th className="pb-2 text-left font-medium">Exercise</th>
                  <th className="pb-2 font-medium">Sets × Reps</th>
                  <th className="pb-2 font-medium">Load</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {session.exercises.map((e) => (
                    <motion.tr
                      key={e.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="group border-t border-parchment/20"
                    >
                      <td className="py-2 [overflow-wrap:anywhere]">{e.name}</td>
                      <td className="py-2 text-center tabular text-parchment-dim">
                        {e.sets} × {e.reps}
                      </td>
                      <td className="py-2 text-center tabular">{e.weight ? `${e.weight} kg` : "BW"}</td>
                      <td className="w-8 py-2 text-right">
                        <button
                          className="icon-btn h-6 w-6 transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                          aria-label="Remove"
                          onClick={() => remove(e)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          )}
        </>
      )}

      {history.length > 0 && (
        <div className="mt-5 border-t border-parchment/20 pt-4">
          <p className="eyebrow mb-2">Recent sessions</p>
          <ul className="space-y-1 text-sm">
            {history.map((s) => (
              <li key={s.date} className="flex justify-between text-parchment-dim">
                <span>
                  {s.date} · <span className="text-parchment">{s.split}</span> · {s.exercises.length} lifts
                </span>
                <span className="tabular text-parchment-dim">{volume(s).toLocaleString()} kg</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
