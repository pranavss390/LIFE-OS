/**
 * What each chapter opens on. Same idea as front.ts: plain rules over the person's own
 * entries choose one headline. Nothing here is written by AI.
 */
import { at, atHalf, type Action, type Story } from "@/lib/front";
import type { CourseStats, Occurrence } from "@/lib/classes";
import { toMinutes } from "@/lib/utils";

export type Lead = Pick<Story, "headline" | "standfirst" | "actions">;

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const inWords = (n: number) => WORDS[n] ?? String(n);
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

const ROMAN: Record<string, string> = { "1": "I", "2": "II", "3": "III", "4": "IV", "5": "V", "6": "VI", first: "I", second: "II", third: "III", fourth: "IV" };
/** "AY 2026 - 27, 2nd Trimester" → "AY 26-27, Trim II". Any other name is left as it was typed. */
export function shortTerm(name: string) {
  return name
    .replace(/\b(?:20)?(\d{2})\s*[-–/]\s*(?:20)?(\d{2})\b/g, "$1-$2")
    .replace(/\b(?:([1-6])(?:st|nd|rd|th)|(first|second|third|fourth))\s+(tri|se)mester\b/gi, (_, n, w, k) => `${k.toLowerCase() === "tri" ? "Trim" : "Sem"} ${ROMAN[(n ?? w).toLowerCase()]}`)
    .replace(/\s+/g, " ")
    .trim();
}

export function studiesLead(o: {
  today: string;
  tomorrow: string;
  exam?: { title: string; days: number };
  courses: Pick<CourseStats, "name" | "pct" | "needed">[];
  target: number;
  on: Occurrence | null;
  next: Occurrence | null;
  toBrief: string[];
  cards: number;
}): Lead {
  const attendance: Action = { label: "See your attendance", href: "#studies-attendance" };
  const classes: Action = { label: "Open your classes", href: "#studies-classes" };
  const n = o.next;
  const day = n ? (n.date === o.today ? "today" : n.date === o.tomorrow ? "tomorrow" : `on ${new Date(n.date + "T12:00").toLocaleDateString("en-GB", { weekday: "long" })}`) : "";
  const upNext = n ? `${n.block.title} is your next class, ${day} at ${at(toMinutes(n.block.start))}.` : "";

  if (o.exam && o.exam.days <= 7) {
    const { title, days } = o.exam;
    return { headline: days === 0 ? `${title} is today` : days === 1 ? `${title} is tomorrow` : `${capital(inWords(days))} days to ${title}`, standfirst: o.cards ? `You have ${plural(o.cards, "flashcard")} to go through. ${upNext}` : upNext || "Your cases and notes are all below.", actions: [o.cards ? { label: "Go through your cards", href: "#studies-flashcards" } : { label: "Open your cases", href: "#studies-briefs" }, { label: "See the term", href: "#studies-term" }] };
  }
  const low = o.courses.filter((c) => c.pct !== null && c.pct < o.target && c.needed > 0).sort((a, b) => a.pct! - b.pct!);
  if (low.length) {
    const c = low[0];
    const can = Number.isFinite(c.needed);
    const rest = low.length > 1 ? ` ${low[1].name} is under it too, at ${low[1].pct!.toFixed(1)}%.` : o.courses.filter((x) => x.pct !== null).length > 1 ? " Every other course is safe." : "";
    return {
      headline: can ? (c.needed === 1 ? `Go to the next ${c.name} class` : `Go to the next ${inWords(c.needed)} ${c.name} classes`) : `${c.name} can no longer reach ${o.target}%`,
      standfirst: `It is at ${c.pct!.toFixed(1)}%, under the ${o.target}% rule.${can ? (c.needed === 1 ? " That one brings it back." : ` ${capital(inWords(c.needed))} in a row bring it back.`) : " Ask your college about condonation early."}${rest}`,
      actions: [attendance, classes],
    };
  }
  if (o.on) return { headline: `${o.on.block.title} until ${at(toMinutes(o.on.block.end))}`, standfirst: `${o.on.block.place ? `${o.on.block.place}. ` : ""}${upNext}`, actions: [{ label: "Write class notes", href: "#studies-classes" }, attendance] };
  if (o.toBrief.length) {
    const k = o.toBrief.length;
    return { headline: k === 1 ? `${o.toBrief[0]} is waiting for a brief` : `${capital(inWords(k))} cases to brief`, standfirst: `${k > 1 ? `Start with ${o.toBrief[0]}. ` : ""}${upNext}`, actions: [{ label: "Open your cases", href: "#studies-briefs" }, classes] };
  }
  if (n) return { headline: `${n.block.title} ${day}${n.date === o.today ? ` at ${at(toMinutes(n.block.start))}` : ""}`, standfirst: `It starts at ${atHalf(toMinutes(n.block.start))}${n.block.place ? ` in ${n.block.place}` : ""}.`, actions: [classes, attendance] };
  return { headline: "Set up your courses once", standfirst: "Add your weekly classes, or bring them in from DigiCampus. Attendance, cases and exam dates build up from there.", actions: [classes, { label: "Add a case", href: "#studies-briefs" }] };
}

export function healthLead(o: { split: string; done: { name: string; weight: number }[]; last?: { date: string; exercises: { name: string; sets: number; reps: number; weight: number }[] }; recipes: number }): Lead {
  const cook: Action = { label: o.recipes ? "Pick something to cook" : "Save a recipe", href: "#health-recipes" };
  if (o.split === "Rest") return { headline: "Rest today", standfirst: "Nothing to lift. Keep the disciplines, drink your water and eat well.", actions: [{ label: "Open the daily list", href: "#health-daily" }, cook] };
  const name = o.split === "Upper" || o.split === "Lower" ? `${o.split} body` : o.split;
  const go: Action = { label: o.done.length ? "Add an exercise" : "Start the session", href: "#health-training" };
  if (o.done.length) {
    const top = [...o.done].sort((a, b) => b.weight - a.weight)[0];
    return { headline: `${name} today, ${inWords(o.done.length)} ${o.done.length === 1 ? "exercise" : "exercises"} in`, standfirst: top.weight ? `The heaviest so far is ${top.name} at ${top.weight} kg.` : `Last logged: ${o.done[o.done.length - 1].name}.`, actions: [go, cook] };
  }
  const best = o.last && [...o.last.exercises].sort((a, b) => b.weight - a.weight)[0];
  return {
    headline: best?.weight ? `${name} today. Last time, ${best.weight} kg` : `${name} today`,
    standfirst: best ? `${best.name} for ${best.sets} sets of ${best.reps}, on ${new Date(o.last!.date + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}.` : "Log what you lift and next time this page tells you what to beat.",
    actions: [go, cook],
  };
}

export function mindLead(o: { hour: number; sat: number; minutes: number; morning: boolean; evening: boolean; days: number }): Lead {
  const sit: Action = { label: `Sit for ${inWords(o.minutes)} minutes`, href: "#mind-meditate" };
  const write: Action = { label: "Open the journal", href: "#mind-journal" };
  const run = o.days > 1 ? ` You have sat ${inWords(o.days)} days in a row.` : "";
  if (o.hour < 15 && !o.morning) return { headline: "Say what today is for", standfirst: `One line in the journal before the day fills up.${run}`, actions: [write, sit] };
  if (o.hour >= 17 && !o.evening) return { headline: "Look back on the day", standfirst: `${o.morning ? "You set an intention this morning. See how it went." : "A few lines before you close the book."}${run}`, actions: [write, sit] };
  if (!o.sat) return { headline: `Sit still for ${inWords(o.minutes)} minutes`, standfirst: `Nothing to finish and nothing to read.${run}`, actions: [sit, write] };
  return { headline: `${capital(inWords(o.sat))} ${o.sat === 1 ? "minute" : "minutes"} of quiet today`, standfirst: `${o.evening ? "The page is written and the sitting is done." : o.morning ? "This morning's page is written. The evening one can wait." : "The journal is open if you want it."}${run}`, actions: [{ ...sit, label: "Sit again" }, write] };
}
