"use client";

import { useMemo } from "react";
import { Rise } from "@/components/ui/Rise";
import { undoBar } from "@/components/ui/Feedback";
import { Struck, Tick } from "@/components/ui/Tick";
import type { Task } from "@/components/command/PriorityTasks";
import type { Reminder } from "@/components/command/reminderCore";
import { KINDS, type Term, type TermEvent } from "@/components/command/TermPlanner";
import { useClassData } from "@/components/studies/useClassData";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { get, put } from "@/lib/aiStore";
import { nextSitting, type CourseStats } from "@/lib/classes";
import { addDone, removeDoneRef } from "@/lib/done";
import { at, bestGap, leadStory, length, stretches, type Action, type Hold } from "@/lib/front";
import { addDays, blockMins, blocksOn, CATEGORY, kindOf, prettyDate, type Block, type Category } from "@/lib/plan";
import { toHHMM } from "@/lib/quickBlock";
import { cn, dayKey, formatTime12, toMinutes, uid } from "@/lib/utils";
import { DayStrip, type Due } from "./DayStrip";
import { PressPicture } from "./PressPicture";

const diffDays = (a: string, b: string) => {
  const day = (k: string) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
  return Math.round((day(b) - day(a)) / 864e5);
};
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const count = (n: number) => WORDS[n] ?? String(n);
const withDay = (k: string) => prettyDate(k, { weekday: "short", day: "numeric", month: "short" });
const lastDay = (e: TermEvent) => (e.end && e.end > e.start ? e.end : e.start);

function Head({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 font-headline text-[34px] leading-none tracking-[-0.01em]">{children}</h2>;
}
const link = "font-sans text-[15px] font-semibold underline decoration-[1.5px] underline-offset-[5px] hover:text-gold";

/** Put an hour aside: it drops into the day, and can be taken straight back out. */
function hold(h: Hold, today: string) {
  const id = uid();
  put("schedule", [...get<Block[]>("schedule", []), { id, title: h.title, start: toHHMM(h.start), end: toHHMM(h.end), date: today, category: "study" } satisfies Block]);
  undoBar(`${at(h.start)} to ${at(h.end)} is held for “${h.title}”`, () => put("schedule", get<Block[]>("schedule", []).filter((b) => b.id !== id)));
}

function Actions({ actions, today }: { actions: Action[]; today: string }) {
  return (
    <div className="mt-6 flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:flex-wrap sm:items-center">
      {actions.slice(0, 2).map((a, i) =>
        a.hold ? (
          <button key={a.label} className="btn btn-gold min-h-[50px] px-5 text-[15px]" onClick={() => hold(a.hold!, today)}>
            {a.label}
          </button>
        ) : (
          <a key={a.label} href={a.href} className={i ? cn(link, "py-2 text-center sm:text-left") : "btn btn-gold min-h-[50px] px-5 text-[15px]"}>
            {a.label}
          </a>
        ),
      )}
    </div>
  );
}

export function CommandFront() {
  const now = useNow(30_000);
  const today = now ? dayKey(now) : "";
  const { blocks, stats, cfg, term, log, classes } = useClassData();
  const [doneMap] = useLocalStorage<Record<string, string[]>>("block-done", {});
  const [tasks, setTasks, { hydrated }] = useLocalStorage<Task[]>("tasks", []);
  const [events] = useLocalStorage<TermEvent[]>("term-events", []);
  const [reminders] = useLocalStorage<Reminder[]>("reminders", []);
  const [pomo] = useLocalStorage<Record<string, number>>("pomodoro-durations", { focus: 25 });

  const min = now ? now.getHours() * 60 + now.getMinutes() : 0;
  const tomorrow = today ? addDays(today, 1) : "";
  const planned = today ? blocksOn(blocks, today) : [];
  const day = stretches(planned, new Set(doneMap[today] ?? []), min);
  const ready = !!now && hydrated;
  const story = ready
    ? leadStory({ now: min, today, tomorrow, day, morning: stretches(blocksOn(blocks, tomorrow), new Set(), 0)[0], dates: events, courses: stats, target: cfg.target, tasks, focus: pomo.focus || 25 })
    : null;

  const due: Due[] = today
    ? [
        ...events.filter((e) => e.kind !== "holiday" && lastDay(e) === today && e.time).map((e) => ({ id: e.id, title: `${e.title}${e.kind === "submission" ? " closes" : ""}`, at: toMinutes(e.time!) })),
        ...reminders
          .filter((r) => !r.fired && dayKey(new Date(r.dueAt)) === today && new Date(r.dueAt) >= now!)
          .map((r) => ({ id: r.id, title: r.title, at: new Date(r.dueAt).getHours() * 60 + new Date(r.dueAt).getMinutes() })),
      ].sort((a, b) => a.at - b.at)
    : [];
  const first = events.filter((e) => e.kind === "submission" && lastDay(e) === today && e.time && toMinutes(e.time) > min).map((e) => toMinutes(e.time!));
  const gap = day.length ? bestGap(day, min, Math.min(23 * 60, ...first)) : null;
  const totals = (Object.keys(CATEGORY) as Category[]).map((c) => [c, planned.filter((b) => b.category === c).reduce((s, b) => s + blockMins(b), 0)] as const).filter(([, m]) => m > 0);

  const headline = story?.headline ?? " ";
  const size = headline.length <= 44 ? 1 : headline.length <= 70 ? 0.8 : 0.6;
  const longest = Math.max(8, ...headline.split(/\s+/).map((w) => w.length));

  return (
    <section className="front mb-12" suppressHydrationWarning>
      {/* The lead: a picture that runs off the page, and the story */}
      <div className="relative -mx-4 sm:-mx-6 md:mx-0 md:flex md:min-h-[clamp(400px,38vw,548px)] md:items-start md:justify-end">
        <div className="relative h-[70vw] max-h-[420px] md:absolute md:inset-y-0 md:left-[calc((100%-100vw)/2)] md:h-auto md:max-h-none md:w-[calc((100vw-100%)/2+57%)]">
          {now && <PressPicture now={now} className="absolute inset-0 h-full w-full" />}
        </div>
        <article className="relative px-4 sm:px-6 md:w-[45.5%] md:px-0 md:pb-6 md:pt-7">
          <Rise
            key={headline}
            text={headline}
            className="lead-type font-headline"
            style={{ ["--size" as string]: size, ["--longest" as string]: longest }}
          />
          <p className="mt-5 min-h-[2.7em] max-w-[30em] text-[19px] leading-[1.38] md:text-[21px]">{story?.standfirst}</p>
          {story && <Actions actions={story.actions} today={today} />}
        </article>
      </div>

      {ready && (day.length > 0 || due.length > 0) && (
        <div className="mt-8 md:mt-3">
          <DayStrip day={day} gap={gap} due={due} now={min} />
          {totals.length > 0 && (
            <p className="mt-3 font-sans text-[14px] text-parchment-dim">
              Planned today: {totals.map(([c, m]) => `${CATEGORY[c].label.toLowerCase()} ${length(m)}`).join(", ")}
            </p>
          )}
        </div>
      )}

      {ready && (
        <div className="mt-12 grid gap-x-12 gap-y-12 md:grid-cols-2 lg:grid-cols-[5fr_4fr_3.4fr]">
          <ToDo tasks={tasks} setTasks={setTasks} />
          <Ahead term={term} events={events} reminders={reminders} blocks={blocks} today={today} now={now!} next={nextSitting(classes, log, now!, 7)} />
          <Attended stats={stats} target={cfg.target} />
        </div>
      )}
    </section>
  );
}

/* ---------- To do ---------- */

function ToDo({ tasks, setTasks }: { tasks: Task[]; setTasks: React.Dispatch<React.SetStateAction<Task[]>> }) {
  const open = tasks.filter((t) => !t.done).length;
  // ticked ones stay where they are until the page is next opened, so nothing jumps under the finger
  const order = useMemo(() => [...tasks].sort((a, b) => Number(a.done) - Number(b.done) || a.priority.localeCompare(b.priority)).map((t) => t.id), [tasks.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = order.map((id) => tasks.find((t) => t.id === id)).filter((t): t is Task => !!t).slice(0, 5);
  const more = tasks.length - shown.length;
  return (
    <div>
      <Head>{!tasks.length ? "Nothing on your list" : open ? `${count(open)} ${open === 1 ? "thing" : "things"} left to do` : "Everything is done"}</Head>
      {shown.length > 0 && (
        <ul>
          {shown.map((t) => (
            <li key={t.id} className="flex items-start gap-3.5 py-[9px]">
              <button
                onClick={() => {
                  if (t.done) removeDoneRef(t.id);
                  else addDone({ kind: "task", title: t.text, refId: t.id });
                  setTasks((all) => all.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)));
                }}
                aria-pressed={t.done}
                aria-label={`${t.text}: ${t.done ? "mark incomplete" : "mark complete"}`}
                className="relative mt-[3px] shrink-0 after:absolute after:-inset-3 after:content-['']"
              >
                <Tick on={t.done} />
              </button>
              <span className={cn("min-w-0 text-[19px] leading-[1.3] [overflow-wrap:anywhere]", t.done && "text-parchment-muted", !t.done && t.priority === "A" && "font-semibold")}>
                <Struck on={t.done}>{t.text}</Struck>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3">
        <a href="#command-priorities" className={link}>
          {more > 0 ? `See ${more} more` : tasks.length ? "Edit the list" : "Add your first task"}
        </a>
      </p>
    </div>
  );
}

/* ---------- The term, and what is coming ---------- */

interface Notice {
  id: string;
  title: string;
  on: string;
  detail: string;
}

function useNotices({ events, reminders, today, now, next }: { events: TermEvent[]; reminders: Reminder[]; today: string; now: Date; next: ReturnType<typeof nextSitting> }): Notice[] {
  const dates: Notice[] = events
    .filter((e) => lastDay(e) >= today)
    .map((e) => {
      const ranged = KINDS[e.kind]?.ranged && lastDay(e) !== e.start;
      const on = e.start > today ? e.start : lastDay(e);
      const verb = !ranged ? "" : on === e.start ? (e.kind === "submission" ? "Opens " : "Starts ") : e.kind === "submission" ? "Closes " : "Ends ";
      return { id: e.id, title: e.title, on, detail: `${verb}${withDay(on)}${e.time ? `, ${formatTime12(e.time)}` : ""}` };
    });
  const alerts: Notice[] = reminders
    .filter((r) => !r.fired && new Date(r.dueAt) >= now)
    .map((r) => {
      const d = new Date(r.dueAt);
      return { id: r.id, title: r.title, on: dayKey(d), detail: `${withDay(dayKey(d))}, ${formatTime12(toHHMM(d.getHours() * 60 + d.getMinutes()))}` };
    });
  // today's classes are already on the strip
  const sitting: Notice[] = next && next.date > today ? [{ id: "next", title: next.block.title, on: next.date, detail: `${withDay(next.date)}, ${formatTime12(next.block.start)}${next.block.place ? `, ${next.block.place}` : ""}` }] : [];
  return [...dates, ...alerts, ...sitting].sort((a, b) => a.on.localeCompare(b.on));
}

function Ahead({ term, events, reminders, blocks, today, now, next }: { term: Term | null; events: TermEvent[]; reminders: Reminder[]; blocks: Block[]; today: string; now: Date; next: ReturnType<typeof nextSitting> }) {
  const notices = useNotices({ events, reminders, today, now, next });
  const inTerm = term && today >= term.start && today <= term.end;
  const exam = events.filter((e) => e.kind === "exam" && e.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
  const away = exam ? diffDays(today, exam.start) : 0;
  const week = inTerm ? Math.floor(diffDays(term.start, today) / 7) + 1 : 0;
  const title = exam ? (away < 14 ? `${count(away)} ${away === 1 ? "day" : "days"} to the exams` : `${count(Math.floor(away / 7))} weeks to the exams`) : inTerm ? `Week ${week} of the term` : "Coming up";
  return (
    <div>
      <Head>{title}</Head>
      {inTerm && <Weeks term={term} events={events} blocks={blocks} today={today} current={week} />}
      {notices.length > 0 ? (
        <ul className={cn(inTerm && "mt-5")}>
          {notices.slice(0, inTerm ? 3 : 5).map((n) => {
            const days = diffDays(today, n.on);
            return (
              <li key={n.id} className="flex items-baseline justify-between gap-4 py-[7px]">
                <span className="min-w-0">
                  <span className="block text-[18px] font-semibold leading-snug [overflow-wrap:anywhere]">{n.title}</span>
                  <span className="block font-sans text-[13px] text-parchment-dim">{n.detail}</span>
                </span>
                <span className={cn("shrink-0 font-sans text-[14px] font-semibold", days ? "text-parchment-dim" : "text-gold")}>{days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days`}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={cn("text-[17px] text-parchment-dim", inTerm && "mt-4")}>Exams, deadlines and reminders show here as they come near.</p>
      )}
      <p className="mt-3">
        <a href="#studies-term" className={link}>
          {term || events.length ? "Open the term" : "Add your term dates"}
        </a>
      </p>
    </div>
  );
}

/** Hours planned in each week of the term, with exams and deadlines standing on their week. */
function Weeks({ term, events, blocks, today, current }: { term: Term; events: TermEvent[]; blocks: Block[]; today: string; current: number }) {
  const total = Math.max(1, Math.ceil((diffDays(term.start, term.end) + 1) / 7));
  const weeks = useMemo(
    () =>
      Array.from({ length: total }, (_, w) => {
        let mins = 0;
        for (let d = 0; d < 7; d++) {
          const key = addDays(term.start, w * 7 + d);
          if (key > term.end) break;
          for (const b of blocks.length ? blocksOn(blocks, key) : []) if (!(kindOf(b) === "class" && term.classesEnd && key > term.classesEnd)) mins += blockMins(b);
        }
        const from = addDays(term.start, w * 7);
        const to = addDays(from, 6);
        const marks = events.filter((e) => (e.kind === "exam" || e.kind === "submission" || e.kind === "test") && lastDay(e) >= from && lastDay(e) <= to);
        return { mins, from, exam: marks.some((e) => e.kind === "exam"), marks };
      }),
    [term, events, blocks, total],
  );
  const most = Math.max(60, ...weeks.map((w) => w.mins));
  const left = diffDays(today, term.end);
  return (
    <figure className="m-0">
      <ol className="flex h-[132px] items-end gap-1" aria-label={`Week ${current} of ${total}`}>
        {weeks.map((w, i) => {
          const n = i + 1;
          const names = w.marks.map((m) => m.title).join(", ");
          return (
            <li key={w.from} className="relative flex h-full flex-1 flex-col justify-end" title={`Week ${n}, from ${withDay(w.from)}: ${length(w.mins)} planned${names ? `. ${names}` : ""}`}>
              {w.marks.length > 0 && (
                <span aria-hidden className="mx-auto mb-1 grid gap-[3px]">
                  {w.marks.slice(0, 3).map((m) => (
                    <span key={m.id} className={cn("block h-2.5 w-2.5", lastDay(m) < today ? "bg-parchment-muted" : "bg-gold", m.kind !== "exam" && "rotate-45")} />
                  ))}
                </span>
              )}
              <span
                aria-hidden
                className={cn("block", n === current ? "bg-gold" : n < current ? "bg-parchment" : w.exam ? "bg-parchment-muted" : "bg-obsidian-600")}
                style={{ height: `${8 + (w.mins / most) * 62}%` }}
              />
              {w.marks.length > 0 && <span className="sr-only">{`Week ${n}: ${names}`}</span>}
            </li>
          );
        })}
      </ol>
      <figcaption className="mt-2 flex justify-between gap-4 font-sans text-[13px] text-parchment-dim">
        <span>Hours planned each week</span>
        <span>
          {left} {left === 1 ? "day" : "days"} left
        </span>
      </figcaption>
    </figure>
  );
}

/* ---------- Attendance ---------- */

function Attended({ stats, target }: { stats: CourseStats[]; target: number }) {
  const known = stats.filter((s) => s.pct !== null).sort((a, b) => a.pct! - b.pct!);
  return (
    <div className="md:col-span-2 lg:col-span-1">
      <Head>Attendance</Head>
      {known.length ? (
        <ul className="md:grid md:grid-cols-2 md:gap-x-12 lg:block">
          {known.slice(0, 5).map((s) => {
            const low = s.pct! < target;
            return (
              <li key={s.key} className="py-2">
                <span className="flex items-baseline justify-between gap-3">
                  <span className={cn("min-w-0 truncate text-[18px]", low && "font-semibold")}>{s.name}</span>
                  <span className={cn("font-headline text-[25px] leading-none", low && "text-gold")}>{s.pct!.toFixed(1)}%</span>
                </span>
                <span className="relative mt-1.5 block h-2 bg-obsidian-600" aria-hidden>
                  <span className={cn("absolute inset-y-0 left-0", low ? "bg-gold" : "bg-parchment")} style={{ width: `${s.pct}%` }} />
                  <span className="absolute -inset-y-1 w-[3px] border-x border-obsidian bg-parchment" style={{ left: `${target}%` }} />
                </span>
                {low && <span className="mt-1.5 block font-sans text-[13px] font-semibold text-gold">{Number.isFinite(s.needed) ? `Attend the next ${s.needed === 1 ? "one" : s.needed} to reach ${target}%` : `Under ${target}%`}</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[17px] leading-snug text-parchment-dim">Bring your numbers in from DigiCampus and each course is measured here against {target}%.</p>
      )}
      <p className="mt-3">
        <a href="#studies-attendance" className={link}>
          {known.length ? "See every course" : "Set up attendance"}
        </a>
      </p>
    </div>
  );
}
