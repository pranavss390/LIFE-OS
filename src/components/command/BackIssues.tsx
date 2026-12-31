"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Term } from "@/components/command/termCore";
import { PressPicture } from "@/components/layout/front/PressPicture";
import { BoundSheets, WeekSheet, type Page } from "@/components/layout/front/Sheets";
import { Empty } from "@/components/ui/Empty";
import { usePress } from "@/components/ui/PrintPage";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useToday } from "@/hooks/useToday";
import { plural, shortTerm } from "@/lib/desk";
import { atHalf } from "@/lib/front";
import { didIn, printedLater, type Issue, type Issues } from "@/lib/late";
import { addDays, parseKey, weekKeys, weekStart } from "@/lib/plan";
import { useExtras, useRecord } from "@/lib/record";
import { cn, toMinutes } from "@/lib/utils";

type Paper = Pick<Issue, "headline" | "standfirst" | "scene" | "did"> & Partial<Issue> & { day: string };
const WEEKS = 5;
const noon = (day: string) => new Date(`${day}T14:00:00`);
const say = (day: string, o: Intl.DateTimeFormatOptions) => parseKey(day).toLocaleDateString("en-GB", o);

/** Every paper so far, oldest first: the days put to bed, and those with something ticked that were not. */
function usePapers(today: string): Paper[] {
  const [issues] = useLocalStorage<Issues>("issues", {});
  const [done] = useLocalStorage<Record<string, string[]>>("block-done", {});
  const [log] = useLocalStorage<{ day: string }[]>("done-log", []);
  const [pomo] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [sat] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const [trained] = useLocalStorage<Record<string, unknown>>("workout-sessions", {});
  const { dayRecord } = useRecord();
  const extras = useExtras();
  return useMemo(() => {
    if (!today) return [];
    const days = new Set([...Object.keys(issues), ...Object.keys(done), ...log.map((d) => d.day), ...Object.keys(pomo), ...Object.keys(sat), ...Object.keys(trained)]);
    return [...days]
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && (d < today || !!issues[d]))
      .sort()
      .flatMap((day): Paper[] => {
        if (issues[day]) return [{ ...issues[day], day }];
        const made = printedLater(didIn(dayRecord(day, today, 0), extras(day)));
        return made ? [{ ...made, day }] : [];
      });
  }, [today, issues, done, log, pomo, sat, trained, dayRecord, extras]);
}

const asPage = (p: Paper): Page => ({ day: p.day, headline: p.headline, standfirst: p.standfirst || `${p.did.slice(0, 4).join(", ")}.`, scene: p.scene, line: p.line });

export function BackIssues() {
  const today = useToday();
  const papers = usePapers(today);
  const [term] = useLocalStorage<Term | null>("term", null);
  const [shown, setShown] = useState(WEEKS);
  const [open, setOpen] = useState<string | null>(null);
  const { sheet, print, busy } = usePress();

  if (!today) return <div className="min-h-[60vh]" />;
  if (!papers.length)
    return (
      <Empty art="day" title="Your first issue prints tonight." action={{ label: "Open today", href: "#command" }}>
        In the evening the front page becomes the late edition. Put the day to bed there and it is kept here, as its own front page.
      </Empty>
    );

  const byDay = new Map(papers.map((p) => [p.day, p]));
  const weeks: string[][] = [];
  for (let w = weekStart(today); w >= weekStart(papers[0].day); w = addDays(w, -7)) {
    const days = weekKeys(w);
    if (days.some((d) => byDay.has(d))) weeks.push(days);
  }
  const inTerm = term && today >= term.start && papers.some((p) => p.day >= term.start && p.day <= term.end) ? term : null;
  const bound = inTerm ? papers.filter((p) => p.day >= inTerm.start && p.day <= inTerm.end) : papers;
  const thisWeek = papers.filter((p) => weekKeys(today).includes(p.day));
  const latest = thisWeek.length ? thisWeek : papers.filter((p) => weeks[0].includes(p.day));
  const name = inTerm?.name ? shortTerm(inTerm.name) : "Collected papers";
  const at = open ? papers.findIndex((p) => p.day === open) : -1;

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <p className="text-[19px]">
          {inTerm ? `${name}, ` : ""}
          {plural(bound.length, "day")} in print
        </p>
        <p className="flex flex-wrap gap-x-6">
          <button type="button" disabled={busy} className="link min-h-11" onClick={() => print(<WeekSheet pages={latest.map(asPage)} title={`Week of ${say(weekStart(latest[0].day), { day: "numeric", month: "long" })}`} right="Printed for one reader" />)}>
            {thisWeek.length ? "Print this week" : "Print the last week"}
          </button>
          <button
            type="button"
            disabled={busy}
            className="link min-h-11"
            onClick={() => {
              const runs = new Map<string, Page[]>();
              for (const p of bound) runs.set(weekStart(p.day), [...(runs.get(weekStart(p.day)) ?? []), asPage(p)]);
              print(<BoundSheets weeks={[...runs.values()]} name={name} />);
            }}
          >
            {inTerm ? "Bind the term" : "Bind them all"}
          </button>
        </p>
      </div>

      <div className="space-y-10">
        {weeks.slice(0, shown).map((days) => (
          <section key={days[0]}>
            <h3 className="mb-3 font-sans text-[15px] font-normal text-parchment-dim">Week of {say(days[0], { day: "numeric", month: "long" })}</h3>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-7">
              {days.map((d) => {
                const p = byDay.get(d);
                if (p) return <li key={d}><Front paper={p} now={d === today} onOpen={() => setOpen(d)} /></li>;
                return (
                  <li key={d} className="hidden min-h-[200px] border border-parchment/20 p-3 font-sans text-[13px] text-parchment-dim md:block">
                    {say(d, { weekday: "short", day: "numeric" })}
                    {d === today && <span className="mt-1 block text-parchment">Prints tonight</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {weeks.length > shown && (
        <button type="button" className="btn btn-ghost mt-8" onClick={() => setShown((n) => n + 8)}>
          Show earlier weeks
        </button>
      )}
      {at >= 0 && <Reader paper={papers[at]} before={papers[at - 1]?.day} after={papers[at + 1]?.day} go={setOpen} />}
      {sheet}
    </div>
  );
}

/** Pictures wait until they are near the screen: a term is a lot of them. */
function Picture({ paper, className }: { paper: Paper; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setNear(true), io.disconnect()), { rootMargin: "300px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden className={className}>
      {near && <PressPicture still scene={paper.scene} now={noon(paper.day)} className="h-full w-full" />}
    </div>
  );
}

function Front({ paper, now, onOpen }: { paper: Paper; now: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={cn("issue flex h-full min-h-[200px] w-full flex-col bg-obsidian-700/70 p-3 text-left", now && "outline outline-2 outline-gold")}>
      <span aria-hidden className="block w-full text-center font-blackletter text-[19px] leading-none">
        The Sepra
      </span>
      <Picture paper={paper} className="mt-2 aspect-[3/2] w-full" />
      <span className="mt-2 line-clamp-4 font-headline text-[18px] leading-[1.05] [overflow-wrap:anywhere]">{paper.headline}</span>
      <span className="mt-auto pt-2 font-sans text-[13px] text-parchment-dim">{say(paper.day, { weekday: "short", day: "numeric", month: "short" })}</span>
    </button>
  );
}

/** One past paper, opened. */
function Reader({ paper, before, after, go }: { paper: Paper; before?: string; after?: string; go: (day: string | null) => void }) {
  const box = useDialogFocus<HTMLDivElement>(true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") go(null);
      if (e.key === "ArrowLeft" && before) go(before);
      if (e.key === "ArrowRight" && after) go(after);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [before, after, go]);
  return createPortal(
    <div className="fixed inset-0 z-[80] flex justify-center bg-black/60 md:items-start md:px-4 md:pt-[6vh]" onMouseDown={(e) => e.target === e.currentTarget && go(null)}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="issue-title" data-lenis-prevent className="jot-in h-[100dvh] w-full overflow-y-auto bg-obsidian px-4 pb-10 pt-4 md:h-auto md:max-h-[88vh] md:max-w-[760px] md:border-[1.5px] md:border-parchment md:px-10 md:pt-6">
        <div className="flex items-center justify-between font-sans text-[15px] font-semibold">
          <span className="flex gap-5">
            <button type="button" className="min-h-11 hover:text-gold disabled:opacity-40" disabled={!before} onClick={() => before && go(before)}>
              Earlier
            </button>
            <button type="button" className="min-h-11 hover:text-gold disabled:opacity-40" disabled={!after} onClick={() => after && go(after)}>
              Later
            </button>
          </span>
          <button type="button" className="min-h-11 px-1 hover:text-gold" onClick={() => go(null)}>
            Close
          </button>
        </div>
        <p aria-hidden className="text-center font-blackletter text-[44px] leading-none">
          The Sepra
        </p>
        <p className="mt-3 flex justify-between border-b border-t-2 border-parchment py-2 font-sans text-[14px]">
          <span>{say(paper.day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
          {paper.at && <span>Late edition</span>}
        </p>
        <h2 id="issue-title" className="mt-5 font-headline text-[38px] font-normal leading-[1] [overflow-wrap:anywhere] md:text-[52px]">
          {paper.headline}
        </h2>
        <Picture key={paper.day} paper={paper} className="mt-4 h-[210px] w-full md:h-[270px]" />
        {paper.line && <p className="mt-5 border-b border-parchment/25 pb-5 text-[23px] leading-snug [overflow-wrap:anywhere]">{paper.line}</p>}
        <div className="mt-6 grid gap-8 md:grid-cols-2">
          <section>
            <h3 className="mb-2 font-headline text-[27px] font-normal leading-none">What you did</h3>
            <ul>
              {paper.did.map((t, i) => (
                <li key={i} className="border-b border-parchment/25 py-2.5 text-[18px] leading-snug [overflow-wrap:anywhere]">
                  {t}
                </li>
              ))}
            </ul>
            {!paper.did.length && <p className="text-[17px] text-parchment-dim">Nothing was ticked.</p>}
          </section>
          {!!paper.moved?.length && (
            <section>
              <h3 className="mb-2 font-headline text-[27px] font-normal leading-none">What waited</h3>
              <ul>
                {paper.moved.map((m) => (
                  <li key={m.id} className="flex justify-between gap-4 border-b border-parchment/25 py-2.5 text-[18px] leading-snug">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{m.title}</span>
                    {m.at && <span className="shrink-0 font-sans text-[14px] text-parchment-dim">{atHalf(toMinutes(m.at))}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
