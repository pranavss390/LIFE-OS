"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { Rise } from "@/components/ui/Rise";
import { QuoteRotator } from "@/components/ui/QuoteRotator";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { ART_VARS } from "@/lib/themes";
import { CHAPTERS, type Chapter } from "@/lib/chapters";
import { blockMins, blocksOn, CATEGORY, type Block, type Category } from "@/lib/plan";
import { cn, dayKey, formatTime12, toMinutes } from "@/lib/utils";
import { KINDS, type Term, type TermEvent } from "@/components/command/TermPlanner";
import { type Task } from "@/components/command/PriorityTasks";
import type { Reminder } from "@/components/command/reminderCore";
import { classesOf, nextSitting, type SittingLog } from "@/lib/classes";

/* ---------- small helpers ---------- */

const parse = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
const withDay = (ymd: string) => parse(ymd).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const clock = (hhmm: string) => formatTime12(hhmm).replace(/\s?(AM|PM|am|pm)$/, "");
const hours = (mins: number) => {
  const h = mins / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)} ${h === 1 ? "hr" : "hrs"}`;
};
const duration = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(" ") || "0 min";
};
const until = (mins: number) => (mins < 60 ? `in ${mins} minute${mins === 1 ? "" : "s"}` : `in ${duration(mins)}`);

/** The press photo: the chapter painting behind a ruled frame, unmasked on load and drifting with scroll. */
function PressPhoto({ chapter, caption, className }: { chapter: Chapter; caption: React.ReactNode; className?: string }) {
  const Art = chapter.Art;
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? ["0%", "0%"] : ["-7%", "7%"]);
  return (
    <motion.figure
      ref={ref}
      initial={{ clipPath: "inset(0 0 100% 0)" }}
      animate={{ clipPath: "inset(0 0 0% 0)" }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={cn("m-0", className)}
    >
      <div className="relative aspect-[16/9] overflow-hidden">
        <motion.div suppressHydrationWarning style={{ y, ...ART_VARS }} className="press-photo absolute -inset-y-[10%] inset-x-0">
          <Art />
        </motion.div>
      </div>
      <figcaption className="mt-2 font-display text-[14px] italic text-parchment-muted">{caption}</figcaption>
    </motion.figure>
  );
}

function ColumnHead({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 border-b border-parchment/40 pb-2 font-display text-[26px] font-extrabold leading-none tracking-[-0.02em]">{children}</h2>;
}

/* ---------- Command: the day's front page ---------- */

interface Notice {
  id: string;
  title: string;
  days: number;
  when: string;
  verb: string;
}

function useNotices(today: string, now: Date | null): Notice[] {
  const [events] = useLocalStorage<TermEvent[]>("term-events", []);
  const [reminders] = useLocalStorage<Reminder[]>("reminders", []);
  const [schedule] = useLocalStorage<Block[]>("schedule", []);
  const [sittings] = useLocalStorage<SittingLog>("class-sessions", {});
  const next = now ? nextSitting(classesOf(schedule), sittings, now, 7) : null;
  const fromClasses: Notice[] = next
    ? [{ id: "next-class", title: `Next class: ${next.block.title}`, days: diffDays(today, next.date), when: `${withDay(next.date)}, ${formatTime12(next.block.start)}${next.block.place ? ` · ${next.block.place}` : ""}`, verb: "" }]
    : [];
  const fromTerm: Notice[] = events
    .filter((e) => (e.end && e.end > e.start ? e.end : e.start) >= today)
    .map((e) => {
      const opens = e.start > today;
      const ranged = KINDS[e.kind]?.ranged && e.end && e.end > e.start;
      const day = opens ? e.start : (e.end ?? e.start);
      const days = diffDays(today, day);
      return {
        id: e.id,
        title: e.title,
        days,
        when: `${ranged ? `${withDay(e.start)} – ${withDay(e.end!)}` : withDay(e.start)}${e.time ? `, ${formatTime12(e.time)}` : ""}`,
        verb: ranged ? (opens ? (e.kind === "submission" ? "opens" : "starts") : e.kind === "submission" ? "closes" : "ends") : "",
      };
    });
  const fromReminders: Notice[] = now
    ? reminders
        .filter((r) => !r.fired && new Date(r.dueAt) >= now)
        .map((r) => {
          const d = new Date(r.dueAt);
          return {
            id: r.id,
            title: r.title,
            days: diffDays(today, dayKey(d)),
            when: d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }),
            verb: "",
          };
        })
    : [];
  return [...fromClasses, ...fromTerm, ...fromReminders].sort((a, b) => a.days - b.days).slice(0, 5);
}

function TermBar({ term, events, today }: { term: Term; events: TermEvent[]; today: string }) {
  const total = Math.max(1, Math.ceil((diffDays(term.start, term.end) + 1) / 7));
  const current = Math.min(total, Math.max(1, Math.floor(diffDays(term.start, today) / 7) + 1));
  const left = Math.max(0, diffDays(today, term.end));
  const examWeeks = new Set(
    events.filter((e) => e.kind === "exam").map((e) => Math.floor(diffDays(term.start, e.start) / 7) + 1),
  );
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-parchment py-3 font-sans text-[13px] font-semibold">
      <span className="shrink-0">
        {term.name ? `${term.name} · ` : ""}Week {current} of {total}
      </span>
      <div className="order-last flex min-w-0 basis-full gap-1 md:order-none md:flex-1 md:basis-0" aria-hidden>
        {Array.from({ length: total }, (_, i) => {
          const w = i + 1;
          return (
            <span
              key={w}
              className={cn(
                "h-3.5 flex-1 border border-parchment",
                w < current && "bg-parchment",
                w === current && "border-gold bg-gold",
                w > current && examWeeks.has(w) && "border-gold [background:repeating-linear-gradient(135deg,rgb(var(--c-gold))_0_2px,transparent_2px_5px)]",
              )}
            />
          );
        })}
      </div>
      <span className="ml-auto">
        {term.classesEnd && today <= term.classesEnd ? `Classes end ${withDay(term.classesEnd)}, exams after · ` : term.classesEnd && today > term.classesEnd ? "Exams · " : ""}
        {left} days left
      </span>
    </div>
  );
}

function CommandFront({ chapter }: { chapter: Chapter }) {
  const now = useNow(30_000);
  const today = now ? dayKey(now) : "";
  const [blocks] = useLocalStorage<Block[]>("schedule", []);
  const [doneMap] = useLocalStorage<Record<string, string[]>>("block-done", {});
  const [tasks] = useLocalStorage<Task[]>("tasks", []);
  const [term] = useLocalStorage<Term | null>("term", null);
  const [events] = useLocalStorage<TermEvent[]>("term-events", []);
  const [pomoDur] = useLocalStorage<Record<string, number>>("pomodoro-durations", { focus: 25 });
  const notices = useNotices(today, now);

  const day = today ? blocksOn(blocks, today) : [];
  const done = new Set(doneMap[today] ?? []);
  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : 0;
  const isPast = (b: Block) => done.has(b.id) || toMinutes(b.end) <= nowMin;
  const nextIdx = day.findIndex((b) => !isPast(b));
  const lead = nextIdx >= 0 ? day[nextIdx] : null;
  const after = nextIdx >= 0 ? day[nextIdx + 1] : null;
  const onNow = lead ? toMinutes(lead.start) <= nowMin : false;

  const totals = (Object.keys(CATEGORY) as Category[])
    .map((c) => [c, day.filter((b) => b.category === c).reduce((s, b) => s + blockMins(b), 0)] as const)
    .filter(([, m]) => m > 0);
  const planned = day.reduce((s, b) => s + blockMins(b), 0);
  const leaders = [...tasks].sort((a, b) => Number(a.done) - Number(b.done) || a.priority.localeCompare(b.priority)).slice(0, 5);
  const open = tasks.filter((t) => !t.done).length;
  const waking = Math.round(Math.min(1, Math.max(0, (nowMin - 7 * 60) / (16 * 60))) * 100);
  const focus = pomoDur.focus || 25;

  let kicker = "";
  let headline = "";
  let deck = "";
  if (!now) {
    headline = " ";
  } else if (lead) {
    kicker = onNow
      ? `On now · until ${formatTime12(lead.end)}`
      : `Up next · ${formatTime12(lead.start)}, ${until(toMinutes(lead.start) - nowMin)}`;
    headline = lead.title;
    deck = [
      `${CATEGORY[lead.category].label}, ${duration(blockMins(lead))}${lead.place ? `, ${lead.place}` : ""}.`,
      after ? `${after.title} follows at ${formatTime12(after.start)}.` : "Nothing else is planned after it.",
    ].join(" ");
  } else if (day.length) {
    kicker = "Late edition";
    headline = "The day's programme is complete";
    deck = `${day.length} ${day.length === 1 ? "block" : "blocks"} and ${duration(planned)} behind you. Tomorrow's page is still blank.`;
  } else {
    kicker = "Today";
    headline = "Nothing is planned for today";
    deck = "Give the hours a shape before they slip away.";
  }

  return (
    <section className="mb-10 pt-6" suppressHydrationWarning>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-12 md:gap-0">
        {/* Lead story */}
        <article className="min-w-0 md:order-2 md:col-span-6 md:border-x md:border-parchment/40 md:px-7">
          {kicker && <p className={cn("mb-2 font-sans text-[13px] font-semibold text-parchment-dim", lead && "text-gold")}>{kicker}</p>}
          <Rise
            key={headline}
            text={headline}
            className="font-display text-[42px] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-[56px] lg:text-[68px]"
          />
          {deck && <p className="mt-4 max-w-xl font-display text-[19px] italic leading-snug text-parchment-dim">{deck}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            {lead ? (
              <>
                <a href="#studies-focus" className="btn btn-gold">
                  Start a {focus}-minute focus
                </a>
                <a href="#command-schedule" className="btn btn-ghost">
                  Open today&apos;s plan
                </a>
              </>
            ) : (
              <a href="#command-schedule" className="btn btn-gold">
                {day.length ? "Plan tomorrow" : "Plan the day"}
              </a>
            )}
          </div>
          <PressPhoto
            chapter={chapter}
            className="mt-6"
            caption={
              <>
                {chapter.scene}.{now ? ` ${waking}% of the waking day is gone.` : ""}
              </>
            }
          />
          <div className="mt-4 flex justify-between gap-3 border-t border-parchment pt-2 font-sans text-[13px] font-semibold">
            <span>{planned ? `${hours(planned)} planned` : "No hours planned"}</span>
            <span>
              {open} {open === 1 ? "priority" : "priorities"} · {notices.length} {notices.length === 1 ? "notice" : "notices"}
            </span>
          </div>
        </article>

        {/* Today's programme */}
        <aside className="min-w-0 md:order-1 md:col-span-3 md:pr-7">
          <ColumnHead>Today&apos;s programme</ColumnHead>
          {day.length ? (
            <ol>
              {day.map((b, i) => {
                const past = isPast(b);
                const next = i === nextIdx;
                return (
                  <li key={b.id} className="grid grid-cols-[52px_1fr] gap-2 border-b border-parchment/25 py-2.5">
                    <span className={cn("pt-0.5 font-sans text-[13px] font-semibold tabular", next ? "text-gold" : past ? "text-parchment-muted line-through" : "")}>
                      {clock(b.start)}
                    </span>
                    <a href="#command-schedule" className={cn("min-w-0 hover:text-gold", past && "text-parchment-muted line-through")}>
                      <span className={cn("block text-[16.5px] leading-snug [overflow-wrap:anywhere]", next && "font-bold")}>{b.title}</span>
                      <span className="block text-[14px] italic text-parchment-muted">
                        {CATEGORY[b.category].label} · {duration(blockMins(b))}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="py-3 text-[15px] italic text-parchment-muted">
              An empty column. <a href="#command-schedule" className="not-italic text-parchment underline underline-offset-2">Add a block</a>
            </p>
          )}
          {totals.length > 0 && (
            <dl className="mt-5 border-t-[3px] border-double border-parchment pt-2">
              {totals.map(([c, m]) => (
                <div key={c} className="flex items-baseline justify-between py-1">
                  <dt className="font-sans text-[13px] font-semibold">{CATEGORY[c].label}</dt>
                  <dd className="font-display text-[18px] font-bold">{hours(m)}</dd>
                </div>
              ))}
            </dl>
          )}
        </aside>

        {/* Leaders and notices */}
        <aside className="min-w-0 md:order-3 md:col-span-3 md:pl-7">
          <ColumnHead>Leaders</ColumnHead>
          {leaders.length ? (
            <ol>
              {leaders.map((t, i) => (
                <li key={t.id} className="border-b border-parchment/25 last:border-0">
                  <a href="#command-priorities" className={cn("flex gap-3 py-2.5 hover:text-gold", t.done && "text-parchment-muted line-through")}>
                    <span className={cn("w-5 shrink-0 font-display text-[24px] font-extrabold leading-none", t.done && "text-parchment-muted")}>{i + 1}</span>
                    <span className="text-[16.5px] leading-snug [overflow-wrap:anywhere]">{t.text}</span>
                  </a>
                </li>
              ))}
            </ol>
          ) : (
            <p className="py-3 text-[15px] italic text-parchment-muted">
              No priorities yet. <a href="#command-priorities" className="not-italic text-parchment underline underline-offset-2">Set one</a>
            </p>
          )}

          <div className="mt-6 border-t-[3px] border-double border-parchment pt-4">
            <ColumnHead>Notices</ColumnHead>
            {notices.length ? (
              <ul>
                {notices.slice(0, 4).map((n, i) => (
                  <li key={n.id} className="grid grid-cols-[64px_1fr] items-baseline gap-2 border-b border-parchment/25 py-2.5 last:border-0">
                    <span className={cn("font-display font-extrabold leading-none tabular", n.days ? "text-[40px]" : "text-[23px] tracking-[-0.03em]", !n.days && "text-gold")}>{n.days || "Today"}</span>
                    <span className="min-w-0">
                      <span className="block font-bold leading-snug">{n.title}</span>
                      <span className="block font-sans text-[13px] font-semibold text-parchment-muted">
                        {n.days ? `${n.days === 1 ? "Day" : "Days"}${n.verb ? ` till it ${n.verb}` : ""} · ` : n.verb ? `It ${n.verb} today · ` : ""}
                        {n.when}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-3 text-[15px] italic text-parchment-muted">
                No dates ahead. <a href="#studies-term" className="not-italic text-parchment underline underline-offset-2">Add term dates</a>
              </p>
            )}
          </div>
        </aside>
      </div>

      {notices.length > 0 && (
        <p className="mt-10 flex flex-wrap gap-x-8 gap-y-1 border-b border-parchment pb-3 font-sans text-[13.5px] font-semibold">
          {notices.map((n) => (
            <span key={n.id} className="[overflow-wrap:anywhere]">
              <span className={cn(!n.days && "text-gold")}>{n.title}</span> {n.days === 0 ? "today" : n.days === 1 ? "tomorrow" : `in ${n.days} days`}
            </span>
          ))}
        </p>
      )}
      {term && today && (
        <div className={cn(notices.length ? "mt-6" : "mt-10")}>
          <TermBar term={term} events={events} today={today} />
        </div>
      )}
    </section>
  );
}

/* ---------- Every other chapter: index, lead story, elsewhere ---------- */

function ChapterFront({ chapter }: { chapter: Chapter }) {
  const others = CHAPTERS.filter((c) => c.id !== chapter.id);
  return (
    <section className="mb-10 pt-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-12 md:gap-0">
        <article className="min-w-0 md:order-2 md:col-span-6 md:border-x md:border-parchment/40 md:px-7">
          <p className="mb-2 font-sans text-[13px] font-semibold text-parchment-dim">
            Chapter {chapter.numeral} · {chapter.scene}
          </p>
          <Rise key={chapter.id} text={chapter.title} className="font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-[58px] lg:text-[72px]" />
          <QuoteRotator quotes={chapter.quotes} className="mt-5 max-w-xl" />
          <PressPhoto chapter={chapter} className="mt-6" caption={`${chapter.scene}. Illustration for Sepra.`} />
        </article>

        <aside className="min-w-0 md:order-1 md:col-span-3 md:pr-7">
          <ColumnHead>In this chapter</ColumnHead>
          <ol>
            {chapter.modules.map((m, i) => (
              <li key={m.id} className="border-b border-parchment/25">
                <a href={`#${chapter.id}-${m.id}`} className="group grid grid-cols-[28px_1fr] gap-2 py-2.5">
                  <span className="pt-0.5 font-sans text-[13px] font-semibold text-parchment-muted">p. {i + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-[16.5px] font-bold leading-snug group-hover:text-gold">{m.label}</span>
                    <span className="block text-[14px] italic leading-snug text-parchment-muted">{m.blurb}</span>
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </aside>

        <aside className="min-w-0 md:order-3 md:col-span-3 md:pl-7">
          <ColumnHead>Elsewhere</ColumnHead>
          <ul>
            {others.map((c) => (
              <li key={c.id} className="border-b border-parchment/25 last:border-0">
                <a href={`#${c.id}`} className="group flex gap-3 py-2.5">
                  <span className="w-7 shrink-0 font-display text-[22px] font-extrabold leading-none">{c.numeral}</span>
                  <span className="min-w-0">
                    <span className="block text-[16.5px] font-bold leading-snug group-hover:text-gold">{c.title}</span>
                    <span className="block text-[14px] italic text-parchment-muted">{c.scene}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </section>
  );
}

export function FrontPage({ chapter }: { chapter: Chapter }) {
  return chapter.id === "command" ? <CommandFront chapter={chapter} /> : <ChapterFront chapter={chapter} />;
}
