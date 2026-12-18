"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, BookOpen, Brain, CalendarClock, Droplets, Flame, ListChecks, Sprout, Timer } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { blocksOn, CATEGORY, SCHEDULE_SEED, type Block, type Category } from "@/lib/plan";
import { TASK_SEED, type Task } from "./PriorityTasks";
import { HABIT_SEED, type Habit } from "@/components/health/Habits";
import { READING_SEED, type Reading } from "@/components/studies/ReadingList";
import { QUOTES } from "@/lib/quotes";
import { TermPlanner } from "./TermPlanner";
import { cn, dayKey, formatTime12, toMinutes } from "@/lib/utils";

function Stat({
  href,
  icon: Icon,
  label,
  value,
  sub,
  progress,
  tone = "gold",
  delay = 0,
}: {
  href: string;
  icon: typeof Flame;
  label: string;
  value: string;
  sub: string;
  progress?: number;
  tone?: "gold" | "green" | "oxblood";
  delay?: number;
}) {
  return (
    <motion.a
      href={href}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.5 }}
      className="group block border-t-2 border-parchment pt-3 transition-colors duration-200 hover:border-gold"
    >
      <div className="flex items-center justify-between">
        <span className="flex h-6 items-center text-gold">
          <Icon size={17} strokeWidth={1.6} />
        </span>
        <ArrowUpRight size={15} className="text-parchment-muted opacity-0 transition group-hover:opacity-100" />
      </div>
      <p className="mt-2 font-sans text-[13px] font-semibold text-parchment-dim group-hover:text-gold">{label}</p>
      <p className="font-display text-[40px] font-bold leading-none tracking-[-0.02em] tabular">{value}</p>
      <p className="mt-1 text-[14px] italic text-parchment-muted">{sub}</p>
      {progress !== undefined && <ProgressBar value={progress} tone={tone} className="mt-3" />}
    </motion.a>
  );
}

/** Today across every chapter, in one glance. Each tile opens its section. */
export function Overview() {
  const now = useNow(30_000);
  const today = now ? dayKey(now) : "";
  const [tasks] = useLocalStorage<Task[]>("tasks", TASK_SEED);
  const [blocks] = useLocalStorage<Block[]>("schedule", SCHEDULE_SEED);
  const [water] = useLocalStorage<Record<string, number>>("hydration", {});
  const [waterTarget] = useLocalStorage<number>("hydration-target", 8);
  const [med] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const [pomo] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [pomoDur] = useLocalStorage<Record<string, number>>("pomodoro-durations", { focus: 25, short: 5, long: 15 });
  const [habits] = useLocalStorage<Habit[]>("habits", HABIT_SEED);
  const [checks] = useLocalStorage<Record<string, string[]>>("habit-checks", {});
  const [reading] = useLocalStorage<Reading[]>("reading", READING_SEED);

  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : 0;
  const todays = blocksOn(blocks, today);
  const sorted = todays;
  const current = sorted.find((b) => nowMin >= toMinutes(b.start) && nowMin < toMinutes(b.end));
  const next = sorted.find((b) => toMinutes(b.start) > nowMin);
  const done = tasks.filter((t) => t.done).length;
  const topOpen = tasks.filter((t) => !t.done).sort((a, b) => a.priority.localeCompare(b.priority)).slice(0, 3);
  const habitsDone = (checks[today] ?? []).filter((id) => habits.some((h) => h.id === id)).length;
  const pages = reading.reduce((s, r) => s + r.current, 0);
  const totalPages = reading.reduce((s, r) => s + r.total, 0) || 1;
  const dayStart = 6 * 60;
  const dayEnd = 23 * 60;
  const dayProgress = Math.min(1, Math.max(0, (nowMin - dayStart) / (dayEnd - dayStart)));

  const balance = (Object.keys(CATEGORY) as Category[]).map((c) => ({
    c,
    mins: todays.filter((b) => b.category === c).reduce((s, b) => s + toMinutes(b.end) - toMinutes(b.start), 0),
  }));
  const totalMins = balance.reduce((s, b) => s + b.mins, 0) || 1;
  const q = QUOTES.command[(now?.getDate() ?? 0) % QUOTES.command.length];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="The Day So Far" eyebrow={now ? now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) : " "} icon={CalendarClock}>
          <div className="mb-1 flex justify-between text-xs text-parchment-muted">
            <span>6:00am</span>
            <span className="text-gold">{Math.round(dayProgress * 100)}% of the waking day</span>
            <span>11:00pm</span>
          </div>
          <ProgressBar value={dayProgress} />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-gold/25 bg-racing-700/20 p-4">
              <p className="eyebrow">Now</p>
              <p className="mt-1 font-display text-xl">{current ? current.title : "Unscheduled time"}</p>
              <p className="text-xs text-parchment-muted">{current ? `${formatTime12(current.start)} – ${formatTime12(current.end)}` : "Use it deliberately."}</p>
            </div>
            <div className="rounded-xl border border-parchment/[0.08] bg-obsidian-950/30 p-4">
              <p className="eyebrow">Next</p>
              <p className="mt-1 font-display text-xl">{next ? next.title : "Nothing further today"}</p>
              <p className="text-xs text-parchment-muted">{next ? `at ${formatTime12(next.start)} · in ${toMinutes(next.start) - nowMin} min` : "Evening is yours."}</p>
            </div>
          </div>
          <p className="eyebrow mb-2 mt-5">Planned balance</p>
          <div className="flex h-3 overflow-hidden rounded-full">
            {balance.map(({ c, mins }) => (
              <motion.div key={c} className={CATEGORY[c].dot} initial={{ width: 0 }} animate={{ width: `${(mins / totalMins) * 100}%` }} transition={{ duration: 0.8 }} />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-parchment-dim">
            {balance.map(({ c, mins }) => (
              <span key={c} className="flex items-center gap-1.5">
                <span className={cn("h-2 w-2 rounded-full", CATEGORY[c].dot)} />
                {CATEGORY[c].label} {(mins / 60).toFixed(1)}h
              </span>
            ))}
          </div>
        </Panel>

        <Panel title="Maxim of the Day" eyebrow="Before you begin" icon={Flame} tone="oxblood" delay={0.1}>
          <blockquote className="font-serif text-2xl italic leading-snug text-parchment">“{q.text}”</blockquote>
          <p className="mt-3 text-xs text-parchment-muted">
            — {q.author}
            {q.source && <span className="normal-case tracking-normal text-parchment-muted"> · {q.source}</span>}
          </p>
          <div className="gold-rule my-5" />
          <p className="eyebrow mb-2">Three things that matter today</p>
          <ol className="space-y-2">
            {topOpen.length === 0 && <li className="font-serif italic text-parchment-muted">All priorities met. Well done.</li>}
            {topOpen.map((t, i) => (
              <li key={t.id} className="flex gap-3 text-sm">
                <span className="font-display text-gold">{["I", "II", "III"][i]}.</span>
                <span>{t.text}</span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      <TermPlanner />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Stat href="#command-priorities" icon={ListChecks} label="Priorities" value={`${done}/${tasks.length}`} sub="tasks complete" progress={tasks.length ? done / tasks.length : 0} tone="green" />
        <Stat href="#studies-focus" icon={Timer} label="Deep work" value={`${pomo[today] ?? 0}`} sub={`sessions · ${(pomo[today] ?? 0) * (pomoDur.focus ?? 25)} min`} delay={0.05} />
        <Stat href="#studies-reading" icon={BookOpen} label="Reading" value={`${Math.round((pages / totalPages) * 100)}%`} sub={`${pages.toLocaleString()} pages read`} progress={pages / totalPages} delay={0.1} />
        <Stat href="#health-hydration" icon={Droplets} label="Hydration" value={`${water[today] ?? 0}/${waterTarget}`} sub="glasses" progress={(water[today] ?? 0) / waterTarget} tone="green" delay={0.15} />
        <Stat href="#health-disciplines" icon={Sprout} label="Disciplines" value={`${habitsDone}/${habits.length}`} sub="kept today" progress={habits.length ? habitsDone / habits.length : 0} delay={0.2} />
        <Stat href="#mind-meditate" icon={Brain} label="Stillness" value={`${med[today] ?? 0}`} sub="minutes sat" tone="oxblood" progress={Math.min(1, (med[today] ?? 0) / 20)} delay={0.25} />
      </div>
    </div>
  );
}

/** Companion to the schedule: how the day's hours are divided. */
export function DayBalance() {
  const [blocks] = useLocalStorage<Block[]>("schedule", SCHEDULE_SEED);
  const now = useNow(60_000);
  const todays = now ? blocksOn(blocks, dayKey(now)) : [];
  const rows = (Object.keys(CATEGORY) as Category[]).map((c) => ({
    c,
    mins: todays.filter((b) => b.category === c).reduce((s, b) => s + toMinutes(b.end) - toMinutes(b.start), 0),
  }));
  const total = rows.reduce((s, r) => s + r.mins, 0);
  return (
    <Panel title="Balance" eyebrow={`${(total / 60).toFixed(1)} hours planned today`} icon={CalendarClock} tone="green" delay={0.1}>
      <div className="space-y-4">
        {rows.map(({ c, mins }) => (
          <div key={c}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className={cn("h-2.5 w-2.5 rounded-full", CATEGORY[c].dot)} />
                {CATEGORY[c].label}
              </span>
              <span className="tabular text-parchment-muted">{(mins / 60).toFixed(1)}h</span>
            </div>
            <ProgressBar value={total ? mins / total : 0} tone={c === "body" ? "green" : c === "admin" ? "oxblood" : "gold"} />
          </div>
        ))}
      </div>
      <p className="mt-6 font-serif text-[15px] italic leading-relaxed text-parchment-dim">
        “Order your day before it orders you.” Give the best hours to study, guard an hour for the body, and end the day in reflection.
      </p>
    </Panel>
  );
}
