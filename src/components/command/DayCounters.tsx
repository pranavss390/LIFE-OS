"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, BookOpen, Brain, Droplets, ListChecks, Sprout, Timer, type LucideIcon } from "lucide-react";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { TASK_SEED, type Task } from "./PriorityTasks";
import { HABIT_SEED, type Habit } from "@/components/health/Habits";
import { READING_SEED, type Reading } from "@/components/studies/ReadingList";
import { QUOTES } from "@/lib/quotes";
import { dayKey } from "@/lib/utils";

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
  icon: LucideIcon;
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
      <div className="hidden items-center justify-between md:flex">
        <span className="flex h-6 items-center text-gold">
          <Icon size={17} strokeWidth={1.6} />
        </span>
        <ArrowUpRight size={15} className="text-parchment-muted opacity-0 transition group-hover:opacity-100" />
      </div>
      <p className="font-sans text-[13px] md:mt-2 font-semibold text-parchment-dim group-hover:text-gold">{label}</p>
      <p className="font-display text-[30px] md:text-[40px] font-bold leading-none tracking-[-0.02em] tabular">{value}</p>
      <p className="mt-1 text-[14px] leading-snug italic text-parchment-muted">{sub}</p>
      {progress !== undefined && <ProgressBar value={progress} tone={tone} className="mt-3 hidden md:block" />}
    </motion.a>
  );
}

/** The foot of the front page: today in every chapter, each opening its section, then the day's maxim. */
export function DayCounters() {
  const now = useNow(30_000);
  const today = now ? dayKey(now) : "";
  const [tasks] = useLocalStorage<Task[]>("tasks", TASK_SEED);
  const [water] = useLocalStorage<Record<string, number>>("hydration", {});
  const [waterTarget] = useLocalStorage<number>("hydration-target", 8);
  const [med] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const [pomo] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [pomoDur] = useLocalStorage<Record<string, number>>("pomodoro-durations", { focus: 25, short: 5, long: 15 });
  const [habits] = useLocalStorage<Habit[]>("habits", HABIT_SEED);
  const [checks] = useLocalStorage<Record<string, string[]>>("habit-checks", {});
  const [reading] = useLocalStorage<Reading[]>("reading", READING_SEED);


  const done = tasks.filter((t) => t.done).length;
  const habitsDone = (checks[today] ?? []).filter((id) => habits.some((h) => h.id === id)).length;
  const pages = reading.reduce((s, r) => s + r.current, 0);
  const totalPages = reading.reduce((s, r) => s + r.total, 0) || 1;
  const q = QUOTES.command[(now?.getDate() ?? 0) % QUOTES.command.length];

  return (
    <div className="mt-10">
      <div className="grid grid-cols-3 gap-x-4 gap-y-6 md:gap-x-6 xl:grid-cols-6">
        <Stat href="#command-priorities" icon={ListChecks} label="Priorities" value={`${done}/${tasks.length}`} sub="tasks complete" progress={tasks.length ? done / tasks.length : 0} tone="green" />
        <Stat href="#studies-focus" icon={Timer} label="Deep work" value={`${pomo[today] ?? 0}`} sub={`sessions · ${(pomo[today] ?? 0) * (pomoDur.focus ?? 25)} min`} delay={0.05} />
        <Stat href="#studies-reading" icon={BookOpen} label="Reading" value={`${Math.round((pages / totalPages) * 100)}%`} sub={`${pages.toLocaleString()} pages read`} progress={pages / totalPages} delay={0.1} />
        <Stat href="#health-hydration" icon={Droplets} label="Hydration" value={`${water[today] ?? 0}/${waterTarget}`} sub="glasses" progress={(water[today] ?? 0) / waterTarget} tone="green" delay={0.15} />
        <Stat href="#health-disciplines" icon={Sprout} label="Disciplines" value={`${habitsDone}/${habits.length}`} sub="kept today" progress={habits.length ? habitsDone / habits.length : 0} delay={0.2} />
        <Stat href="#mind-meditate" icon={Brain} label="Stillness" value={`${med[today] ?? 0}`} sub="minutes sat" tone="oxblood" progress={Math.min(1, (med[today] ?? 0) / 20)} delay={0.25} />
      </div>
      <p className="mt-8 border-y border-parchment/40 py-4 text-center font-display text-[19px] italic leading-snug" suppressHydrationWarning>
        “{q.text}”{" "}
        <span className="font-sans text-[13px] font-semibold not-italic text-parchment-dim">
          {q.author}
          {q.source && `, ${q.source}`}
        </span>
      </p>
    </div>
  );
}
