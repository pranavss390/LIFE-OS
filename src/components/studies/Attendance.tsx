"use client";

import { Check, Lightbulb, Link2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { blocksOn, DAY_LONG, prettyDate } from "@/lib/plan";
import { begun, courseKey, exact, sittingKey, type CourseStats } from "@/lib/classes";
import { CourseDetail } from "./CourseDetail";
import { cn, formatTime12 } from "@/lib/utils";
import { useClassData } from "./useClassData";

type Data = ReturnType<typeof useClassData>;
const pct = (n: number) => exact(n);

/** Attendance: today's register, every course against the requirement, insights, and DigiCampus. */
export function Attendance() {
  const data = useClassData();
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("lifeos-dc-fresh")) {
        sessionStorage.removeItem("lifeos-dc-fresh");
        setFresh(true);
      }
    } catch {}
  }, []);
  return (
    <div className="space-y-16">
      {fresh && data.dc && (
        <p className="flex items-center gap-2 font-sans text-[15px] font-semibold">
          <Check size={15} /> Synced {data.dc.courses.length} course{data.dc.courses.length === 1 ? "" : "s"} from DigiCampus.
        </p>
      )}
      <Courses data={data} />
      <div className="grid items-start gap-x-16 gap-y-12 lg:grid-cols-2">
        <Today data={data} />
        <Insights data={data} />
      </div>
      <DcStatus data={data} />
    </div>
  );
}

/* ---------- each course against the requirement ---------- */

function verdict(s: CourseStats, target: number) {
  if (s.pct === null) return { text: "Nothing counted yet", warn: false };
  if (s.pct >= target) return { text: s.canMiss > 0 ? `Can miss ${s.canMiss} and stay above ${target}%` : "Don't miss the next one", warn: s.canMiss === 0 };
  if (s.needed === Infinity) return { text: `Can't reach ${target}%`, warn: true };
  return { text: `Attend the next ${s.needed} in a row to reach ${target}%`, warn: true };
}

/** One block for every class of the term: attended, missed, needed to get back over the line, still to come. */
function Blocks({ s, warn }: { s: CourseStats; warn: boolean }) {
  const marks = s.history.filter((h) => h.mark === "present" || h.mark === "absent").map((h) => h.mark === "present");
  // Without the lesson-by-lesson register only the totals are known, so the missed ones sit at the end
  const sat = marks.length === s.held ? marks : Array.from({ length: s.held }, (_, i) => i < s.attended);
  const need = Number.isFinite(s.needed) ? s.needed : 0;
  const ahead = Math.max(s.remaining ?? 0, need);
  const cell = "min-w-0 flex-1";
  return (
    <div className={cn("flex", sat.length + ahead > 60 ? "gap-px" : "gap-[2px] sm:gap-[3px]", warn ? "h-14 md:h-16" : "h-9 md:h-10")} aria-hidden>
      {sat.map((p, i) => (
        <span key={i} className={cn(cell, p ? (warn ? "bg-gold" : "bg-parchment") : warn ? "border-2 border-gold" : "border-2 border-parchment-muted")} />
      ))}
      {Array.from({ length: ahead }, (_, i) => (
        <span key={`a${i}`} className={cn(cell, i < need ? "hatch" : "bg-obsidian-600/70")} />
      ))}
    </div>
  );
}

function Courses({ data }: { data: Data }) {
  const { stats, cfg } = data;
  const [open, setOpen] = useState<string | null>(null);
  const list = [...stats].sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
  if (!list.length)
    return (
      <Empty art="day" title="No courses yet." action={{ label: "Add your classes", href: "#studies-classes" }}>
        Add your weekly classes, or sync from DigiCampus. Set that up in Settings.
      </Empty>
    );
  return (
    <section aria-label={`Every course against ${cfg.target}%`}>
      <ul className="space-y-7 md:space-y-6">
        {list.map((s) => {
          const v = verdict(s, cfg.target);
          const low = s.pct !== null && s.pct < cfg.target;
          const isOpen = open === s.key;
          return (
            <li key={s.key}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : s.key)}
                className="group grid w-full grid-cols-[1fr_auto] items-end gap-x-6 gap-y-2.5 text-left md:grid-cols-[250px_1fr_132px] md:items-center"
              >
                <span className="min-w-0">
                  <span className={cn("block text-[21px] leading-tight group-hover:text-gold md:text-[23px]", low && "font-semibold")}>{s.name}</span>
                  <span className={cn("mt-1 block font-sans text-[14px] leading-snug", v.warn ? "font-semibold text-gold" : "text-parchment-dim")}>{v.text}</span>
                </span>
                <span className={cn("text-right font-headline leading-none md:order-3", low ? "text-[44px] text-gold md:text-[52px]" : "text-[34px] md:text-[40px]")}>{s.pct === null ? "None" : `${s.pct.toFixed(1)}%`}</span>
                {s.held > 0 && (
                  <span className="col-span-2 block md:order-2 md:col-span-1">
                    <Blocks s={s} warn={low} />
                  </span>
                )}
              </button>
              {isOpen && <CourseDetail s={s} data={data} />}
            </li>
          );
        })}
      </ul>
      <p className="mt-6 max-w-[62em] font-sans text-[14px] leading-relaxed text-parchment-dim">
        Each block is one class: solid attended, outlined missed{list.some((s) => s.needed > 0 && Number.isFinite(s.needed)) ? `, striped the ones you need to get back to ${cfg.target}%` : ""}, pale still to come. Select a course for its register and what happens if you miss the next one. Required attendance is {cfg.target}%.{" "}
        <a href="#studies-settings" className="font-semibold text-parchment underline underline-offset-4 hover:text-gold">
          Change it
        </a>
      </p>
    </section>
  );
}

/* ---------- today, as DigiCampus has it ---------- */

function Today({ data }: { data: Data }) {
  const { classes, marks, now, today } = data;
  if (!now) return null;
  const list = blocksOn(classes, today);
  const label = { P: "Present", A: "Absent", X: "Not counted" } as const;
  return (
    <Panel title="Today" eyebrow={prettyDate(today, { weekday: "long", day: "numeric", month: "long" })} icon={Check}>
      {!list.length ? (
        <p className="font-display text-parchment-muted">No classes today.</p>
      ) : (
        <ul className="space-y-2">
          {list.map((b) => {
            const started = begun({ block: b, date: today, key: sittingKey(b.id, today) }, now);
            const st = (marks.get(`${courseKey(b.title)}|${today}`) ?? []).filter(Boolean) as ("P" | "A" | "X")[];
            return (
              <li key={b.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate font-display text-[16px] font-bold">{b.title}</span>
                  <span className="font-sans block text-[13px] tabular-nums text-parchment-muted">{formatTime12(b.start)}</span>
                </span>
                <span className={cn("shrink-0 font-sans text-[13px] font-semibold", st.includes("A") ? "text-gold" : st.length ? "" : "text-parchment-muted")}>
                  {st.length ? st.map((x) => label[x]).join(", ") : started ? "Not synced yet" : "Later today"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="font-sans mt-3 text-[13px] text-parchment-muted">Attendance is taken from DigiCampus. Tap &ldquo;Sync to Sepra&rdquo; after class to update it.</p>
    </Panel>
  );
}

/* ---------- patterns worth knowing ---------- */

function Insights({ data }: { data: Data }) {
  const { stats, cfg, dc, now } = data;
  const notes: string[] = [];
  const counted = stats.filter((s) => s.held > 0);
  const byDay = [0, 1, 2, 3, 4, 5, 6].map((d) => stats.reduce((a, s) => a + s.history.filter((h) => h.mark === "absent" && new Date(h.date + "T12:00").getDay() === d).length, 0));
  const worstDay = byDay.indexOf(Math.max(...byDay));
  if (byDay[worstDay] >= 2) notes.push(`You miss the most classes on ${DAY_LONG[worstDay]}s (${byDay[worstDay]} absences on DigiCampus this term). Worth a look at what's in the way that day.`);
  const safe = counted.filter((s) => (s.pct ?? 0) >= cfg.target && s.canMiss >= 3).sort((a, b) => b.canMiss - a.canMiss)[0];
  if (safe) notes.push(`${safe.name} has the most room: ${safe.canMiss} classes to spare.`);
  const doomed = counted.find((s) => s.best !== null && s.best < cfg.target);
  if (doomed) notes.push(`Even attending every remaining ${doomed.name} class, you'd finish at ${pct(doomed.best!)}. Ask about condonation or medical leave early.`);
  const since = stats.filter((s) => s.baseline).reduce((a, s) => a + s.sinceSync, 0);
  if (since) notes.push(`${since} class${since === 1 ? " has" : "es have"} happened since your last DigiCampus sync. Sync again to bring the numbers up to date.`);
  if (!dc) notes.push("Nothing is synced from DigiCampus yet. Set up the Sync to Sepra button in Studies › Settings to see your attendance.");
  if (dc && now) {
    const days = Math.floor((now.getTime() - Date.parse(dc.at)) / 864e5);
    if (days >= 7) notes.push(`Your last DigiCampus sync was ${days} days ago. Tap the bookmark again to refresh.`);
  }
  return (
    <Panel title="Insights" eyebrow="From DigiCampus" icon={Lightbulb}>
      {notes.length ? (
        <ul className="space-y-3">
          {notes.map((n) => (
            <li key={n} className="text-[18px] leading-snug">
              {n}
            </li>
          ))}
        </ul>
      ) : (
        <p className="font-display text-parchment-muted">Patterns show up here once DigiCampus has a few weeks of classes.</p>
      )}
    </Panel>
  );
}

/* ---------- DigiCampus status; setting it up lives in Studies › Settings ---------- */

function DcStatus({ data }: { data: Data }) {
  const { dc, now } = data;
  const ago = dc && now ? Math.max(0, Math.round((now.getTime() - Date.parse(dc.at)) / 6e4)) : null;
  const agoText = ago === null ? "" : ago < 60 ? `${ago} min ago` : ago < 1440 ? `${Math.round(ago / 60)} hr ago` : `${Math.round(ago / 1440)} days ago`;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-[14px]">
      <Link2 size={13} aria-hidden />
      <span className="font-semibold">DigiCampus</span>
      <span className="text-parchment-muted">{dc ? `Synced ${agoText}${dc.term?.name ? ` · ${dc.term.name}` : ""}. Tap “Sync to Sepra” on DigiCampus for fresh numbers.` : "Not synced yet."}</span>
      <a href="#studies-settings" className="font-semibold underline-offset-4 hover:underline">
        {dc ? "Sync settings" : "Set up the Sync to Sepra button"}
      </a>
    </p>
  );
}
