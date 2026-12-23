/**
 * DigiCampus (Digiicampus, formerly CollPoll) sync.
 *
 * DigiCampus has no public API and its sign-in is behind a CAPTCHA, so Sepra never logs in.
 * Instead the student keeps a bookmarklet: tapped on their own signed-in portal, it reads the
 * attendance with the portal's own session (same origin, so no CORS and no token ever leaves
 * the page) and opens Sepra with the totals in the URL fragment, which browsers never send to
 * a server. Endpoints follow the open-source fijii SDK and digii-campus-mcp.
 */
import { addDays, type Block } from "@/lib/plan";
import { dayKey, uid } from "@/lib/utils";
import { courseKey, type Baseline } from "@/lib/classes";
import type { Term, TermEvent } from "@/components/command/TermPlanner";
import { layOut, TERM_SYSTEM_DEFAULT, withAuto, type TermSystem } from "@/lib/termSystem";

export type DcStatus = "P" | "A" | "X" | "";
/** [date YYYY-MM-DD, start HH:MM, end HH:MM, status] */
export type DcLesson = [string, string, string, DcStatus];

export interface DcCourse {
  name: string;
  code?: string;
  present: number;
  absent: number;
  components: { type: string; present: number; absent: number }[];
  lessons: DcLesson[];
}
export interface DcData {
  portal: string;
  /** When the sync ran (ISO). */
  at: string;
  term?: { name: string; starts: string; ends: string; classesTill?: string };
  courses: DcCourse[];
}

export const HASH = "#digicampus=";
export const DC_KEY = "lifeos:digicampus";

/* ---------- the bookmarklet (runs on the portal, not in Sepra) ---------- */

const SCRIPT = `(async()=>{const S="__SEPRA__";try{if(!/(^|\\.)digiicampus\\.com$/.test(location.hostname)){alert("Open your DigiCampus portal, sign in, then tap this bookmark there.");return}
let k="";const m=document.cookie.match(/(?:^|; )user=([^;]+)/);if(m)k=decodeURIComponent(m[1]);if(!k)try{k=JSON.parse(localStorage.getItem("userInfo")||"{}").token||""}catch(e){}
if(!k){alert("Sign in to DigiCampus first, then tap this again.");return}
const p=JSON.parse(decodeURIComponent(escape(atob(k.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")))));
const g=async u=>{const r=await fetch(u,{headers:{"Auth-Token":k,Accept:"application/json"}});if(r.status==401||r.status==403)throw new Error("DigiCampus says you're signed out. Sign in again, then tap this.");if(!r.ok)throw new Error("DigiCampus answered "+r.status+".");return r.json()};
const me=(await g("/rest/service/authenticationDetails")).res.user;
const ts=(await g("/api/terms/programmeBatchTerms?batch="+me.batchYear+"&programme="+me.programmeId)).terms||[];
const t=ts.find(x=>x.active)||ts.find(x=>!x.past&&!x.future)||ts[0];if(!t)throw new Error("No current term found.");
const a=await g("/api/attendance/student/"+p.ukid+"/term/"+t.id);
const st=r=>r.doNotConsiderForAttendance?"X":r.present?"P":(r.status||r.finalStatus||r.statusId)?"A":"";
const c=(a.courseAttendance||[]).map(c=>({n:c.courseName,c:c.courseCode,p:c.totalPresent,a:c.totalAbsent,k:(c.components||[]).map(x=>({t:x.courseComponentTypeName,p:x.totalPresent,a:x.totalAbsent,l:(x.attendance||[]).map(r=>[r.lessonStartTime,r.lessonEndTime,st(r)])}))}));
const d={v:1,o:location.origin,at:new Date().toISOString(),t:{n:t.name,s:t.starts,e:t.ends,c:t.classesTill},c};
const s=btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");
const u=S+"${HASH}"+s;if(!window.open(u,"_blank"))location.href=u}catch(e){alert("Sepra couldn't read DigiCampus. "+(e&&e.message||e))}})()`;

/** The javascript: URL to save as a bookmark. `home` is Sepra's own address. */
export const bookmarklet = (home: string) => "javascript:" + encodeURIComponent(SCRIPT.replace(/\n/g, "").replace("__SEPRA__", home));

/* ---------- reading what the bookmarklet sends ---------- */

const pad = (n: number) => String(n).padStart(2, "0");
/** Portal times are naive wall-clock strings ("2026-08-19 08:10:00"); sometimes epoch ms. */
function split(v: unknown): [string, string] | null {
  if (typeof v === "number" && Number.isFinite(v)) {
    const d = new Date(v);
    return [`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`];
  }
  const m = String(v ?? "").match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
  return m ? [m[1], m[2] ? `${pad(Number(m[2]))}:${m[3]}` : ""] : null;
}
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);

/** Decode and check the fragment. Returns null if it isn't a DigiCampus sync. */
export function decodeSync(fragment: string): DcData | null {
  try {
    const b64 = fragment.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(escape(atob(b64 + "===".slice((b64.length + 3) % 4))));
    const raw = JSON.parse(json) as Record<string, unknown>;
    if (raw.v !== 1 || !Array.isArray(raw.c)) return null;
    const portal = String(raw.o ?? "");
    if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.digiicampus\.com$/i.test(portal)) return null;
    const t = raw.t as Record<string, unknown> | undefined;
    const courses: DcCourse[] = (raw.c as Record<string, unknown>[]).slice(0, 60).flatMap((c) => {
      const name = String(c.n ?? "").trim().slice(0, 120);
      if (!name) return [];
      const comps = Array.isArray(c.k) ? (c.k as Record<string, unknown>[]) : [];
      const lessons: DcLesson[] = [];
      for (const k of comps)
        for (const l of Array.isArray(k.l) ? (k.l as unknown[][]).slice(0, 400) : []) {
          const s = split(l[0]);
          const e = split(l[1]);
          const st = ["P", "A", "X"].includes(String(l[2])) ? (l[2] as DcStatus) : "";
          if (s && s[1]) lessons.push([s[0], s[1], e?.[1] || s[1], st]);
        }
      lessons.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
      return [
        {
          name,
          ...(c.c ? { code: String(c.c).slice(0, 30) } : {}),
          present: num(c.p),
          absent: num(c.a),
          components: comps.map((k) => ({ type: String(k.t ?? "").slice(0, 40), present: num(k.p), absent: num(k.a) })),
          lessons,
        },
      ];
    });
    const day = (v: unknown) => split(v)?.[0] ?? "";
    return {
      portal,
      at: typeof raw.at === "string" && !isNaN(Date.parse(raw.at)) ? raw.at : new Date().toISOString(),
      ...(t ? { term: { name: String(t.n ?? "").slice(0, 80), starts: day(t.s), ends: day(t.e), ...(day(t.c) ? { classesTill: day(t.c) } : {}) } } : {}),
      courses,
    };
  } catch {
    return null;
  }
}

/**
 * Run once on page load: if Sepra was opened by the bookmarklet, store the sync and move on
 * to the Attendance page. Clears the fragment straight away so it isn't kept in history.
 */
export function catchSync() {
  if (typeof window === "undefined") return;
  if (!window.location.hash.startsWith(HASH)) {
    // A sync from before this version (or from another device): make sure the term follows it
    try {
      const raw = localStorage.getItem(DC_KEY);
      const dc = raw ? (JSON.parse(raw) as DcData) : null;
      const term = JSON.parse(localStorage.getItem("lifeos:term") ?? "null") as Term | null;
      // Once per device take the term from DigiCampus; after that only refresh a term it set,
      // so a term edited by hand in the Term planner stays until the next bookmark sync.
      const first = !localStorage.getItem("lifeos-dc:term-v1");
      if (dc && (first || (term?.src === "digicampus" && term.classesEnd !== classesEnd(dc)))) applyTrimester(dc);
      if (dc) localStorage.setItem("lifeos-dc:term-v1", "1");
    } catch {}
    return;
  }
  const data = decodeSync(window.location.hash.slice(HASH.length));
  history.replaceState(null, "", window.location.pathname + window.location.search + "#studies-attendance");
  if (data) {
    try {
      const raw = JSON.stringify(data);
      localStorage.setItem(DC_KEY, raw);
      window.dispatchEvent(new CustomEvent("lifeos-storage", { detail: { key: DC_KEY, raw } }));
      sessionStorage.setItem("lifeos-dc-fresh", "1");
      applyTrimester(data);
    } catch {}
  }
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/* ---------- the trimester ---------- */

/** Last day of classes: DigiCampus's "classes till" date, else its last scheduled lesson. */
export function classesEnd(dc: DcData): string {
  if (dc.term?.classesTill) return dc.term.classesTill;
  let last = "";
  for (const c of dc.courses) for (const [d, , , st] of c.lessons) if (st !== "X" && d > last) last = d;
  return last;
}

function put(key: string, value: unknown) {
  const raw = JSON.stringify(value);
  localStorage.setItem(key, raw);
  window.dispatchEvent(new CustomEvent("lifeos-storage", { detail: { key, raw } }));
}
function get<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Set the site's term from DigiCampus: it starts when DigiCampus says, classes stop at the last
 * scheduled class, and the student's term pattern adds the exams (where the term ends), the
 * break and any repeat exams.
 */
export function applyTrimester(dc: DcData) {
  const t = dc.term;
  const last = classesEnd(dc);
  if (!t?.starts || !last) return;
  const sys = get<TermSystem>("lifeos:term-system", TERM_SYSTEM_DEFAULT);
  const current = get<Term | null>("lifeos:term", null);
  const name = t.name && !/^\d+$/.test(t.name) ? t.name : current?.name || sys.unit;
  const { term, events } = layOut({ name, start: t.starts, classesEnd: last, endCap: t.ends || undefined }, sys);
  const next: Term = { ...term, src: "digicampus" };
  if (JSON.stringify(current) !== JSON.stringify(next)) put("lifeos:term", next);
  const old = get<TermEvent[]>("lifeos:term-events", []);
  const merged = withAuto(old, events);
  if (JSON.stringify(old) !== JSON.stringify(merged)) put("lifeos:term-events", merged);
}

/* ---------- using the data ---------- */

/** DigiCampus totals as attendance baselines, counted up to the sync date. */
export function dcBaselines(dc: DcData | null): Record<string, Baseline> {
  const out: Record<string, Baseline> = {};
  if (!dc) return out;
  // The sync day in local time: classes on it are already in DigiCampus's totals
  const asOf = dayKey(new Date(dc.at));
  for (const c of dc.courses) out[courseKey(c.name)] = { name: c.name, held: c.present + c.absent, attended: c.present, asOf };
  return out;
}

/** The days attendance is counted over: from the term's start to its last class, not the exams after. */
export function attendanceSpan(term: Term | null, dc: DcData | null, today: string) {
  const from = term?.start && term.start <= today ? term.start : dc?.term?.starts && dc.term.starts <= today ? dc.term.starts : today ? addDays(today, -56) : "";
  return { from, termEnd: term?.classesEnd || term?.end || dc?.term?.ends || undefined };
}

/** course key → DigiCampus's register for it, oldest first. */
export function dcRegister(dc: DcData | null) {
  const out = new Map<string, { date: string; start: string; end: string; mark: "present" | "absent" | "cancelled" | null }[]>();
  const map = { P: "present", A: "absent", X: "cancelled", "": null } as const;
  for (const c of dc?.courses ?? []) out.set(courseKey(c.name), c.lessons.map(([date, start, end, st]) => ({ date, start, end, mark: map[st] })));
  return out;
}

/** "course|date" → statuses DigiCampus recorded for that course on that day. */
export function dcMarks(dc: DcData | null) {
  const out = new Map<string, DcStatus[]>();
  for (const c of dc?.courses ?? [])
    for (const [d, , , s] of c.lessons) {
      const k = `${courseKey(c.name)}|${d}`;
      out.set(k, [...(out.get(k) ?? []), s]);
    }
  return out;
}

/**
 * The weekly timetable DigiCampus implies: every weekday and time a course met in the five
 * weeks before the sync. Slots seen only once are kept only if the course has little history.
 */
export function dcTimetable(dc: DcData): Block[] {
  const end = dayKey(new Date(dc.at));
  const from = addDays(end, -35);
  const blocks: Block[] = [];
  for (const c of dc.courses) {
    const recent = c.lessons.filter(([d, , , s]) => d >= from && d <= end && s !== "X");
    const slots = new Map<string, { days: Set<number>; n: number }>();
    for (const [d, s, e] of recent) {
      if (e <= s) continue;
      const k = `${s}-${e}`;
      const slot = slots.get(k) ?? { days: new Set<number>(), n: 0 };
      slot.days.add(new Date(d + "T12:00").getDay());
      slot.n++;
      slots.set(k, slot);
    }
    const few = recent.length < 4;
    for (const [k, v] of slots) {
      if (v.n < 2 && !few) continue;
      const [start, finish] = k.split("-");
      blocks.push({ id: uid(), start, end: finish, title: c.name, category: "study", days: [...v.days].sort(), src: "digicampus", kind: "class" });
    }
  }
  return blocks;
}
