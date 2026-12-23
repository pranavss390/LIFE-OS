/**
 * Working out a schedule block from a few words: "Gym tomorrow 6-7pm", "Torts reading 2h",
 * "Moot prep every Tue at 5". Whatever isn't said is filled in from past blocks and the
 * free time left in the day, so a title alone is enough.
 */
import { addDays, blocksOn, onDate, weekdayOf, type Block, type Category } from "@/lib/plan";
import { toMinutes } from "@/lib/utils";

export interface Parsed {
  title: string;
  /** Minutes since midnight. */
  start?: number;
  mins?: number;
  date?: string;
  /** Weekdays it repeats on; [] means every day. */
  days?: number[];
  /** The words ran past midnight, which a block can't, so it stops there. */
  overnight?: boolean;
}

/** The last minute a block can end on: blocks don't cross midnight. */
export const DAY_END = 23 * 60 + 59;
export const toHHMM = (m: number) => {
  const c = Math.min(DAY_END, Math.max(0, Math.round(m)));
  return `${String(Math.floor(c / 60)).padStart(2, "0")}:${String(c % 60).padStart(2, "0")}`;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY = "(?:sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)s?";
const DAY_FULL = "(?:sun|mon|tues|wednes|thurs|fri|satur)day";
const dayNum = (s: string) => ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(s.trim().slice(0, 3).toLowerCase());
const TIME = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm|a\\.m\\.?|p\\.m\\.?)?";
/** "Chapters 3-5" and "pages 10 to 40" are not times. */
const COUNTED = /(?:ch|chs|chapters?|p|pp|pages?|pgs?|sections?|s|ss|sec|units?|modules?|weeks?|arts?|articles?|q|qs|questions?|no|nos|cases?|parts?|vol|lectures?|days?|sets?|topics?|rule|rules|problems?)\.?\s*$/i;

type Half = "am" | "pm" | undefined;
const half = (s?: string): Half => (s ? (s[0].toLowerCase() === "a" ? "am" : "pm") : undefined);
const clock = (h: number, m: number, x: Half) => ((x ? (h % 12) + (x === "pm" ? 12 : 0) : h) * 60 + m);
const validTime = (h: number, m: number, x: Half) => m < 60 && (x ? h >= 1 && h <= 12 : h <= 23);

/** A bare "5" means 5pm and a bare "9" means 9am, unless that has already gone by today. */
function guessHalf(h: number, m: number, after: number, hint: Half) {
  if (h === 0 || h > 12) return h * 60 + m;
  if (hint) return clock(h, m, hint);
  const t = clock(h, m, h >= 7 && h < 12 ? "am" : "pm");
  return t < after && t < 12 * 60 ? t + 12 * 60 : t;
}

export function parseBlock(text: string, today: string, nowMin: number, viewing: string): Parsed {
  let s = ` ${text.replace(/[–—]/g, "-")} `;
  const out: Parsed = { title: "" };
  const take = (re: RegExp, use: (m: RegExpExecArray) => boolean) => {
    const g = new RegExp(re.source, "gi");
    for (let m = g.exec(s); m; m = g.exec(s))
      if (use(m)) {
        s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length);
        return true;
      }
    return false;
  };

  // How often
  const repeats =
    take(/\s(?:every\s?day|daily|each day)(?=\s|,)/, () => ((out.days = []), true)) ||
    take(/\s(?:every weekday|on weekdays|weekdays|mon(?:day)?\s*(?:-|to)\s*fri(?:day)?)(?=\s|,)/, () => ((out.days = [1, 2, 3, 4, 5]), true)) ||
    take(/\s(?:every weekend|on weekends|weekends)(?=\s|,)/, () => ((out.days = [6, 0]), true)) ||
    take(new RegExp(`\\s(?:every|each)\\s+(${DAY}(?:(?:\\s*(?:,|&|and|/)\\s*|\\s+)${DAY})*)(?=\\s|,)`), (m) => {
      out.days = [...new Set((m[1].match(new RegExp(DAY, "gi")) ?? []).map(dayNum))];
      return true;
    }) ||
    take(new RegExp(`\\s(?:on\\s+)?(${DAY_FULL})s(?=\\s|,)`), (m) => ((out.days = [dayNum(m[1])]), true));

  // What time
  let hint: Half;
  if (/\s(?:this |in the |tomorrow )?morning\s/i.test(s)) hint = "am";
  else if (/\s(?:afternoon|evening|night|tonight)\s/i.test(s)) hint = "pm";
  const saysTonight = take(/\stonight(?=\s|,)/, () => true);
  if (saysTonight) out.date = today;

  let bare: { h: number; m: number } | null = null;
  const range = take(new RegExp(`(\\s(?:from|at|@|between)?\\s*)${TIME}\\s*(?:-|to|till|until|and)\\s*${TIME}(?=\\s|,)`), (m) => {
    const [, lead, h1, m1, x1, h2, m2, x2] = m;
    const a = { h: +h1, m: +(m1 ?? 0), x: half(x1) };
    const b = { h: +h2, m: +(m2 ?? 0), x: half(x2) };
    const marked = !!(m1 || x1 || m2 || x2 || lead.trim());
    if (/\band\b/i.test(m[0]) && !/between/i.test(lead)) return false;
    if (!marked && COUNTED.test(s.slice(0, m.index))) return false;
    if (!validTime(a.h, a.m, a.x) || !validTime(b.h, b.m, b.x)) return false;
    let start: number;
    let end: number;
    if (b.x) {
      end = clock(b.h, b.m, b.x);
      if (a.x || a.h > 12) start = clock(a.h, a.m, a.x);
      else {
        start = clock(a.h, a.m, b.x);
        if (start >= end) start = clock(a.h, a.m, b.x === "pm" ? "am" : "pm");
      }
    } else {
      start = a.x ? clock(a.h, a.m, a.x) : m1 && h1.length === 2 && a.h < 12 && !hint ? a.h * 60 + a.m : guessHalf(a.h, a.m, -1, hint);
      if (!a.x && !m1) bare = { h: a.h, m: a.m };
      end = b.h * 60 + b.m;
      while (end <= start && end + 720 <= 1440) end += 720;
    }
    if (end === 0) end = 1440;
    if (end <= start) {
      // "11pm-7am" runs into the next day
      end = (b.x ? clock(b.h, b.m, b.x) : b.h * 60 + b.m) + 1440;
      if (end <= start || end - start > 14 * 60) return false;
      out.overnight = true;
    }
    out.start = start;
    out.mins = end - start;
    return true;
  });

  if (!range) {
    // How long
    take(/\s(?:for\s+)?(\d{1,2})\s*(?:h|hrs?|hours?)\s*(?:and\s*)?(\d{1,2})\s*(?:m|mins?|minutes?)?(?=\s|,)/, (m) => ((out.mins = +m[1] * 60 + +m[2]), true)) ||
      take(/\s(?:for\s+)?(\d{1,2}(?:\.\d+)?)\s*-?\s*(?:h|hrs?|hours?)(?=\s|,)/, (m) => ((out.mins = Math.round(+m[1] * 60)), true)) ||
      take(/\s(?:for\s+)?(\d{1,3})\s*-?\s*(?:m|mins?|minutes?)(?=\s|,)/, (m) => ((out.mins = +m[1]), true)) ||
      take(/\s(?:for\s+)?an hour and a half(?=\s|,)/, () => ((out.mins = 90), true)) ||
      take(/\s(?:for\s+)?half an hour(?=\s|,)/, () => ((out.mins = 30), true)) ||
      take(/\sfor an hour(?=\s|,)/, () => ((out.mins = 60), true));
    if (out.mins !== undefined && (out.mins < 5 || out.mins > 16 * 60)) delete out.mins;

    // Starting when
    take(/\s(?:at\s+|@\s*)?noon(?=\s|,)/, () => ((out.start = 720), true)) ||
      take(/\s(?:at\s+|@\s*|from\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)(?=\s|,)/, (m) => {
        if (!validTime(+m[1], +(m[2] ?? 0), half(m[3]))) return false;
        out.start = clock(+m[1], +(m[2] ?? 0), half(m[3]));
        return true;
      }) ||
      take(/\s(?:at\s+|@\s*|from\s+)?(\d{1,2}):(\d{2})(?=\s|,)/, (m) => {
        if (!validTime(+m[1], +m[2], undefined)) return false;
        // 09:30 and 17:30 are exact; 5:30 is a person talking
        out.start = m[1].length === 2 && +m[1] !== 12 && +m[1] < 10 ? +m[1] * 60 + +m[2] : guessHalf(+m[1], +m[2], -1, hint);
        if (m[1].length === 1) bare = { h: +m[1], m: +m[2] };
        return true;
      }) ||
      take(/\s(?:at|@|from)\s*(\d{1,2})(?=\s|,)/, (m) => {
        if (!validTime(+m[1], 0, undefined)) return false;
        out.start = guessHalf(+m[1], 0, -1, hint);
        bare = { h: +m[1], m: 0 };
        return true;
      });
  }

  // Which day
  if (!repeats && !out.date) {
    const md = (d: string, mon: string) => {
      const mm = MONTHS.indexOf(mon.slice(0, 3).toLowerCase());
      const y = +today.slice(0, 4);
      const key = (yr: number) => `${yr}-${String(mm + 1).padStart(2, "0")}-${d.padStart(2, "0")}`;
      if (+d < 1 || +d > new Date(y, mm + 1, 0).getDate()) return false;
      out.date = key(y) < today ? key(y + 1) : key(y);
      return true;
    };
    const next = (name: string) => {
      const gap = (dayNum(name) - weekdayOf(today) + 7) % 7;
      out.date = addDays(today, gap);
      return true;
    };
    take(/\s(?:day after tomorrow)(?=\s|,)/, () => ((out.date = addDays(today, 2)), true)) ||
      take(/\s(?:tomorrow|tmrw|tmr)(?=\s|,)/, () => ((out.date = addDays(today, 1)), true)) ||
      take(/\stoday(?=\s|,)/, () => ((out.date = today), true)) ||
      take(new RegExp(`\\s(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}(?=\\s|,)`), (m) => md(m[1], m[2])) ||
      take(new RegExp(`\\s(?:on\\s+)?${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?=\\s|,)`), (m) => md(m[2], m[1])) ||
      take(new RegExp(`\\s(?:on|this|next)\\s+(${DAY})(?=\\s|,)`), (m) => next(m[1])) ||
      // a bare "Friday" is a day at the end of the line or beside a time; "Sunday roast" is a title
      take(new RegExp(`\\s(${DAY_FULL})(?=\\s|,)`), (m) => (out.start !== undefined || !s.slice(m.index + m[0].length).trim() ? next(m[1]) : false));
  }
  if (hint) take(/\s(?:in the\s+|this\s+)?(?:morning|afternoon|evening|night)(?=\s*$)/, () => out.start !== undefined || !!out.date);

  // A bare hour that has already gone by today means the later one (a range still running stays put)
  const on = out.date ?? viewing;
  if (bare && !hint && !out.days && on === today && out.start !== undefined && out.start + (range ? out.mins! : 0) < nowMin && out.start < 720 && out.start + 720 + (out.mins ?? 0) <= 1440) out.start += 720;

  out.title = s.replace(/\s+/g, " ").replace(/\s+,/g, ",").replace(/^[\s,\-]+|[\s,\-]+$/g, "").replace(/\s+(?:at|on|from|for|every|@)$/i, "").trim();
  return out;
}

const WORDS: [Category, RegExp][] = [
  ["class", /\b(lecture|class|tutorial|seminar)\s*$/i],
  ["body", /\b(gym|run|running|jog|walk|workout|train(?:ing)?|exercise|swim|yoga|football|cricket|basketball|badminton|tennis|sport|cycl\w*|lift|legs?|push day|pull day|cardio|stretch\w*|physio)\b/i],
  ["mind", /\b(meditat\w*|journal\w*|reflect\w*|breath\w*|pray\w*|therapy|counsell?ing|evening review|rest|nap|unwind)\b/i],
  ["admin", /\b(email\w*|errands?|call|meeting|meet|laundry|clean\w*|shop\w*|groceries|bank|bills?|form|forms|appointment|doctor|dentist|lunch|dinner|breakfast|travel|commute|pack\w*|cook\w*|haircut|correspondence)\b/i],
  ["study", /\b(read\w*|study|studying|revis\w*|brief\w*|essay|assignment|project|moot\w*|exam|test|notes?|research|draft\w*|paper|law|torts?|contracts?|homework|library)\b/i],
];
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The last block made with this title, for its usual length, time and kind. */
export function lastLike(blocks: Block[], title: string) {
  if (!title.trim()) return undefined;
  for (let i = blocks.length - 1; i >= 0; i--) if (same(blocks[i].title, title)) return blocks[i];
  return undefined;
}
export const guessCategory = (title: string): Category => WORDS.find(([, re]) => re.test(title))?.[0] ?? "study";

/** Titles worth offering again, newest first. Classes come from the timetable, so they're left out. */
export function recentTitles(blocks: Block[], n: number) {
  const seen = new Set<string>();
  const out: Block[] = [];
  for (let i = blocks.length - 1; i >= 0 && out.length < n; i--) {
    const b = blocks[i];
    const k = b.title.trim().toLowerCase();
    if (b.src || b.kind === "class" || seen.has(k)) continue;
    seen.add(k);
    out.push(b);
  }
  return out;
}

export interface Span {
  from: number;
  to: number;
}

/** The dates to keep clear: the one date, or a week's worth of a repeating block. */
export const datesFor = (date: string, days?: number[]) =>
  days ? Array.from({ length: 7 }, (_, i) => addDays(date, i)).filter((d) => !days.length || days.includes(weekdayOf(d))) : [date];

export function clashes(blocks: Block[], dates: string[], start: number, end: number) {
  return blocks.filter((b) => toMinutes(b.start) < end && toMinutes(b.end) > start && dates.some((d) => onDate(b, d)));
}

/** Gaps of at least `min` minutes between blocks, on every one of these dates. */
export function freeSpans(blocks: Block[], dates: string[], from: number, to: number, min: number): Span[] {
  const busy = dates
    .flatMap((d) => blocksOn(blocks, d))
    .map((b) => ({ from: toMinutes(b.start), to: toMinutes(b.end) }))
    .sort((a, b) => a.from - b.from);
  const out: Span[] = [];
  let at = from;
  for (const b of busy) {
    if (Math.min(b.from, to) - at >= min) out.push({ from: at, to: Math.min(b.from, to) });
    at = Math.max(at, b.to);
  }
  if (to - at >= min) out.push({ from: at, to });
  return out;
}

/** When each kind of block usually suits, if the title has no history. */
const SUITS: Record<Category, number> = { class: 9 * 60, study: 9 * 60, body: 17 * 60, mind: 21 * 60, admin: 17 * 60 };
const DAWN = 6 * 60;
const DUSK = 23 * 60;

/** A good free start for this block: its usual time, then the hour that suits it, then any gap. */
export function suggestStart(opts: { blocks: Block[]; dates: string[]; mins: number; category: Category; usual?: number; after: number }) {
  const { blocks, dates, mins, category, usual, after } = opts;
  const free = freeSpans(blocks, dates, Math.max(DAWN, after), DUSK, mins);
  if (usual !== undefined && usual >= after && !clashes(blocks, dates, usual, usual + mins).length) return { start: usual, why: "your usual time" };
  const wanted = SUITS[category];
  const later = free.find((f) => f.to - Math.max(f.from, wanted) >= mins);
  if (later) return { start: Math.max(later.from, wanted), why: "free time" };
  if (free.length) return { start: free[0].from, why: "free time" };
  return { start: Math.min(Math.max(after, wanted), DAY_END - mins), why: "" };
}
