"use client";

import { DAY_SHORT, prettyDate, WEEK_ORDER } from "@/lib/plan";
import { courseKey, exact, spare, type CourseStats } from "@/lib/classes";
import { cn, formatTime12, toMinutes } from "@/lib/utils";
import type { useClassData } from "./useClassData";

type Data = ReturnType<typeof useClassData>;
type Entry = CourseStats["history"][number];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : w.endsWith("s") ? "es" : "s"}`;
const COUNTS = (m: Entry["mark"]) => m === "present" || m === "absent";
const SHORT = { present: "P", absent: "A", cancelled: "X" } as const;
const LABEL = { present: "Present", absent: "Absent", cancelled: "Not counted" } as const;

/** Tap a course: exact counts, what-ifs, the term outlook, weekdays, streaks and the register. */
export function CourseDetail({ s, data }: { s: CourseStats; data: Data }) {
  const t = data.cfg.target / 100;
  const reg = s.history;
  const counted = reg.filter((e) => COUNTS(e.mark));
  const absent = s.held - s.attended;

  // Hours and what's still to come, from DigiCampus's lesson list (it lists scheduled lessons ahead too)
  const now = data.now;
  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : 0;
  // Every class counts as one block of the length set in Studies › Settings (1 hour unless changed)
  const block = Math.round((data.cfg.classHours || 1) * 60);
  const mins = (_e: Entry) => block;
  const hrs = (m: number) => {
    const h = m / 60;
    return `${Number.isInteger(h) ? h : h.toFixed(1)} h`;
  };
  const isUpcoming = (e: Entry) => !e.mark && (e.date > data.today || (e.date === data.today && toMinutes(e.start) > nowMin));
  const scheduled = reg.filter((e) => e.mark === "present" || e.mark === "absent" || isUpcoming(e));
  const upcoming = reg.filter(isUpcoming);
  const attMins = reg.filter((e) => e.mark === "present").reduce((a, e) => a + mins(e), 0);
  const upMins = upcoming.reduce((a, e) => a + mins(e), 0);
  const absMins = reg.filter((e) => e.mark === "absent").reduce((a, e) => a + mins(e), 0);
  // Total = attended + absent + yet to attend
  const schedMins = attMins + absMins + upMins;
  // Prefer DigiCampus's own upcoming lessons; fall back to the timetable until term end
  const left = upcoming.length ? upcoming.length : (s.remaining ?? 0);
  const leftUntil = upcoming.length ? upcoming[upcoming.length - 1].date : data.termEnd;
  const mustOfLeft = Math.max(0, Math.ceil(t * (s.held + left) - s.attended - 1e-9));
  const after = (attend: number, miss: number) => (s.held + attend + miss ? ((s.attended + attend) / (s.held + attend + miss)) * 100 : null);

  // Streaks over the marked register
  let cur = 0;
  let best = 0;
  let run = 0;
  for (const e of counted) {
    run = e.mark === "present" ? run + 1 : 0;
    best = Math.max(best, run);
  }
  for (let i = counted.length - 1; i >= 0 && counted[i].mark === "present"; i--) cur++;
  const lastMiss = [...counted].reverse().find((e) => e.mark === "absent");

  // Weekday breakdown from DigiCampus's register
  const days = WEEK_ORDER.map((d) => {
    const list = counted.filter((e) => new Date(e.date + "T12:00").getDay() === d);
    const att = list.filter((e) => e.mark === "present").length;
    return { d, held: list.length, att, pct: list.length ? (att / list.length) * 100 : null };
  }).filter((x) => x.held);

  // Term outlook
  const R = s.remaining;
  const mustAttend = R !== null ? Math.max(0, Math.ceil(t * (s.held + R) - s.attended - 1e-9)) : null;
  const worst = R !== null && s.held + R > 0 ? (s.attended / (s.held + R)) * 100 : null;

  const dcCourse = data.dc?.courses.find((c) => courseKey(c.name) === s.key);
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
            ["Total hours", schedMins ? hrs(schedMins) : "—"],
            ["Classes left", left],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt className="font-sans text-[11.5px] font-semibold text-parchment-muted">{k}</dt>
            <dd className="font-display text-[20px] font-extrabold tabular-nums leading-tight">{v}</dd>
          </div>
        ))}
      </dl>
      {(schedMins > 0 || left > 0) && (
        <p className="font-sans text-[13.5px] leading-relaxed">
          {schedMins > 0 && (
            <>
              <b className="tabular-nums">{hrs(schedMins)}</b> in total this term ({scheduled.length} classes on DigiCampus): <b className="tabular-nums">{hrs(attMins)}</b> attended, <b className="tabular-nums">{hrs(absMins)}</b> absent, <b className="tabular-nums">{hrs(upMins)}</b> yet to attend.{" "}
            </>
          )}
          {left > 0 && (
            <>
              <b className="tabular-nums">{left}</b> {left === 1 ? "class" : "classes"} left to attend{leftUntil ? ` up to ${prettyDate(leftUntil, { weekday: "short", day: "numeric", month: "short" })}` : ""}
              {upcoming.length ? " on DigiCampus" : " on your timetable"}.{" "}
              {mustOfLeft > left ? (
                <span className="font-semibold text-gold">Even all {left} won&apos;t reach {data.cfg.target}%.</span>
              ) : (
                <>
                  Attend at least <b>{mustOfLeft}</b> of them to be at {data.cfg.target}% or above after the last one{left - mustOfLeft > 0 ? ` (you can miss ${left - mustOfLeft})` : ""}.
                </>
              )}
            </>
          )}
        </p>
      )}
      {s.baseline ? (
        <p className="text-[12px] text-parchment-muted">
          Exactly as DigiCampus had it on {prettyDate(s.baseline.asOf, { weekday: "short", day: "numeric", month: "short" })}.
          {s.sinceSync ? ` ${plural(s.sinceSync, "class")} on your timetable since then ${s.sinceSync === 1 ? "isn't" : "aren't"} in these numbers until you sync again.` : ""}
        </p>
      ) : (
        <p className="text-[12px] text-parchment-muted">DigiCampus hasn&apos;t sent anything for this course yet. Check the name matches DigiCampus, or sync again.</p>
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
          <p className="mb-1.5 font-sans text-[13px] font-bold">Rest of the term (from your timetable)</p>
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
                title={`${prettyDate(e.date, { weekday: "short", day: "numeric", month: "short" })}, ${formatTime12(e.start)}: ${e.mark ? LABEL[e.mark] : isUpcoming(e) ? "Scheduled" : "Not marked yet"}`}
                className={cn(
                  "flex h-6 w-6 items-center justify-center border font-sans text-[10.5px] font-bold",
                  e.mark === "absent" ? "border-oxblood-500 bg-oxblood-500 text-obsidian-950" : e.mark === "present" ? "border-parchment bg-parchment text-obsidian" : "border-dashed border-parchment/40 text-parchment-muted",
                )}
              >
                {e.mark ? SHORT[e.mark] : isUpcoming(e) ? "·" : "?"}
              </span>
              <span className="mt-0.5 font-sans text-[9.5px] tabular-nums text-parchment-muted">{Number(e.date.slice(8))}/{Number(e.date.slice(5, 7))}</span>
              </li>
            ))}
          </ol>
          <p className="mt-1 text-[11.5px] text-parchment-muted">From DigiCampus, oldest to newest, with the date under each. P present, A absent, X not counted, ? not marked yet, · scheduled.</p>
        </div>
      )}
    </div>
  );
}
