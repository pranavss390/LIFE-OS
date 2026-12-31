"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Task } from "@/components/command/PriorityTasks";
import type { TermEvent } from "@/components/command/termCore";
import type { Entry as JournalEntry } from "@/components/mind/Journal";
import { dropItem, undoBar } from "@/components/ui/Feedback";
import { Tick } from "@/components/ui/Tick";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { get, put } from "@/lib/aiStore";
import { atHalf } from "@/lib/front";
import { didIn, lateStory, placeIn, sceneFor, waitingFrom, weekdayName, type Issue, type Issues, type Move } from "@/lib/late";
import { addDays, blocksOn, type Block } from "@/lib/plan";
import { clashes, toHHMM } from "@/lib/quickBlock";
import { fmtMins, useExtras, useRecord } from "@/lib/record";
import { cn, dayKey, toMinutes, uid } from "@/lib/utils";
import { Lead } from "./Lead";

const SHOWN = 3;
const Head = ({ children, id }: { children: React.ReactNode; id?: string }) => (
  <h2 id={id} className="mb-3 font-headline text-[34px] font-normal leading-none tracking-[-0.01em]">
    {children}
  </h2>
);
const ROW = "flex items-baseline justify-between gap-4 border-b border-parchment/25 py-3 text-[19px] leading-snug";

const draftKey = (day: string) => `sepra-line-${day}`;
const readDraft = (day: string) => {
  try {
    return sessionStorage.getItem(draftKey(day));
  } catch {
    return null;
  }
};
const saveDraft = (day: string, text: string) => {
  try {
    sessionStorage.setItem(draftKey(day), text);
  } catch {}
};

/** The evening front page: what the day held, where the rest goes, one line, and then it is closed. */
export function LateEdition({ now, day }: { now: Date; day: string }) {
  const next = addDays(day, 1);
  const nextName = weekdayName(next);
  const today = dayKey(now);
  const { blocks, mark, dayRecord } = useRecord();
  const extras = useExtras();
  const [tasks] = useLocalStorage<Task[]>("tasks", []);
  const [events] = useLocalStorage<TermEvent[]>("term-events", []);
  const [journal] = useLocalStorage<Record<string, JournalEntry>>("journal", {});
  const [issues] = useLocalStorage<Issues>("issues", {});
  const issue = issues[day];
  const [times, setTimes] = useState<Record<string, number>>({});
  const [stay, setStay] = useState<string[]>([]);
  const [changing, setChanging] = useState(false);
  const written = journal[day]?.evening?.trim() ?? "";
  const [line, setLine] = useState<string | null>(null);
  const words = line ?? readDraft(day) ?? issue?.line ?? (written.length <= 160 ? written : "");

  const rec = dayRecord(day, today, day < today ? 1440 : now.getHours() * 60 + now.getMinutes());
  const also = extras(day).filter((x) => x.kind !== "journal");
  const did = didIn(rec, also);
  const waiting = useMemo(() => waitingFrom(rec, blocks, tasks, next), [rec, blocks, tasks, next]);
  const moving = waiting.filter((w) => !stay.includes(w.id));
  const moves = placeIn(moving.slice(0, SHOWN), blocks, next).map((m): Move => (times[m.id] !== undefined ? { ...m, start: times[m.id] } : m));
  const kept = waiting.length - moves.length;

  const morning = blocksOn(blocks, next)[0];
  const soon = events.find((e) => (e.kind === "exam" || e.kind === "test" || e.kind === "submission") && (e.end && e.end > e.start ? e.end : e.start) === next);
  const story = lateStory({
    did,
    left: waiting.map((w) => w.title),
    next: nextName,
    morning: morning && { title: morning.title, start: toMinutes(morning.start) },
    soon: soon && `${soon.title} ${soon.kind === "submission" ? "closes" : "is"} on ${nextName}`,
  });

  const close = () => {
    const before = { schedule: get<Block[]>("schedule", []), journal: get<Record<string, JournalEntry>>("journal", {}) };
    const placed = moves.map((m) => {
      if (m.start === undefined) return { m, block: null };
      const old = before.schedule.find((b) => b.id === m.id);
      const block: Block = { id: uid(), title: m.title, category: old?.category ?? "study", date: next, start: toHHMM(m.start), end: toHHMM(Math.min(1439, m.start + m.mins)), ...(old?.place ? { place: old.place } : {}) };
      return { m, block };
    });
    const added = placed.flatMap((p) => (p.block ? [p.block] : []));
    const said = words.trim();
    const page: Issue = {
      ...story,
      scene: sceneFor(did),
      did: did.map((d) => d.title),
      moved: placed.map(({ m, block }) => ({ id: block?.id ?? m.id, title: m.title, ...(block ? { at: block.start } : {}) })),
      ...(said ? { line: said } : {}),
      at: now.getTime(),
    };
    const inJournal = !!said && !written;
    try {
      if (added.length) put("schedule", [...before.schedule, ...added]);
      if (inJournal) put("journal", { ...before.journal, [day]: { ...(before.journal[day] ?? { morning: "", gratitude: "" }), evening: said } });
      put("issues", { ...get<Issues>("issues", {}), [day]: page });
    } catch {
      return; // the full-storage notice says so, and the page stays open
    }
    setChanging(false);
    setLine(said);
    window.scrollTo({ top: 0 });
    undoBar("The day is in bed", () => reopen(page, inJournal));
  };

  const reopen = (page: Issue, clearJournal = false) => {
    const ids = page.moved.filter((m) => m.at).map((m) => m.id); // the ones it put on the schedule
    put("schedule", get<Block[]>("schedule", []).filter((b) => !ids.includes(b.id)));
    const { [day]: _, ...rest } = get<Issues>("issues", {});
    put("issues", rest);
    const j = get<Record<string, JournalEntry>>("journal", {});
    if (clearJournal && j[day]?.evening === page.line) put("journal", { ...j, [day]: { ...j[day], evening: "" } });
    setLine(page.line ?? "");
  };

  // the button just pressed is gone: keep a keyboard reader's place on the page that replaced it
  const page = useRef<HTMLElement>(null);
  const shut = useRef(!!issue);
  useEffect(() => {
    if (shut.current === !!issue) return;
    shut.current = !!issue;
    if (document.activeElement === document.body) page.current?.focus({ preventScroll: true });
  }, [issue]);

  const lead = issue
    ? {
        headline: issue.headline,
        standfirst: `Put to bed at ${atHalf(new Date(issue.at).getHours() * 60 + new Date(issue.at).getMinutes())}. ${nextName} is ready when you are.`,
        actions: [{ label: "See your back issues", href: "#command-issues" }, { label: "Open it again", do: () => reopen(issue) }],
      }
    : { ...story, actions: [{ label: "Put the day to bed", do: close }, { label: changing ? "Done changing" : "Change something", do: () => setChanging(!changing) }] };

  return (
    <section ref={page} tabIndex={-1} aria-label="Late edition" className="mb-12 outline-none" suppressHydrationWarning>
      <Lead scene="court" now={now} today={day} story={lead} />
      <div className="mt-10 grid gap-x-12 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
        <div>
          <Head>What you did</Head>
          {(issue ? !issue.did.length : rec.entries.length + also.length === 0) && <p className="text-[17px] leading-snug text-parchment-dim">Nothing was written down today. Some of the best days are like that.</p>}
          {!issue && rec.entries.some((e) => e.state !== "done") && <p className="font-sans text-[14px] text-parchment-dim">Tick anything that happened.</p>}
          {issue ? (
            <ul>
              {issue.did.map((t, i) => (
                <li key={i} className={cn(ROW, "[overflow-wrap:anywhere]")}>
                  {t}
                </li>
              ))}
            </ul>
          ) : (
          <ul>
            {rec.entries.map((e) => {
              const on = e.state === "done";
              return (
                <li key={e.block.id} className={cn(ROW, "justify-start")}>
                  <button type="button" aria-pressed={on} aria-label={`${e.block.title}, ${on ? "done. Mark as not done" : "mark as done"}`} onClick={() => mark(day, e.block, on ? "open" : "done")} className="relative shrink-0 translate-y-[3px] after:absolute after:-inset-3 after:content-['']">
                    <Tick on={on} />
                  </button>
                  <span className={cn("min-w-0 flex-1 [overflow-wrap:anywhere]", !on && "text-parchment-dim")}>{e.block.title}</span>
                  <span className="shrink-0 font-sans text-[14px] text-parchment-dim">{fmtMins(e.mins)}</span>
                </li>
              );
            })}
            {also.map((x) => (
              <li key={x.id} className={ROW}>
                <span className="min-w-0 [overflow-wrap:anywhere]">{x.title}</span>
                {x.mins ? <span className="shrink-0 font-sans text-[14px] text-parchment-dim">{fmtMins(x.mins)}</span> : null}
              </li>
            ))}
          </ul>
          )}
        </div>

        <div>
          <Head>Moves to {nextName}</Head>
          {issue ? (
            issue.moved.length ? (
              <ul>
                {issue.moved.map((m) => (
                  <li key={m.id} className={ROW}>
                    <span className="min-w-0 [overflow-wrap:anywhere]">{m.title}</span>
                    <span className="shrink-0 font-sans text-[14px] text-parchment-dim">{m.at ? atHalf(toMinutes(m.at)) : "On your list"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[17px] leading-snug text-parchment-dim">Nothing had to.</p>
            )
          ) : (
            <>
              {moves.length ? (
                <ul>
                  {moves.map((m) => {
                    const busy = m.start !== undefined && times[m.id] !== undefined ? clashes(blocks, [next], m.start, m.start + m.mins)[0] : undefined;
                    return (
                      <li key={m.id} className={cn(ROW, "flex-wrap gap-y-0")}>
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{m.title}</span>
                        {changing ? (
                          <input
                            type="time"
                            aria-label={`Time for ${m.title} on ${nextName}`}
                            value={m.start === undefined ? "" : toHHMM(m.start)}
                            onChange={(e) => e.target.value && setTimes((t) => ({ ...t, [m.id]: toMinutes(e.target.value) }))}
                            className="input w-auto shrink-0 py-1 font-sans text-[15px]"
                          />
                        ) : (
                          <span className="shrink-0 font-sans text-[14px] text-parchment-dim">{m.start === undefined ? "On your list" : atHalf(m.start)}</span>
                        )}
                        {busy && <span className="w-full font-sans text-[14px] text-parchment-dim">{busy.title} is at that time too.</span>}
                        {changing && (
                          <span className="flex w-full gap-5">
                            <button type="button" className="link min-h-11 text-[14px]" onClick={() => setStay((s) => [...s, m.id])}>
                              Not {nextName}
                            </button>
                            {tasks.some((t) => t.id === m.id) && (
                              <button type="button" className="link min-h-11 text-[14px]" onClick={() => dropItem("tasks", m.id, m.title)}>
                                Let it go
                              </button>
                            )}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[17px] leading-snug text-parchment-dim">{kept ? "Nothing. It all stays on your list." : "Nothing has to. The list is clear."}</p>
              )}
              {kept > 0 && moves.length > 0 && <p className="mt-3 font-sans text-[14px] text-parchment-dim">{kept === 1 ? "One more stays" : `${kept} more stay`} on your list, with no time.</p>}
              {moves.length > 0 && !changing && (
                <button type="button" className="link mt-3 min-h-11" onClick={() => setChanging(true)}>
                  Let one go instead
                </button>
              )}
              {stay.length > 0 && (
                <button type="button" className="link mt-3 min-h-11" onClick={() => setStay([])}>
                  Put them back
                </button>
              )}
            </>
          )}
        </div>

        <div className="md:col-span-2 lg:col-span-1">
          <Head id="late-line">One line for the record</Head>
          {issue ? (
            issue.line ? (
              <p className="font-headline text-[27px] leading-[1.15] [overflow-wrap:anywhere]">{issue.line}</p>
            ) : (
              <p className="text-[17px] leading-snug text-parchment-dim">You left it blank.</p>
            )
          ) : (
            <>
              <textarea
                aria-labelledby="late-line"
                rows={3}
                maxLength={280}
                value={words}
                placeholder="What will you remember?"
                onChange={(e) => {
                  setLine(e.target.value);
                  saveDraft(day, e.target.value);
                }}
                className="input w-full resize-none bg-obsidian-700/70 p-4 text-[21px] leading-snug"
              />
              <p className="mt-2 font-sans text-[14px] text-parchment-dim">{written && written.length > 160 ? "Your evening journal is written too." : "It is kept in your journal as well."}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
