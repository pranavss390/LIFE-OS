"use client";

import { ProgressBar } from "@/components/ui/ProgressBar";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { blocksOn, CATEGORY, type Block, type Category } from "@/lib/plan";
import { fmtMins } from "@/lib/record";
import { plural } from "@/lib/desk";
import { length } from "@/lib/front";
import { type Task } from "./PriorityTasks";
import { TermCard } from "./TermPlanner";
import { type Habit } from "@/components/health/Habits";
import { type Reading } from "@/components/studies/ReadingList";
import { cn, dayKey, formatTime12, toMinutes } from "@/lib/utils";

function Stat({ href, label, value, sub, progress, tone = "gold" }: { href: string; label: string; value: string; sub: string; progress?: number; tone?: "gold" | "green" | "oxblood" }) {
  return (
    <a href={href} className="group block">
      <p className="font-sans text-[15px] font-semibold group-hover:text-gold">{label}</p>
      <p className="mt-1 font-headline text-[56px] leading-none tabular md:text-[68px]">{value}</p>
      {progress !== undefined ? <ProgressBar value={progress} tone={tone} className="mt-3" /> : <div className="mt-3 h-2" />}
      <p className="mt-2 text-[17px] text-parchment-dim">{sub}</p>
    </a>
  );
}

/** Today across every chapter, in one glance. Each tile opens its section. */
export function Overview() {
  const now = useNow(30_000);
  const today = now ? dayKey(now) : "";
  const [tasks] = useLocalStorage<Task[]>("tasks", []);
  const [blocks] = useLocalStorage<Block[]>("schedule", []);
  const [water] = useLocalStorage<Record<string, number>>("hydration", {});
  const [waterTarget] = useLocalStorage<number>("hydration-target", 8);
  const [med] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const [pomo] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [pomoDur] = useLocalStorage<Record<string, number>>("pomodoro-durations", { focus: 25, short: 5, long: 15 });
  const [habits] = useLocalStorage<Habit[]>("habits", []);
  const [checks] = useLocalStorage<Record<string, string[]>>("habit-checks", {});
  const [reading] = useLocalStorage<Reading[]>("reading", []);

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

  const balance = (Object.keys(CATEGORY) as Category[]).map((c) => ({
    c,
    mins: todays.filter((b) => b.category === c).reduce((s, b) => s + toMinutes(b.end) - toMinutes(b.start), 0),
  }));
  const totalMins = balance.reduce((s, b) => s + b.mins, 0) || 1;

  const until = next ? toMinutes(next.start) - nowMin : 0;
  const planned = balance.filter((b) => b.mins > 0);

  return (
    <div className="space-y-16">
      <div className="grid gap-x-16 gap-y-14 lg:grid-cols-[1.25fr_1fr]">
        <section>
          <p className="font-sans text-[15px] font-semibold text-gold">{current ? `Now, until ${formatTime12(current.end)}` : "Now"}</p>
          <p className="-ml-[0.02em] mt-1 font-headline text-[clamp(44px,6vw,84px)] leading-[0.95] [overflow-wrap:anywhere]">{current ? current.title : next ? until < 60 ? `Free for ${plural(until, "minute")}` : `Free for ${length(until)}` : nowMin >= 17 * 60 ? "Free for the evening" : "Free for the rest of the day"}</p>
          <p className="mt-4 text-[21px] leading-snug text-parchment-dim">{next ? `${current ? "Then" : "Until"} ${next.title} at ${formatTime12(next.start)}.` : current ? "Nothing after this today." : "Nothing further is planned today."}</p>

          {planned.length > 0 && (
            <div className="mt-9">
              <div className="flex h-9 gap-[2px]" aria-hidden>
                {planned.map(({ c, mins }) => (
                  <div key={c} className={CATEGORY[c].dot} style={{ width: `${(mins / totalMins) * 100}%` }} />
                ))}
              </div>
              <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-sans text-[14px] text-parchment-dim">
                {planned.map(({ c, mins }) => (
                  <span key={c} className="flex items-center gap-2">
                    <span className={cn("h-2.5 w-2.5", CATEGORY[c].dot)} />
                    {CATEGORY[c].label} {fmtMins(mins)}
                  </span>
                ))}
              </p>
            </div>
          )}

          <h3 className="mb-3 mt-12 font-headline text-[34px] font-normal leading-none">What matters today</h3>
          {topOpen.length === 0 ? (
            <p className="text-[19px] text-parchment-dim">{tasks.length ? "Everything on the list is done." : "Nothing on the list yet."}</p>
          ) : (
            <ul className="space-y-2">
              {topOpen.map((t) => (
                <li key={t.id} className="text-[21px] leading-snug [overflow-wrap:anywhere]">
                  {t.text}
                </li>
              ))}
            </ul>
          )}
          <a href="#command-priorities" className="link mt-4 inline-block">
            Open the list
          </a>
        </section>

        <TermCard compact />
      </div>

      <div className="grid grid-cols-2 gap-x-8 gap-y-12 md:grid-cols-3 md:gap-x-16">
        <Stat href="#command-priorities" label="Priorities" value={`${done}/${tasks.length}`} sub="tasks done" progress={tasks.length ? done / tasks.length : 0} tone="green" />
        <Stat href="#studies-focus" label="Deep work" value={fmtMins((pomo[today] ?? 0) * (pomoDur.focus ?? 25))} sub={`${pomo[today] ?? 0} ${pomo[today] === 1 ? "session" : "sessions"} today`} />
        <Stat href="#studies-reading" label="Reading" value={`${Math.round((pages / totalPages) * 100)}%`} sub={`${pages.toLocaleString()} pages read`} progress={pages / totalPages} />
        <Stat href="#health-daily" label="Water" value={`${water[today] ?? 0}/${waterTarget}`} sub="glasses" progress={(water[today] ?? 0) / waterTarget} tone="green" />
        <Stat href="#health-daily" label="Disciplines" value={`${habitsDone}/${habits.length}`} sub="kept today" progress={habits.length ? habitsDone / habits.length : 0} />
        <Stat href="#mind-meditate" label="Stillness" value={fmtMins(med[today] ?? 0)} sub="sat today" tone="oxblood" progress={Math.min(1, (med[today] ?? 0) / 20)} />
      </div>
    </div>
  );
}
