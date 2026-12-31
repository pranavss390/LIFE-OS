"use client";

import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { useClassData } from "@/components/studies/useClassData";
import type { Brief } from "@/components/studies/CaseBriefs";
import type { Citation } from "@/components/studies/Citations";
import type { Reading } from "@/components/studies/ReadingList";
import type { Card } from "@/components/studies/Flashcards";
import type { Task } from "@/components/command/PriorityTasks";
import type { Term, TermEvent } from "@/components/command/termCore";
import { DEFAULT_PLAN, type Session, type Split } from "@/components/health/workoutCore";
import type { Habit } from "@/components/health/Habits";
import type { Entry as Metric } from "@/components/health/Metrics";
import type { Entry as JournalEntry } from "@/components/mind/Journal";
import type { CheckIn } from "@/components/mind/CheckIn";
import { MEDITATION_DEFAULTS, type MeditationPrefs } from "@/components/mind/meditationCore";
import type { PageMeta } from "@/components/notes/store";
import { currentSitting, nextSitting } from "@/lib/classes";
import { healthLead, mindLead, plural, shortTerm, studiesLead, type Lead } from "@/lib/desk";
import { at, atHalf, length } from "@/lib/front";
import type { Issues } from "@/lib/late";
import { addDays, blockMins, blocksOn, prettyDate, type Block } from "@/lib/plan";
import { dayKey, toMinutes } from "@/lib/utils";

/** The one headline a chapter opens on, and a line of live fact for each of its sections. */
export interface Desk {
  lead: Lead | null;
  facts: Record<string, string | undefined>;
}
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const none: never[] = [];

export function useTermLine(today: string) {
  const [term] = useLocalStorage<Term | null>("term", null);
  if (!term || !today || today < term.start || today > term.end) return null;
  return { week: Math.floor(days(term.start, today) / 7) + 1, name: term.name ? shortTerm(term.name) : "", left: days(today, term.end) };
}

function useCommand(): Desk {
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";
  const [blocks] = useLocalStorage<Block[]>("schedule", none);
  const [tasks] = useLocalStorage<Task[]>("tasks", none);
  const [done] = useLocalStorage<Record<string, string[]>>("block-done", {});
  const [issues] = useLocalStorage<Issues>("issues", {});
  if (!today) return { lead: null, facts: {} };
  const list = blocksOn(blocks, today);
  const ticked = list.filter((b) => done[today]?.includes(b.id)).length;
  const open = tasks.filter((t) => !t.done);
  const first = open.filter((t) => t.priority === "A").length;
  return {
    lead: null,
    facts: {
      schedule: list.length ? `${plural(list.length, "block")} today, ${length(list.reduce((s, b) => s + blockMins(b), 0))} in all.${ticked ? ` ${ticked} ticked off.` : ""}` : "Nothing is planned today.",
      issues: issues[addDays(today, -1)] ? `Last night: ${issues[addDays(today, -1)].headline}.` : undefined,
      priorities: open.length ? `${open.length} left to do${first ? `, ${first} of them first priority` : ""}.` : tasks.length ? "Everything on the list is done." : undefined,
    },
  };
}

function useStudies(): Desk {
  const { classes, log, now, today, stats, cfg, hydrated } = useClassData();
  const [events] = useLocalStorage<TermEvent[]>("term-events", none);
  const [briefs] = useLocalStorage<Brief[]>("briefs", none);
  const [cites] = useLocalStorage<Citation[]>("citations", none);
  const [reading] = useLocalStorage<Reading[]>("reading", none);
  const [cards] = useLocalStorage<Card[]>("flashcards", none);
  const [pomo] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const term = useTermLine(today);
  if (!now || !hydrated) return { lead: null, facts: {} };
  const on = currentSitting(classes, now);
  const next = nextSitting(classes, log, now);
  const tomorrow = addDays(today, 1);
  const exam = events.filter((e) => e.kind === "exam" && e.start >= today).sort((a, b) => a.start.localeCompare(b.start))[0];
  const toBrief = briefs.filter((b) => b.status === "to-brief").map((b) => b.name.trim() || "Untitled case");
  const weak = cards.filter((c) => c.box <= 2).length;
  const known = stats.filter((s) => s.held > 0);
  const held = known.reduce((a, s) => a + s.held, 0);
  const low = known.filter((s) => (s.pct ?? 100) < cfg.target).length;
  const read = reading.reduce((s, r) => s + r.current, 0);
  const pages = reading.reduce((s, r) => s + r.total, 0);
  const sat = pomo[today] ?? 0;
  const say = (o: NonNullable<typeof next>) => `${o.block.title}${o.date === today ? "" : o.date === tomorrow ? " tomorrow" : ` on ${prettyDate(o.date, { weekday: "long" })}`} at ${at(toMinutes(o.block.start))}`;
  return {
    lead: studiesLead({ today, tomorrow, exam: exam && { title: exam.title, days: days(today, exam.start) }, courses: stats, target: cfg.target, on, next, toBrief, cards: weak }),
    facts: {
      classes: on ? `${on.block.title} is on until ${at(toMinutes(on.block.end))}.${next ? ` Then ${say(next)}.` : ""}` : next ? `Next is ${say(next)}.` : undefined,
      attendance: known.length ? `${((known.reduce((a, s) => a + s.attended, 0) / held) * 100).toFixed(1)}% overall. ${low ? `${plural(low, "course")} under ${cfg.target}%.` : `Every course is at ${cfg.target}% or more.`}` : undefined,
      briefs: briefs.length ? `${plural(briefs.length, "case")}${toBrief.length ? `, ${toBrief.length} still to brief` : ", all briefed"}.${cites.length ? ` ${plural(cites.length, "authority", "authorities")} saved.` : ""}` : undefined,
      reading: pages ? `${read.toLocaleString()} of ${pages.toLocaleString()} pages read, across ${plural(reading.length, "title")}.` : undefined,
      flashcards: cards.length ? `${plural(cards.length, "card")}, ${weak ? `${weak} still shaky` : "none shaky"}.` : undefined,
      focus: sat ? `${plural(sat, "session")} done today.` : undefined,
      term: term ? `Week ${term.week}${term.name ? ` of ${term.name}` : ""}, ${plural(term.left, "day")} left.` : undefined,
    },
  };
}

function useNotes(): Desk {
  const now = useNow(60_000);
  const [pages, , { hydrated }] = useLocalStorage<PageMeta[]>("notes-pages", none);
  const [inbox] = useLocalStorage<{ id: string }[]>("notes", none);
  if (!now || !hydrated) return { lead: null, facts: {} };
  const last = [...pages].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const saved = [pages.length && plural(pages.length, "page"), inbox.length && `${plural(inbox.length, "jotting")} in the inbox`].filter(Boolean).join(" and ");
  return { lead: { headline: "Notes", standfirst: `${saved ? `${saved}. ` : ""}${last ? `You last wrote in ${last.title.trim() || "an untitled page"}.` : "Course by course, page by page."}`, actions: [] }, facts: {} };
}

function useHealth(): Desk {
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";
  const [plan, , { hydrated }] = useLocalStorage<Split[]>("workout-plan", DEFAULT_PLAN);
  const [sessions] = useLocalStorage<Record<string, Session>>("workout-sessions", {});
  const [habits] = useLocalStorage<Habit[]>("habits", none);
  const [checks] = useLocalStorage<Record<string, string[]>>("habit-checks", {});
  const [water] = useLocalStorage<Record<string, number>>("hydration", {});
  const [target] = useLocalStorage<number>("hydration-target", 8);
  const [recipes] = useLocalStorage<{ id: string }[]>("recipes", none);
  const [metrics] = useLocalStorage<Metric[]>("metrics", none);
  if (!now || !hydrated) return { lead: null, facts: {} };
  const split = sessions[today]?.split ?? plan[now.getDay()] ?? "Rest";
  const done = sessions[today]?.exercises ?? [];
  const last = Object.values(sessions).filter((s) => s.date < today && s.split === split && s.exercises.length).sort((a, b) => b.date.localeCompare(a.date))[0];
  const kept = habits.filter((h) => checks[today]?.includes(h.id)).length;
  const weight = metrics.filter((m) => m.weight !== undefined).sort((a, b) => b.date.localeCompare(a.date))[0];
  return {
    lead: healthLead({ split, done, last, recipes: recipes.length }),
    facts: {
      training: split === "Rest" ? "A rest day." : `${split} day. ${done.length ? `${plural(done.length, "exercise")} logged.` : "Nothing logged yet."}`,
      daily: `${habits.length ? `${kept} of ${plural(habits.length, "discipline")} kept, ` : ""}${water[today] ?? 0} of ${target} glasses drunk.`,
      recipes: recipes.length ? `${plural(recipes.length, "recipe")} saved.` : undefined,
      metrics: weight ? `${weight.weight} kg on ${prettyDate(weight.date, { day: "numeric", month: "long" })}.` : undefined,
    },
  };
}

function useMind(): Desk {
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";
  const [log, , { hydrated }] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const [prefs] = useLocalStorage<MeditationPrefs>("meditation-prefs", MEDITATION_DEFAULTS);
  const [journal] = useLocalStorage<Record<string, Partial<JournalEntry>>>("journal", {});
  const [checkins] = useLocalStorage<CheckIn[]>("checkins", none);
  if (!now || !hydrated) return { lead: null, facts: {} };
  const sat = log[today] ?? 0;
  let run = 0;
  for (let d = sat ? today : addDays(today, -1); log[d] > 0; d = addDays(d, -1)) run++;
  const page = journal[today] ?? {};
  const last = [...checkins].sort((a, b) => b.at.localeCompare(a.at))[0];
  const seen = last && new Date(last.at);
  return {
    lead: mindLead({ hour: now.getHours(), sat, minutes: prefs.minutes || 10, morning: !!page.morning?.trim(), evening: !!page.evening?.trim(), days: run }),
    facts: {
      meditate: sat ? `${plural(sat, "minute")} sat today.` : run ? `You sat yesterday, ${plural(run, "day")} running.` : undefined,
      journal: page.evening?.trim() ? "Both halves of today are written." : page.morning?.trim() ? "This morning is written, the evening is open." : "Today's page is blank.",
      checkin: seen ? `Last was ${dayKey(seen) === today ? "today" : prettyDate(dayKey(seen), { day: "numeric", month: "long" })} at ${atHalf(seen.getHours() * 60 + seen.getMinutes())}.` : undefined,
    },
  };
}

export const DESKS: Record<string, () => Desk> = { command: useCommand, studies: useStudies, notes: useNotes, health: useHealth, mind: useMind };
