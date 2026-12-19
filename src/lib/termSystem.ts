/**
 * How a college's terms run: classes, then end-term exams, then a break. A student picks a
 * preset (or sets their own), and the site lays out each term from the day classes end.
 */
import { addDays } from "@/lib/plan";
import type { Term, TermEvent } from "@/components/command/TermPlanner";

export interface TermSystem {
  id: "nlsiu" | "trimester" | "semester" | "custom";
  /** What a term is called: "Trimester", "Semester"… */
  unit: string;
  /** Weeks of end-term exams after the last class. */
  examWeeks: number;
  /** Weeks of break after the exams. */
  breakWeeks: number;
  breakLabel: string;
  /** Repeat exams at the start of the next term. */
  repeatExams: boolean;
}

export const TERM_SYSTEMS: Record<TermSystem["id"], TermSystem & { label: string; about: string }> = {
  nlsiu: {
    id: "nlsiu",
    label: "NLSIU trimesters",
    about: "Three trimesters a year (July–Sept, Nov–Jan, March–May). Classes, then end-term exams in the last two weeks, then a month's internship break. Repeat exams early in the next trimester.",
    unit: "Trimester",
    examWeeks: 2,
    breakWeeks: 4,
    breakLabel: "Internship break",
    repeatExams: true,
  },
  trimester: {
    id: "trimester",
    label: "Trimesters",
    about: "Three terms a year. Classes, two weeks of exams, then a two-week break.",
    unit: "Trimester",
    examWeeks: 2,
    breakWeeks: 2,
    breakLabel: "Term break",
    repeatExams: false,
  },
  semester: {
    id: "semester",
    label: "Semesters",
    about: "Two terms a year. Classes, three weeks of exams, then a month's break.",
    unit: "Semester",
    examWeeks: 3,
    breakWeeks: 4,
    breakLabel: "Semester break",
    repeatExams: false,
  },
  custom: {
    id: "custom",
    label: "Set my own",
    about: "Choose how long exams and the break after them last.",
    unit: "Term",
    examWeeks: 2,
    breakWeeks: 2,
    breakLabel: "Break",
    repeatExams: false,
  },
};
export const TERM_SYSTEM_DEFAULT: TermSystem = TERM_SYSTEMS.trimester;
/** Events this file writes; anything else in the term planner is the student's own. */
export const AUTO_IDS = ["auto-exams", "auto-break", "auto-repeat"];

/**
 * Lay out a term from the day classes end. The term itself ends with the exams; the break
 * and any repeat exams come after it, before the next term.
 */
export function layOut(opts: { name: string; start: string; classesEnd: string; endCap?: string }, sys: TermSystem): { term: Term; events: TermEvent[] } {
  const { name, start, classesEnd } = opts;
  const examStart = addDays(classesEnd, 1);
  let end = addDays(classesEnd, Math.max(0, sys.examWeeks) * 7);
  // the college's own end date wins if it's sooner
  if (opts.endCap && opts.endCap > classesEnd && opts.endCap < end) end = opts.endCap;
  const events: TermEvent[] = [];
  if (sys.examWeeks > 0 && end >= examStart)
    events.push({ id: "auto-exams", kind: "exam", title: "End-term exams", start: examStart, ...(end > examStart ? { end } : {}), note: `After the last class. Change the dates when the exam timetable is out.` });
  const breakStart = addDays(end, 1);
  const breakEnd = addDays(end, Math.max(0, sys.breakWeeks) * 7);
  if (sys.breakWeeks > 0) events.push({ id: "auto-break", kind: "holiday", title: sys.breakLabel, start: breakStart, end: breakEnd });
  if (sys.repeatExams) events.push({ id: "auto-repeat", kind: "exam", title: "Repeat exams (if any)", start: addDays(breakEnd, 1), note: `Early in the next ${sys.unit.toLowerCase()}.` });
  return { term: { name: name || sys.unit, start, end, classesEnd }, events };
}

/** Replace the auto-made events, keep the student's own. */
export const withAuto = (events: TermEvent[], auto: TermEvent[]) => [...events.filter((e) => !AUTO_IDS.includes(e.id) && e.id !== "dc-exams"), ...auto];
