"use client";

import { DAY_SHORT, prettyDate, WEEK_ORDER } from "@/lib/plan";
import { exact, MARKS, spare, type CourseStats, type Mark } from "@/lib/classes";
import { cn, formatTime12 } from "@/lib/utils";
import type { useClassData } from "./useClassData";

type Data = ReturnType<typeof useClassData>;
type Entry = { date: string; start: string; mark: Mark | null; src: "sepra" | "digicampus" };

const DC_TO_MARK = { P: "present", A: "absent", X: "cancelled", "": null } as const;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : w.endsWith("s") ? "es" : "s"}`;

/** One course's register: DigiCampus lessons up to the sync, Sepra's marks after it. */
function register(s: CourseStats, data: Data): Entry[] {
  const dc = data.dc?.courses.find((c) => c.name.trim().toLowerCase().replace(/\s+/g, " ") === s.key);
  const cut = dc && s.baseline ? s.baseline.asOf : "";
  const fromDc: Entry[] = dc ? dc.lessons.filter(([d]) => d <= cut).map(([date, start, , st]) => ({ date, start, mark: DC_TO_MARK[st], src: "digicampus" })) : [];
  const fromSepra: Entry[] = s.history.filter((h) => !cut || h.date > cut).map((h) => ({ ...h, src: "sepra" }));
  return [...fromDc, ...fromSepra].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

/** Tap a course: exact counts, what-ifs, the term outlook, weekdays, streaks and the register. */
export function CourseDetail({ s, data }: { s: CourseStats; data: Data }) {
  const t = data.cfg.target / 100;
  const reg = register(s, data);
  const counted = reg.filter((e) => e.mark && MARKS[e.mark].counts);
  const absent = s.held - s.attended;
  const after = (attend: number, miss: number) => (s.held + attend + miss ? ((s.attended + attend) / (s.held + attend + miss)) * 100 : null);

  // Streaks over the marked register
  let cur = 0;
  let best = 0;
  let run = 0;
  for (const e of counted) {
    run = MARKS[e.mark!].attended ? run + 1 : 0;
    best = Math.max(best, run);
  }
  for (let i = counted.length - 1; i >= 0 && MARKS[counted[i].mark!].attended; i--) cur++;
  const lastMiss = [...counted].reverse().find((e) => !MARKS[e.mark!].attended);

  // Weekday breakdown from the full register (DigiCampus + Sepra)
  const days = WEEK_ORDER.map((d) => {
    const list = counted.filter((e) => new Date(e.date + "T12:00").getDay() === d);
    const att = list.filter((e) => MARKS[e.mark!].attended).length;
    return { d, held: list.length, att, pct: list.length ? (att / list.length) * 100 : null };
  }).filter((x) => x.held);

  // Term outlook
  const R = s.remaining;
  const mustAttend = R !== null ? Math.max(0, Math.ceil(t * (s.held + R) - s.attended - 1e-9)) : null;
  const worst = R !== null && s.held + R > 0 ? (s.attended / (s.held + R)) * 100 : null;

  const dcCourse = data.dc?.courses.find((c) => c.name.trim().toLowerCase().replace(/\s+/g, " ") === s.key);
  const recent = reg.slice(-40);

  return (
    <div className="mt-3 space-y-5 border-l-2 border-parchment pl-4">
      {/* exact counts */}
      <dl className="grid grid-cols-3 gap-x-4 gap-y-2 sm:grid-cols-6">
        {(
          [
            ["Attendance", exact(s.pct)],
            ["Attended", s.attended],
            ["Absent", absent],
            ["Held", s.held],
            ["Late", s.late],
            ["Cancelled", s.cancelled],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt className="font-sans text-[11.5px] font-semibold text-parchment-muted">{k}</dt>
            <dd className="font-display text-[20px] font-extrabold tabular-nums leading-tight">{v}</dd>
          </div>
        ))}
      </dl>
      {s.baseline && (
        <p className="text-[12px] text-parchment-muted">
          {s.baseline.held} held and {s.baseline.attended} attended up to {prettyDate(s.baseline.asOf)} come from {data.dc && dcCourse ? "DigiCampus" : "the totals you entered"}
          {s.held - s.baseline.held > 0 ? `; ${s.held - s.baseline.held} since then from your marks in Sepra` : ""}.
          {s.unmarked ? ` ${plural(s.unmarked, "class")} after that ${s.unmarked === 1 ? "isn't" : "aren't"} marked yet, so ${s.unmarked === 1 ? "it isn't" : "they aren't"} counted.` : ""}
        </p>
      )}

      {/* what-ifs */}
      {s.held > 0 && (
        <div>
          <p className="mb-1.5 font-sans text-[13px] font-bold">What the next classes do</p>
          <ul className="grid gap-x-6 gap-y-1 font-sans text-[13.5px] sm:grid-cols-2">
            <li>
              Attend the next one: <b className="tabular-nums">{exact(after(1, 0))}</b>
            </li>
            <li>
              Miss the next one: <b className="tabular-nums">{exact(after(0, 1))}</b>
            </li>
            <li>
              Attend the next 5: <b className="tabular-nums">{exact(after(5, 0))}</b>
            </li>
            <li>
              Miss the next 2: <b className="tabular-nums">{exact(after(0, 2))}</b>
            </li>
          </ul>
          <p className="mt-2 font-display text-[16px] leading-snug">
            {s.pct !== null && s.pct >= data.cfg.target
              ? s.canMiss > 0
                ? `You can miss ${plural(s.canMiss, "more class")} in a row and still be at ${exact(after(0, s.canMiss))}. One more after that drops you to ${exact(after(0, s.canMiss + 1))}.`
                : `You're right at the line: missing the next class takes you to ${exact(after(0, 1))}.`
              : s.needed === Infinity
                ? `You can't get back to ${data.cfg.target}% from here.`
                : `Attend the next ${plural(s.needed, "class")} in a row to reach ${exact(after(s.needed, 0))}. After that you'd be able to miss ${spare(s.held + s.needed, s.attended + s.needed, t)}.`}
          </p>
        </div>
      )}

      {/* term outlook */}
      {R !== null && (
        <div>
          <p className="mb-1.5 font-sans text-[13px] font-bold">Rest of the term</p>
          <p className="font-sans text-[13.5px] leading-relaxed">
            {plural(R, "class")} left{data.termEnd ? ` until ${prettyDate(data.termEnd)}` : ""}. Attend all: <b className="tabular-nums">{exact(s.best)}</b>. Miss all: <b className="tabular-nums">{exact(worst)}</b>.{" "}
            {mustAttend !== null &&
              (mustAttend > R ? (
                <span className="font-semibold text-gold">Even all {R} won&apos;t reach {data.cfg.target}%.</span>
              ) : (
                <>
                  To finish at {data.cfg.target}% or above, attend at least <b>{mustAttend}</b> of the {R}
                  {R - mustAttend > 0 ? ` (you can skip ${R - mustAttend})` : ""}.
                </>
              ))}
          </p>
          {s.held > 0 && s.pct !== null && s.pct < data.cfg.target && s.needed !== Infinity && R !== null && s.needed > R && (
            <p className="mt-1 text-[12.5px] text-gold">You need {s.needed} in a row but only {R} remain this term.</p>
          )}
        </div>
      )}

      {/* streaks and weekdays */}
      {counted.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 font-sans text-[13px] font-bold">Streaks</p>
            <ul className="space-y-0.5 font-sans text-[13.5px]">
              <li>
                Current run attended: <b className="tabular-nums">{cur}</b>
              </li>
              <li>
                Longest run attended: <b className="tabular-nums">{best}</b>
              </li>
              <li>{lastMiss ? <>Last missed: <b>{prettyDate(lastMiss.date, { weekday: "short", day: "numeric", month: "short" })}</b></> : "No absences on record"}</li>
            </ul>
          </div>
          <div>
            <p className="mb-1.5 font-sans text-[13px] font-bold">By weekday</p>
            <ul className="space-y-1">
              {days.map((x) => (
                <li key={x.d} className="grid grid-cols-[34px_1fr_auto] items-center gap-2 font-sans text-[12.5px]">
                  <span className="font-semibold">{DAY_SHORT[x.d]}</span>
                  <span className="relative h-2 border border-parchment/60">
                    <span className={cn("absolute inset-y-0 left-0", (x.pct ?? 0) < data.cfg.target ? "bg-gold" : "bg-parchment")} style={{ width: `${x.pct ?? 0}%` }} />
                  </span>
                  <span className="tabular-nums text-parchment-dim">
                    {x.att}/{x.held} · {exact(x.pct)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* DigiCampus components */}
      {dcCourse && dcCourse.components.length > 1 && (
        <div>
          <p className="mb-1.5 font-sans text-[13px] font-bold">On DigiCampus</p>
          <ul className="space-y-0.5 font-sans text-[13.5px]">
            {dcCourse.components.map((c, i) => (
              <li key={i}>
                {c.type || "Class"}: {c.present}/{c.present + c.absent} · <b className="tabular-nums">{exact(c.present + c.absent ? (c.present / (c.present + c.absent)) * 100 : null)}</b>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* the register */}
      {recent.length > 0 && (
        <div>
          <p className="mb-1.5 font-sans text-[13px] font-bold">
            Register{reg.length > recent.length ? `, last ${recent.length}` : ""}
          </p>
          <ol className="flex flex-wrap gap-1">
            {recent.map((e) => (
              <li key={e.date + e.start} className="flex flex-col items-center">
              <span
                title={`${prettyDate(e.date, { weekday: "short", day: "numeric", month: "short" })}, ${formatTime12(e.start)}: ${e.mark ? MARKS[e.mark].label : "Not marked"}${e.src === "digicampus" ? " (DigiCampus)" : ""}`}
                className={cn(
                  "flex h-6 w-6 items-center justify-center border font-sans text-[10.5px] font-bold",
                  e.mark === "absent" ? "border-oxblood-500 bg-oxblood-500 text-obsidian-950" : e.mark === "present" || e.mark === "late" ? "border-parchment bg-parchment text-obsidian" : "border-dashed border-parchment/40 text-parchment-muted",
                )}
              >
                {e.mark ? MARKS[e.mark].short : "?"}
              </span>
              <span className="mt-0.5 font-sans text-[9.5px] tabular-nums text-parchment-muted">{Number(e.date.slice(8))}/{Number(e.date.slice(5, 7))}</span>
              </li>
            ))}
          </ol>
          <p className="mt-1 text-[11.5px] text-parchment-muted">Oldest to newest, with the date under each. P present, L late, A absent, C cancelled, ? not marked.</p>
        </div>
      )}
    </div>
  );
}
