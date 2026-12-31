"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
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
    <section>
      {/* The week's plan */}
      <div className="no-scrollbar -mx-4 mb-12 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="grid min-w-[620px] grid-cols-7 gap-3">
          {DAYS.map((d, i) => (
            <div key={d}>
              <p className={cn("font-sans text-[14px] font-semibold", i === todayIdx ? "text-gold" : "text-parchment-dim")}>{i === todayIdx ? "Today" : d}</p>
              <select
                aria-label={`${d} split`}
                className={cn("min-h-[44px] w-full cursor-pointer appearance-none bg-transparent font-headline text-[24px] outline-none hover:text-gold focus-visible:underline", plan[i] === "Rest" && i !== todayIdx && "text-parchment-muted")}
                value={plan[i]}
                onChange={(e) => setPlan((p) => p.map((x, j) => (j === i ? (e.target.value as Split) : x)))}
              >
                {SPLITS.map((s) => (
                  <option key={s} value={s} className="bg-obsidian text-parchment">
                    {s}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h3 className="-ml-[0.02em] font-headline text-[clamp(56px,9vw,104px)] font-normal leading-[0.9]">{session.split === "Rest" ? "Rest day" : `${session.split} day`}</h3>
        {session.split !== "Rest" && (
          <p className="text-[21px] text-parchment-dim">
            {session.exercises.length ? `${volume(session).toLocaleString()} kg lifted so far` : "Nothing lifted yet"}
          </p>
        )}
      </div>

      {session.split === "Rest" ? (
        <p className="text-[21px] text-parchment-dim">Walk, stretch, sleep well.</p>
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addExercise(draft.name);
            }}
            className="mb-3 grid grid-cols-[1fr_48px_48px_60px_auto] items-end gap-2 sm:grid-cols-[1fr_72px_72px_92px_auto] sm:gap-4"
          >
            <input className="input" placeholder="Exercise" aria-label="Exercise" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <input className="input px-1 text-center tabular" type="number" min={1} step={1} title="Sets" aria-label="Sets" value={draft.sets} onChange={(e) => setDraft({ ...draft, sets: e.target.value })} />
            <input className="input px-1 text-center tabular" type="number" min={1} step={1} title="Reps" aria-label="Reps" value={draft.reps} onChange={(e) => setDraft({ ...draft, reps: e.target.value })} />
            <input className="input px-1 text-center tabular" placeholder="kg" type="number" min={0} step="any" title="Weight" aria-label="Weight in kg" value={draft.weight} onChange={(e) => setDraft({ ...draft, weight: e.target.value })} />
            <button className="btn-gold px-2.5" type="submit" aria-label="Add exercise">
              <Plus size={15} />
            </button>
          </form>
          <div className="mb-9 flex flex-wrap gap-x-5 gap-y-0.5">
            {SUGGESTED[session.split]
              .filter((n) => !session.exercises.some((e) => e.name === n))
              .map((n) => (
                <button key={n} className="min-h-[36px] font-sans text-[15px] text-parchment-dim underline decoration-parchment/40 underline-offset-4 hover:text-gold" onClick={() => setDraft({ ...draft, name: n })}>
                  {n}
                </button>
              ))}
          </div>

          {session.exercises.length === 0 ? (
            <Empty art="weights" title="No sets logged yet." action={{ label: "Log your first lift", onClick: () => focusField("Exercise") }}>
              Name the exercise, or tap one of the suggestions above.
            </Empty>
          ) : (
            <ul className="space-y-4">
              <AnimatePresence initial={false}>
                {session.exercises.map((e) => (
                  <motion.li key={e.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="group grid grid-cols-[1fr_auto_44px] items-center gap-x-4 sm:grid-cols-[1fr_150px_130px_44px]">
                    <span className="text-[21px] leading-tight [overflow-wrap:anywhere] md:text-[23px]">{e.name}</span>
                    <span className="font-sans text-[15px] tabular text-parchment-dim max-sm:col-start-1 max-sm:row-start-2">
                      {e.sets} sets of {e.reps}
                    </span>
                    <span className="text-right font-headline text-[28px] leading-none tabular max-sm:row-span-2 max-sm:row-start-1 md:text-[34px]">{e.weight ? `${e.weight} kg` : "Body"}</span>
                    <button className="icon-btn transition focus-visible:opacity-100 group-hover:opacity-100 max-sm:row-span-2 max-sm:row-start-1 [@media(hover:hover)]:opacity-0" aria-label={`Remove ${e.name}`} onClick={() => remove(e)}>
                      <Trash2 size={16} />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </>
      )}

      {history.length > 0 && (
        <div className="mt-14">
          <h3 className="mb-4 font-headline text-[34px] font-normal leading-none">Recent sessions</h3>
          <ul className="space-y-2.5">
            {history.map((s) => (
              <li key={s.date} className="flex items-baseline justify-between gap-4 text-[19px]">
                <span>
                  {s.split} <span className="font-sans text-[14px] text-parchment-dim">{new Date(s.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, {s.exercises.length} {s.exercises.length === 1 ? "lift" : "lifts"}</span>
                </span>
                <span className="font-sans text-[15px] tabular text-parchment-dim">{volume(s).toLocaleString()} kg</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
