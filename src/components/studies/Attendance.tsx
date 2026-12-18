"use client";

import { Check, ChevronDown, ClipboardCopy, ExternalLink, Lightbulb, Link2, Percent, Sparkles, Unplug } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { AttendanceDialog } from "@/components/ai/AttendanceDialog";
import { blocksOn, DAY_LONG, prettyDate } from "@/lib/plan";
import { begun, courseKey, exact, sittingKey, type CourseStats } from "@/lib/classes";
import { CourseDetail } from "./CourseDetail";
import { bookmarklet } from "@/lib/digicampus";
import { cn, formatTime12 } from "@/lib/utils";
import { MarkButtons } from "./Classes";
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
    <div className="space-y-10">
      {fresh && data.dc && (
        <p className="flex items-center gap-2 border-y border-parchment py-2 font-sans text-[14px] font-semibold">
          <Check size={15} /> Synced {data.dc.courses.length} course{data.dc.courses.length === 1 ? "" : "s"} from DigiCampus.
        </p>
      )}
      <Summary data={data} />
      <div className="grid items-start gap-10 xl:grid-cols-[1.45fr_1fr]">
        <Courses data={data} />
        <div className="space-y-10">
          <Today data={data} />
          <Insights data={data} />
        </div>
      </div>
      <DigiCampus data={data} />
    </div>
  );
}

/* ---------- the headline number ---------- */

function Summary({ data }: { data: Data }) {
  const { stats, cfg, setCfg } = data;
  const counted = stats.filter((s) => s.held > 0);
  const held = counted.reduce((a, s) => a + s.held, 0);
  const attended = counted.reduce((a, s) => a + s.attended, 0);
  const overall = held ? (attended / held) * 100 : null;
  const below = counted.filter((s) => (s.pct ?? 100) < cfg.target);
  const worst = [...below].sort((a, b) => a.needed - b.needed).reverse()[0];
  let deck = "Mark each class present or absent, or sync from DigiCampus, and the numbers appear here.";
  if (overall !== null) {
    deck = below.length
      ? `${below.length} of ${counted.length} course${counted.length === 1 ? " is" : "s are"} below ${cfg.target}%. ${worst ? `${worst.name} needs ${worst.needed === Infinity ? "more classes than remain" : `${worst.needed} class${worst.needed === 1 ? "" : "es"} in a row`}.` : ""}`
      : `Every course is at or above ${cfg.target}%. ${attended} of ${held} classes attended.`;
  }
  return (
    <section className="grid gap-6 border-y border-parchment py-6 md:grid-cols-[auto_1fr_auto] md:items-end md:gap-10">
      <div>
        <p className="eyebrow mb-1">Attendance this term</p>
        <p className={cn("font-display text-[clamp(56px,8vw,96px)] font-extrabold leading-[0.9] tracking-[-0.04em] tabular-nums", overall !== null && overall < cfg.target && "text-gold")}>{overall === null ? "—" : pct(overall)}</p>
      </div>
      <p className="max-w-xl font-display text-[19px] italic leading-snug text-parchment-dim">{deck}</p>
      <label className="flex items-center gap-2 font-sans text-[13px] font-semibold">
        Required
        <input
          type="number"
          min={0}
          max={100}
          className="input w-16 text-center tabular-nums"
          aria-label="Required attendance percentage"
          value={cfg.target}
          onChange={(e) => setCfg((c) => ({ ...c, target: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }))}
        />
        %
      </label>
    </section>
  );
}

/* ---------- each course against the requirement ---------- */

function verdict(s: CourseStats, target: number) {
  if (s.pct === null) return { text: "Nothing counted yet", warn: false };
  if (s.pct >= target) return { text: s.canMiss > 0 ? `Can miss ${s.canMiss} and stay above ${target}%` : "Don't miss the next one", warn: s.canMiss === 0 };
  if (s.needed === Infinity) return { text: `Can't reach ${target}%`, warn: true };
  return { text: `Attend the next ${s.needed} in a row to reach ${target}%`, warn: true };
}

function Courses({ data }: { data: Data }) {
  const { stats, cfg } = data;
  const [open, setOpen] = useState<string | null>(null);
  const list = [...stats].sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
  return (
    <Panel title="By course" eyebrow={`Against ${cfg.target}% · tap a course for more`} icon={Percent}>
      {!list.length ? (
        <Empty>Add your weekly classes on the Classes page, or sync from DigiCampus below.</Empty>
      ) : (
        <ul className="divide-y divide-parchment/20">
          {list.map((s) => {
            const v = verdict(s, cfg.target);
            const isOpen = open === s.key;
            return (
              <li key={s.key} className="py-3 first:pt-0">
                <button type="button" className="group block w-full text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.key)}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="flex min-w-0 items-center gap-1.5 truncate font-display text-[18px] font-bold">
                    {s.name}
                    <ChevronDown size={15} className={cn("shrink-0 text-parchment-muted transition-transform group-hover:text-parchment", isOpen && "rotate-180")} aria-hidden />
                  </p>
                  <p className={cn("shrink-0 font-display text-[22px] font-extrabold tabular-nums", v.warn && "text-gold")}>{s.pct === null ? "—" : pct(s.pct)}</p>
                </div>
                <div className="relative mt-1.5 h-2 border border-parchment/60" aria-hidden>
                  <div className={cn("h-full", v.warn ? "bg-gold" : "bg-parchment")} style={{ width: `${Math.min(100, s.pct ?? 0)}%` }} />
                  <span className="absolute -top-1 bottom-[-4px] w-px bg-parchment" style={{ left: `${cfg.target}%` }} />
                </div>
                <p className="mt-1.5 flex flex-wrap gap-x-3 text-[12.5px] text-parchment-dim">
                  <span className={cn(v.warn && "font-semibold text-parchment")}>{v.text}</span>
                  <span className="tabular-nums text-parchment-muted">
                    {s.attended}/{s.held} attended{s.late ? ` · ${s.late} late` : ""}
                  </span>
                  {s.unmarked > 0 && <span className="text-parchment-muted">{s.unmarked} not marked</span>}
                  {s.best !== null && s.remaining !== null && (
                    <span className="text-parchment-muted">
                      {s.remaining} left this term · best finish {pct(s.best)}
                    </span>
                  )}
                </p>
                </button>
                {isOpen && <CourseDetail s={s} data={data} />}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ---------- today's register ---------- */

function Today({ data }: { data: Data }) {
  const { classes, log, now, today, mark } = data;
  if (!now) return null;
  const list = blocksOn(classes, today);
  return (
    <Panel title="Today's register" eyebrow={prettyDate(today, { weekday: "long", day: "numeric", month: "long" })} icon={Check}>
      {!list.length ? (
        <p className="font-display italic text-parchment-muted">No classes today.</p>
      ) : (
        <ul className="space-y-2">
          {list.map((b) => {
            const k = sittingKey(b.id, today);
            const started = begun({ block: b, date: today, key: k }, now);
            return (
              <li key={b.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate font-display text-[16px] font-bold">{b.title}</span>
                  <span className="block text-[12px] tabular-nums text-parchment-muted">{formatTime12(b.start)}</span>
                </span>
                <MarkButtons value={log[k]?.mark} future={!started} label={b.title} onChange={(m) => mark(b.id, today, m)} />
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ---------- patterns worth knowing ---------- */

function Insights({ data }: { data: Data }) {
  const { stats, cfg, dc, now } = data;
  const notes: string[] = [];
  const counted = stats.filter((s) => s.held > 0);
  const byDay = [0, 1, 2, 3, 4, 5, 6].map((d) => stats.reduce((a, s) => a + s.missByDay[d], 0));
  const worstDay = byDay.indexOf(Math.max(...byDay));
  if (byDay[worstDay] >= 2) notes.push(`You miss the most classes on ${DAY_LONG[worstDay]}s (${byDay[worstDay]} so far in Sepra). Worth a look at what's in the way that day.`);
  const late = stats.reduce((a, s) => a + s.late, 0);
  if (late >= 3) notes.push(`${late} late arrivals marked. Some colleges count lates as absences after a few, so check your rules.`);
  const safe = counted.filter((s) => (s.pct ?? 0) >= cfg.target && s.canMiss >= 3).sort((a, b) => b.canMiss - a.canMiss)[0];
  if (safe) notes.push(`${safe.name} has the most room: ${safe.canMiss} classes to spare.`);
  const doomed = counted.find((s) => s.best !== null && s.best < cfg.target);
  if (doomed) notes.push(`Even attending every remaining ${doomed.name} class, you'd finish at ${pct(doomed.best!)}. Ask about condonation or medical leave early.`);
  const unmarked = stats.reduce((a, s) => a + s.unmarked, 0);
  if (unmarked) notes.push(`${unmarked} past class${unmarked === 1 ? " isn't" : "es aren't"} marked yet. Mark them on the Classes page, or sync from DigiCampus.`);
  if (dc && now) {
    const days = Math.floor((now.getTime() - Date.parse(dc.at)) / 864e5);
    if (days >= 7) notes.push(`Your last DigiCampus sync was ${days} days ago. Tap the bookmark again to refresh.`);
  }
  return (
    <Panel title="Insights" eyebrow="From your register" icon={Lightbulb}>
      {notes.length ? (
        <ul className="space-y-3">
          {notes.map((n) => (
            <li key={n} className="border-l-2 border-gold pl-3 font-display text-[16px] leading-snug">
              {n}
            </li>
          ))}
        </ul>
      ) : (
        <p className="font-display italic text-parchment-muted">Patterns show up here once a few weeks are marked.</p>
      )}
    </Panel>
  );
}

/* ---------- DigiCampus ---------- */

function DigiCampus({ data }: { data: Data }) {
  const { dc, setDc, cfg, setCfg, stats, today, now } = data;
  const [importing, setImporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const link = useRef<HTMLAnchorElement>(null);
  const [code, setCode] = useState("");
  useEffect(() => {
    const c = bookmarklet(window.location.origin + window.location.pathname);
    setCode(c);
    // React refuses javascript: URLs in JSX, so set it directly.
    link.current?.setAttribute("href", c);
  }, []);
  // Only link to a DigiCampus address, never anything else typed here
  const portal = dc?.portal || (/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.digiicampus\.com\/?$/i.test(cfg.portal ?? "") ? cfg.portal! : "");
  const ago = dc && now ? Math.max(0, Math.round((now.getTime() - Date.parse(dc.at)) / 6e4)) : null;
  const agoText = ago === null ? "" : ago < 60 ? `${ago} min ago` : ago < 1440 ? `${Math.round(ago / 60)} hr ago` : `${Math.round(ago / 1440)} days ago`;

  return (
    <Panel title="DigiCampus" eyebrow={dc ? `Synced ${agoText}${dc.term?.name ? ` · ${dc.term.name}` : ""}` : "Not synced yet"} icon={Link2} action={dc ? <button className="flex items-center gap-1.5 font-sans text-[13px] font-semibold underline-offset-4 hover:underline" onClick={() => setDc(null)}><Unplug size={13} /> Forget sync</button> : undefined}>
      <div className="grid gap-8 md:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="mb-4 max-w-2xl font-display text-[17px] leading-snug">
            Sync your attendance with one tap while you&apos;re signed in to DigiCampus. Sepra never sees your password: the button reads your attendance inside your own DigiCampus tab and brings only the numbers back here.
          </p>
          <ol className="space-y-3 font-sans text-[14px]">
            <li className="grid grid-cols-[22px_1fr] gap-2">
              <span className="font-bold">1</span>
              <span>
                Drag this button to your bookmarks bar:{" "}
                <a
                  ref={link}
                  onClick={(e) => e.preventDefault()}
                  className="ml-1 inline-flex items-center gap-1.5 border-[1.5px] border-parchment bg-parchment px-3 py-1 font-semibold text-obsidian"
                  title="Drag me to your bookmarks bar"
                >
                  Sync to Sepra
                </a>
                <span className="mt-1 block text-[12.5px] text-parchment-muted">
                  On a phone or if dragging doesn&apos;t work: bookmark any page, then edit the bookmark, name it &ldquo;Sync to Sepra&rdquo; and paste this as its address.{" "}
                  <button
                    className="inline-flex items-center gap-1 font-semibold text-parchment underline underline-offset-4"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(code);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      } catch {}
                    }}
                  >
                    {copied ? <Check size={12} /> : <ClipboardCopy size={12} />} {copied ? "Copied" : "Copy the bookmark address"}
                  </button>
                </span>
              </span>
            </li>
            <li className="grid grid-cols-[22px_1fr] gap-2">
              <span className="font-bold">2</span>
              <span>
                Open your college&apos;s DigiCampus and sign in as usual.
                {portal ? (
                  <a href={portal} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-1 font-semibold underline underline-offset-4">
                    Open DigiCampus <ExternalLink size={12} />
                  </a>
                ) : null}
              </span>
            </li>
            <li className="grid grid-cols-[22px_1fr] gap-2">
              <span className="font-bold">3</span>
              <span>Tap &ldquo;Sync to Sepra&rdquo;. Sepra opens on this page with every course&apos;s attendance. Do it again whenever you want fresh numbers.</span>
            </li>
          </ol>
          {!dc && (
            <label className="mt-5 block max-w-md">
              <span className="font-sans text-[13px] font-semibold text-parchment-muted">Your DigiCampus address (optional, for the link above)</span>
              <input className="input" placeholder="https://yourcollege.digiicampus.com" value={cfg.portal ?? ""} onChange={(e) => setCfg((c) => ({ ...c, portal: e.target.value.trim() || undefined }))} />
            </label>
          )}
        </div>
        <div className="space-y-4 border-t border-parchment/30 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
          <p className="font-sans text-[13px] font-bold">Other ways in</p>
          <button className="flex items-center gap-1.5 font-sans text-[14px] font-semibold underline-offset-4 hover:underline" onClick={() => setImporting(true)}>
            <Sparkles size={14} /> Import a screenshot of your attendance
          </button>
          <button className="flex items-center gap-1.5 font-sans text-[14px] font-semibold underline-offset-4 hover:underline" onClick={() => setManual((m) => !m)}>
            <Percent size={14} /> {manual ? "Done typing totals" : "Type in totals by hand"}
          </button>
          {manual && (
            <ul className="space-y-2">
              {stats.length === 0 && <li className="text-sm text-parchment-muted">Add classes first.</li>}
              {stats.map((s) => {
                const b = cfg.base[s.key];
                const set = (held: number, attended: number) =>
                  setCfg((c) => ({ ...c, base: { ...c.base, [s.key]: { name: s.name, held: Math.max(0, held), attended: Math.max(0, Math.min(held, attended)), asOf: today } } }));
                return (
                  <li key={s.key} className="grid grid-cols-[1fr_56px_56px] items-end gap-2">
                    <span className="truncate text-sm">{s.name}</span>
                    <input type="number" min={0} className="input text-center text-[14px] tabular-nums" aria-label={`${s.name} attended`} placeholder="att." value={b?.attended ?? ""} onChange={(e) => set(b?.held ?? 0, Number(e.target.value) || 0)} />
                    <input type="number" min={0} className="input text-center text-[14px] tabular-nums" aria-label={`${s.name} held`} placeholder="held" value={b?.held ?? ""} onChange={(e) => set(Number(e.target.value) || 0, b?.attended ?? 0)} />
                  </li>
                );
              })}
              <li className="text-[12px] text-parchment-muted">Attended, then held, up to today. Classes you mark in Sepra after today add on top. A DigiCampus sync replaces these for the same course.</li>
            </ul>
          )}
        </div>
      </div>
      {importing && (
        <AttendanceDialog
          onApply={(found) => {
            setCfg((c) => {
              const base = { ...c.base };
              for (const f of found) base[courseKey(f.name)] = { name: f.name, held: f.held, attended: f.attended, asOf: today };
              return { ...c, base };
            });
            setImporting(false);
          }}
          onClose={() => setImporting(false)}
        />
      )}
    </Panel>
  );
}
