"use client";

import { CalendarDays, ChevronLeft, ChevronRight, NotebookText, Plus, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { Empty } from "@/components/ui/Empty";
import { TimetableDialog } from "@/components/ai/TimetableDialog";
import { addDays, blocksOn, DAY_LONG, DAY_SHORT, prettyDate, repeatLabel, weekKeys, weekStart, WEEK_ORDER, type Block } from "@/lib/plan";
import { begun, courseKey, currentSitting, MARKS, nextSitting, occurrences, sittingKey, type Mark, type Occurrence, type Sitting } from "@/lib/classes";
import { dcTimetable, type DcStatus } from "@/lib/digicampus";
import { cn, formatTime12, toMinutes, uid } from "@/lib/utils";
import { useClassData } from "./useClassData";

const withDay = (k: string) => prettyDate(k, { weekday: "long", day: "numeric", month: "short" });
const inDays = (from: string, to: string) => Math.round((new Date(to + "T12:00").getTime() - new Date(from + "T12:00").getTime()) / 864e5);
const when = (today: string, d: string) => {
  const n = inDays(today, d);
  return n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
};
const DC_LABEL: Record<Exclude<DcStatus, "">, string> = { P: "Present", A: "Absent", X: "Not counted" };

/** Present / Late / Absent / Cancelled, as a row of small stamps. */
export function MarkButtons({ value, onChange, future, label }: { value?: Mark; onChange: (m: Mark | undefined) => void; future?: boolean; label: string }) {
  const options = (future ? ["cancelled"] : ["present", "late", "absent", "cancelled"]) as Mark[];
  return (
    <div className="flex shrink-0 gap-1" role="group" aria-label={`Attendance for ${label}`}>
      {options.map((m) => {
        const on = value === m;
        return (
          <button
            key={m}
            type="button"
            title={MARKS[m].label}
            aria-pressed={on}
            onClick={() => onChange(on ? undefined : m)}
            className={cn(
              "h-7 min-w-7 border px-1.5 font-sans text-[12px] font-bold transition-colors",
              on
                ? m === "absent"
                  ? "border-oxblood-500 bg-oxblood-500 text-obsidian-950"
                  : m === "cancelled"
                    ? "border-parchment-muted bg-parchment-muted text-obsidian-950"
                    : "border-parchment bg-parchment text-obsidian"
                : "border-parchment/30 text-parchment-dim hover:border-parchment",
            )}
          >
            {future ? MARKS[m].label : MARKS[m].short}
          </button>
        );
      })}
    </div>
  );
}

/** The class tracker: the next class up front, the weekly timetable, and a log of every sitting. */
export function Classes() {
  const data = useClassData();
  const [view, setView] = useState<"week" | "course">("week");
  return (
    <div className="space-y-10">
      <NextClass data={data} />
      <div className="grid items-start gap-10 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "week", label: "Week by week" },
              { value: "course", label: "Course by course" },
            ]}
          />
          {view === "week" ? <Sessions data={data} /> : <CourseLog data={data} />}
        </div>
        <Timetable data={data} />
      </div>
    </div>
  );
}

type Data = ReturnType<typeof useClassData>;

/* ---------- lead: what's on now, and what's next ---------- */

function NextClass({ data }: { data: Data }) {
  const { classes, log, now, today } = data;
  if (!now || !data.hydrated) return <div className="min-h-[120px]" />;
  const cur = currentSitting(classes, now);
  const next = nextSitting(classes, log, now);
  const lead = cur ?? next;
  if (!lead) {
    return (
      <section className="border-y border-parchment py-6">
        <p className="eyebrow mb-1">Classes</p>
        <h2 className="font-display text-[clamp(28px,4vw,44px)] font-extrabold leading-[1.02] tracking-[-0.02em]">No classes on the timetable yet</h2>
        <p className="mt-2 max-w-xl font-display text-[17px] italic text-parchment-dim">Add your weekly classes to the timetable below, import a photo of it, or sync it from DigiCampus on the Attendance page.</p>
      </section>
    );
  }
  // What happened last time in this course, and what was said about the next one
  const key = courseKey(lead.block.title);
  const past = occurrences(
    classes.filter((b) => courseKey(b.title) === key),
    addDays(today, -60),
    today,
  )
    .filter((o) => begun(o, now) && o.key !== lead.key)
    .reverse();
  const last = past.find((o) => log[o.key]?.topic || log[o.key]?.notes);
  const lastS = last ? log[last.key] : undefined;
  const kicker = cur
    ? `On now · until ${formatTime12(lead.block.end)}`
    : `Next class · ${withDay(lead.date)}, ${formatTime12(lead.block.start)} · ${lead.date === today ? `in ${fmtMins(toMinutes(lead.block.start) - (now.getHours() * 60 + now.getMinutes()))}` : when(today, lead.date)}`;
  const after = cur ? next : nextSitting(classes, log, new Date(new Date(lead.date + "T" + lead.block.end).getTime() + 60_000));
  return (
    <section className="grid gap-6 border-y border-parchment py-6 md:grid-cols-[1.6fr_1fr] md:gap-0" suppressHydrationWarning>
      <div className="md:border-r md:border-parchment/40 md:pr-8">
        <p className="eyebrow mb-1">{kicker}</p>
        <h2 className="font-display text-[clamp(30px,4.4vw,52px)] font-extrabold leading-[1.0] tracking-[-0.025em]">{lead.block.title}</h2>
        <p className="mt-2 font-display text-[17px] italic text-parchment-dim">
          {DAY_LONG[new Date(lead.date + "T12:00").getDay()]}, {formatTime12(lead.block.start)} – {formatTime12(lead.block.end)}
          {lead.block.place ? `, ${lead.block.place}` : ""}.{" "}
          {after && after.key !== lead.key ? `Then ${after.block.title}, ${after.date === lead.date ? formatTime12(after.block.start) : `${withDay(after.date)}`}.` : ""}
        </p>
      </div>
      <div className="md:pl-8">
        <p className="mb-1 font-sans text-[13px] font-semibold text-parchment-muted">Last time in this class</p>
        {lastS && last ? (
          <>
            <p className="text-[12px] text-parchment-muted">{withDay(last.date)}</p>
            {lastS.topic && <p className="mt-1 font-display text-[19px] font-bold leading-snug">{lastS.topic}</p>}
            {lastS.notes && <p className="mt-1 whitespace-pre-line text-sm text-parchment-dim">{lastS.notes}</p>}
          </>
        ) : (
          <p className="font-display text-[16px] italic text-parchment-muted">Nothing written down yet. Note what was covered after each class and it will show here before the next one.</p>
        )}
      </div>
    </section>
  );
}
const fmtMins = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ""}`);

/* ---------- the week's sittings, day by day ---------- */

function Sessions({ data }: { data: Data }) {
  const { classes, now, today } = data;
  const [anchor, setAnchor] = useState("");
  const base = anchor || today;
  if (!base) return null;
  const keys = weekKeys(base);
  const start = weekStart(base);
  const occ = occurrences(classes, keys[0], keys[6]);
  return (
    <Panel
      title="Sessions"
      eyebrow={`${prettyDate(keys[0])} – ${prettyDate(keys[6], { day: "numeric", month: "short", year: "numeric" })} · ${occ.length} ${occ.length === 1 ? "class" : "classes"}`}
      icon={CalendarDays}
      action={
        <div className="flex items-center gap-1">
          <button className="icon-btn" aria-label="Previous week" onClick={() => setAnchor(addDays(start, -7))}>
            <ChevronLeft size={16} />
          </button>
          {start !== weekStart(today) && (
            <button className="px-2 font-sans text-[13px] font-semibold underline-offset-4 hover:underline" onClick={() => setAnchor("")}>
              This week
            </button>
          )}
          <button className="icon-btn" aria-label="Next week" onClick={() => setAnchor(addDays(start, 7))}>
            <ChevronRight size={16} />
          </button>
        </div>
      }
    >
      {!classes.length ? (
        <Empty>Add your weekly classes and every sitting appears here, dated, ready to mark and note.</Empty>
      ) : (
        <div className="divide-y divide-parchment/20">
          {keys.map((k) => {
            const list = blocksOn(classes, k);
            if (!list.length) return null;
            return (
              <div key={k} className="py-3 first:pt-0">
                <p className={cn("mb-1.5 font-sans text-[13px] font-bold", k === today ? "text-gold" : "text-parchment-dim")}>
                  {withDay(k)}
                  {k === today ? " · Today" : ""}
                </p>
                <ul className="space-y-1">
                  {list.map((b) => (
                    <SittingRow key={b.id} o={{ block: b, date: k, key: sittingKey(b.id, k) }} data={data} started={!!now && begun({ block: b, date: k, key: "" }, now)} />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

function SittingRow({ o, data, started, showDate }: { o: Occurrence; data: Data; started: boolean; showDate?: boolean }) {
  const s: Sitting = data.log[o.key] ?? {};
  const [open, setOpen] = useState(false);
  const dc = data.marks.get(`${courseKey(o.block.title)}|${o.date}`)?.filter(Boolean) as Exclude<DcStatus, "">[] | undefined;
  return (
    <li className={cn("py-1.5", s.mark === "cancelled" && "opacity-55")}>
      <div className="flex items-start gap-3">
        <span className="w-[74px] shrink-0 pt-0.5 font-sans text-[12.5px] tabular-nums text-parchment-muted">{showDate ? prettyDate(o.date, { day: "numeric", month: "short" }) : formatTime12(o.block.start)}</span>
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
          <span className={cn("block font-display text-[17px] font-bold leading-snug", s.mark === "cancelled" && "line-through")}>{showDate ? DAY_SHORT[new Date(o.date + "T12:00").getDay()] + " · " : ""}{o.block.title}</span>
          <span className="block truncate text-[12.5px] text-parchment-dim">
            {s.topic ? s.topic : <span className="italic text-parchment-muted">{started ? "What was covered? Tap to note it" : "Tap to add a note for this class"}</span>}
            {dc?.length ? <span className="ml-2 not-italic text-parchment-muted">· DigiCampus: {dc.map((x) => DC_LABEL[x]).join(", ")}</span> : null}
          </span>
        </button>
        <MarkButtons value={s.mark} future={!started} label={`${o.block.title}, ${prettyDate(o.date)}`} onChange={(m) => data.mark(o.block.id, o.date, m)} />
      </div>
      {open && (
        <div className="ml-[86px] mt-2 space-y-2">
          <input className="input" placeholder="What was covered (or will be)" aria-label="Topic" value={s.topic ?? ""} onChange={(e) => data.setSitting(o.block.id, o.date, { topic: e.target.value })} />
          <textarea className="input min-h-[70px] text-[15px]" placeholder="Readings set, homework, what's coming next time…" aria-label="Notes" value={s.notes ?? ""} onChange={(e) => data.setSitting(o.block.id, o.date, { notes: e.target.value })} />
        </div>
      )}
    </li>
  );
}

/* ---------- one course, every sitting ---------- */

function CourseLog({ data }: { data: Data }) {
  const { classes, now, today, from } = data;
  const courses = [...new Map(classes.map((b) => [courseKey(b.title), b.title.trim()])).entries()];
  const [pick, setPick] = useState("");
  const key = pick && courses.some(([k]) => k === pick) ? pick : courses[0]?.[0] ?? "";
  if (!now) return null;
  const mine = classes.filter((b) => courseKey(b.title) === key);
  const all = key ? occurrences(mine, from, addDays(today, 14)) : [];
  const past = all.filter((o) => begun(o, now)).reverse();
  const upcoming = all.filter((o) => !begun(o, now)).slice(0, 3);
  return (
    <Panel title="Course log" eyebrow={from ? `Since ${prettyDate(from)}` : " "} icon={NotebookText}>
      {!courses.length ? (
        <Empty>No classes yet.</Empty>
      ) : (
        <>
          <select className="input mb-4" aria-label="Course" value={key} onChange={(e) => setPick(e.target.value)}>
            {courses.map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
          {upcoming.length > 0 && (
            <>
              <p className="mb-1 font-sans text-[13px] font-bold text-gold">Coming up</p>
              <ul className="mb-4">
                {upcoming.map((o) => (
                  <SittingRow key={o.key} o={o} data={data} started={false} showDate />
                ))}
              </ul>
            </>
          )}
          <p className="mb-1 font-sans text-[13px] font-bold text-parchment-dim">So far</p>
          {past.length ? (
            <ul className="divide-y divide-parchment/15">
              {past.map((o) => (
                <SittingRow key={o.key} o={o} data={data} started showDate />
              ))}
            </ul>
          ) : (
            <p className="font-display italic text-parchment-muted">No sittings yet this term.</p>
          )}
        </>
      )}
    </Panel>
  );
}

/* ---------- the weekly timetable (shared with Schedule) ---------- */

function Timetable({ data }: { data: Data }) {
  const { classes, setBlocks, dc } = data;
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const byDay = WEEK_ORDER.map((d) => [d, classes.filter((b) => b.days?.includes(d)).sort((a, b) => toMinutes(a.start) - toMinutes(b.start))] as const).filter(([, l]) => l.length);
  const fromDc = dc ? dcTimetable(dc) : [];
  const hasDc = classes.some((b) => b.src === "digicampus");

  const remove = (b: Block) => {
    setBlocks((all) => all.filter((x) => x.id !== b.id));
  };
  const useDc = () => setBlocks((all) => [...all.filter((b) => b.src !== "digicampus"), ...fromDc]);

  return (
    <Panel
      title="The timetable"
      eyebrow="Every week"
      icon={CalendarDays}
      action={
        <button className="btn-ghost min-h-[34px] px-3 text-[13px]" onClick={() => setAdding((a) => !a)}>
          {adding ? <X size={14} /> : <Plus size={14} />} Class
        </button>
      }
    >
      {adding && <ClassForm onAdd={(b) => setBlocks((all) => [...all, b])} onClose={() => setAdding(false)} />}
      {byDay.length === 0 ? (
        <Empty>No weekly classes yet.</Empty>
      ) : (
        <div className="space-y-3">
          {byDay.map(([d, list]) => (
            <div key={d} className="grid grid-cols-[44px_1fr] gap-3 border-t border-parchment/20 pt-2">
              <p className="font-sans text-[13px] font-bold">{DAY_SHORT[d]}</p>
              <ul className="space-y-1">
                {list.map((b) => (
                  <li key={b.id} className="group flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate font-display text-[16px] font-bold leading-snug">{b.title}</span>
                      <span className="block text-[12px] tabular-nums text-parchment-muted">
                        {formatTime12(b.start)} – {formatTime12(b.end)}
                        {b.place ? ` · ${b.place}` : ""} · {repeatLabel(b)}
                      </span>
                    </span>
                    <button className="icon-btn h-7 w-7 shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Remove ${b.title} from every week`} title="Remove from every week" onClick={() => remove(b)}>
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-parchment/20 pt-3 font-sans text-[13px] font-semibold">
        <button className="flex items-center gap-1.5 underline-offset-4 hover:underline" onClick={() => setImporting(true)}>
          <Sparkles size={13} /> Import a photo of the timetable
        </button>
        {fromDc.length > 0 && (
          <button className="flex items-center gap-1.5 underline-offset-4 hover:underline" onClick={useDc}>
            <RefreshCw size={13} /> {hasDc ? "Refresh from DigiCampus" : `Use DigiCampus timetable (${fromDc.length} slots)`}
          </button>
        )}
      </div>
      <p className="mt-3 text-[12.5px] text-parchment-muted">Classes live in your Schedule too, so they show on the front page, the Week and every device you sync.</p>
      {importing && (
        <TimetableDialog
          hasImported={classes.some((b) => b.src === "timetable")}
          onApply={(list, replace) => {
            setBlocks((all) => [...(replace ? all.filter((b) => b.src !== "timetable") : all), ...list.map((b) => (b.category === "study" ? { ...b, kind: "class" as const } : b))]);
            setImporting(false);
          }}
          onClose={() => setImporting(false)}
        />
      )}
    </Panel>
  );
}

function ClassForm({ onAdd, onClose }: { onAdd: (b: Block) => void; onClose: () => void }) {
  const [d, setD] = useState({ title: "", start: "09:00", end: "10:00", place: "" });
  const [days, setDays] = useState<number[]>([]);
  const ok = d.title.trim() && days.length && toMinutes(d.end) > toMinutes(d.start);
  return (
    <form
      className="mb-5 space-y-3 border border-parchment/30 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        onAdd({ id: uid(), title: d.title.trim(), start: d.start, end: d.end, category: "study", days: [...days].sort(), kind: "class", ...(d.place.trim() ? { place: d.place.trim() } : {}) });
        onClose();
      }}
    >
      <input autoFocus className="input" placeholder="Course, e.g. Constitutional Law" aria-label="Course" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
      <div className="grid grid-cols-[1fr_1fr_1.3fr] gap-2">
        <input type="time" className="input" aria-label="Starts" value={d.start} onChange={(e) => setD({ ...d, start: e.target.value })} />
        <input type="time" className="input" aria-label="Ends" value={d.end} onChange={(e) => setD({ ...d, end: e.target.value })} />
        <input className="input" placeholder="Room" aria-label="Room" value={d.place} onChange={(e) => setD({ ...d, place: e.target.value })} />
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Days it meets">
        {WEEK_ORDER.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={days.includes(n)}
            onClick={() => setDays((ds) => (ds.includes(n) ? ds.filter((x) => x !== n) : [...ds, n]))}
            className={cn("h-8 min-w-10 border px-2 font-sans text-[12.5px] font-semibold", days.includes(n) ? "border-parchment bg-parchment text-obsidian" : "border-parchment/30 text-parchment-dim hover:border-parchment")}
          >
            {DAY_SHORT[n]}
          </button>
        ))}
      </div>
      <button className="btn-gold w-full" disabled={!ok}>
        Add to every week
      </button>
    </form>
  );
}
