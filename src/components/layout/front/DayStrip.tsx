"use client";

import { at, length, type Gap, type Stretch } from "@/lib/front";
import { CATEGORY } from "@/lib/plan";
import { cn } from "@/lib/utils";

const tone = (s: Stretch) => (s.now ? "bg-parchment text-obsidian" : s.past ? "bg-obsidian-700 text-parchment-dim" : "bg-obsidian-600 text-parchment");
const say = (s: Stretch) => `${s.title}, ${at(s.start)} to ${at(s.end)}, ${CATEGORY[s.category].label}${s.past ? ", over" : s.now ? ", on now" : ""}`;
const NARROW = 7.6; // per cent of the strip: a block thinner than its own name is labelled above it

/** Blocks that clash sit one above the other. */
function lanes(day: Stretch[]) {
  const hits = (a: Stretch, b: Stretch) => a !== b && a.start < b.end && b.start < a.end;
  const lane = new Map<string, number>();
  for (const s of day) lane.set(s.id, day.some((o) => hits(s, o) && lane.get(o.id) === 0) ? 1 : 0);
  return (s: Stretch) => (day.some((o) => hits(s, o)) ? { top: lane.get(s.id) ? "50%" : 0, height: "calc(50% - 1px)" } : { top: 0, height: "100%" });
}

export interface Due {
  id: string;
  title: string;
  at: number;
}

interface Props {
  day: Stretch[];
  gap: Gap | null;
  due: Due[];
  now: number;
  /** where a block leads; null when the strip is only for show */
  href?: string | null;
}

/** A block, as a link to the schedule or as plain print. */
function Slot({ href, s, ...rest }: { href: string | null; s: Stretch; className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return href ? <a href={href} title={say(s)} aria-label={say(s)} {...rest} /> : <span {...rest} />;
}

/** The whole day as one strip: what is over, what is on, the best free time, what is due. */
export function DayStrip(p: Props) {
  return (
    <>
      <WideDay {...p} />
      <TallDay {...p} />
    </>
  );
}

function WideDay({ day, gap, due, now, href = "#command-schedule" }: Props) {
  const lo = Math.min(9 * 60, now, ...day.map((s) => s.start)) - 20;
  const hi = Math.min(1440, Math.max(21 * 60, now + 30, ...day.map((s) => s.end), ...due.map((d) => d.at + 6)) + 10);
  const pct = (m: number) => ((m - lo) / (hi - lo)) * 100;
  const place = (a: number, b: number) => ({ left: `${pct(a)}%`, width: `calc(${pct(b) - pct(a)}% - 2px)` });
  const placed = lanes(day);
  const thin = (s: Stretch) => pct(s.end) - pct(s.start) < NARROW;
  const short = day.filter(thin);
  // a due time's label moves above the strip when something is drawn where it would go
  const reach = ((hi - lo) / 100) * 17;
  const taken = (m: number) => {
    const from = pct(m) > 50 ? m - reach : m;
    const to = pct(m) > 50 ? m : m + reach;
    return [...day, ...(gap ? [gap] : [])].some((s) => s.start < to && s.end > from);
  };
  // …and one row higher still when a thin block's name is already there
  const crowded = short.length > 0 && due.some((d) => taken(d.at));
  const busy = day.some((s) => s.start <= now && s.end > now);
  const ticks = Array.from({ length: 12 }, (_, i) => i * 120).filter((t) => t > lo + 10 && t < hi - 30 && Math.abs(t - now) > 50);
  return (
    <div className="hidden md:block">
      <div className={cn("relative", crowded ? "h-12" : "h-6")} aria-hidden>
        {short.map((s, i) => (
          <span
            key={s.id}
            className={cn("absolute bottom-1 truncate font-sans text-[13px] font-medium", s.past ? "text-parchment-muted" : "text-parchment")}
            style={{ left: `${pct(s.start)}%`, maxWidth: `${pct(short[i + 1]?.start ?? hi) - pct(s.start) - 0.5}%` }}
          >
            {s.title}
          </span>
        ))}
      </div>
      <ol className="relative h-[72px]" aria-label="Today">
        {day.map((s) => (
          <li key={s.id} className="strip-in absolute" style={{ ...place(s.start, s.end), ...placed(s) }}>
            <Slot href={href} s={s} className={cn("strip-block block h-full overflow-hidden font-sans text-[14px] font-semibold leading-[1.2]", href && "transition-colors hover:bg-gold hover:text-obsidian-950", tone(s))}>
              {!thin(s) && (
                <span className="block px-2.5 pt-2">
                  <span className={cn("[overflow-wrap:anywhere]", placed(s).height === "100%" ? "line-clamp-2" : "line-clamp-1")}>{s.title}</span>
                  {placed(s).height === "100%" && <span className="strip-time mt-0.5 block whitespace-nowrap text-[13px] font-normal">{s.now ? `until ${at(s.end)}` : `${at(s.start)} to ${at(s.end)}`}</span>}
                </span>
              )}
            </Slot>
          </li>
        ))}
        {gap && (
          <li className="strip-block absolute inset-y-0 overflow-hidden border-y-2 border-gold px-2.5 pt-1.5 font-sans text-[14px] font-semibold leading-[1.2] text-gold" style={place(gap.start, Math.min(gap.end, hi))}>
            Free
            <span className="strip-time mt-0.5 block whitespace-nowrap text-[13px] font-normal">{gap.before ? length(gap.end - gap.start) : `from ${at(gap.start)}`}</span>
          </li>
        )}
        {due.map((d, i) => (
          <li key={d.id} className="pointer-events-none absolute -bottom-1 -top-2 border-l-4 border-gold" style={{ left: `${pct(d.at)}%` }}>
            <span className={cn("absolute w-max max-w-[190px] bg-obsidian px-2 font-sans text-[14px] font-semibold leading-[1.2] text-gold", pct(d.at) > 50 ? "right-1 text-right" : "left-0", taken(d.at) ? cn("!flex gap-1.5", crowded ? "-top-10" : "-top-5") : i % 2 ? "bottom-1" : "top-4")}>
              <span className="line-clamp-1">{d.title}</span>
              <span className="text-[13px] font-normal">{at(d.at)}</span>
            </span>
          </li>
        ))}
        {/* the time now: a full line through free time, but only its ends beside a block, so the name stays readable */}
        <li className="pointer-events-none absolute -bottom-2.5 -top-3 flex w-0.5 flex-col justify-between" style={{ left: `${pct(now)}%` }} aria-hidden>
          <span className={cn("w-full bg-gold", busy ? "h-3" : "h-full")} />
          {busy && <span className="h-2.5 w-full bg-gold" />}
        </li>
      </ol>
      <div className="relative mt-2.5 h-5 font-sans text-[13px] tabular text-parchment-muted" aria-hidden>
        {ticks.map((t) => (
          <span key={t} className="absolute" style={{ left: `${pct(t)}%` }}>
            {t / 60 > 12 ? t / 60 - 12 : t / 60} {t >= 720 ? "pm" : "am"}
          </span>
        ))}
        <span className="absolute font-semibold text-gold" style={{ left: `${pct(now)}%` }}>
          {at(now)}
        </span>
      </div>
    </div>
  );
}

/** On a phone the day runs down the page, each stretch as tall as it is long. */
function TallDay({ day, gap, due, now, href = "#command-schedule" }: Props) {
  const rows = [
    ...day.map((s) => ({ key: s.id, at: s.start, mins: s.end - s.start, s })),
    ...(gap ? [{ key: "gap", at: gap.start, mins: gap.end - gap.start, s: undefined }] : []),
    ...due.map((d) => ({ key: d.id, at: d.at, mins: 0, s: undefined, d })),
  ].sort((a, b) => a.at - b.at);
  const over = day.filter((s) => s.past);
  const shown = rows.filter((r) => !r.s?.past);
  if (!shown.length && !over.length) return null;
  return (
    <div className="md:hidden">
      {over.length > 0 && (
        <Slot href={href} s={over[0]} className="mb-2 block py-1.5 font-sans text-[14px] text-parchment-dim">
          <span className="font-semibold">Earlier:</span> {over.map((s) => s.title).join(", ")}
        </Slot>
      )}
      <ol className="grid gap-[3px]">
        {shown.map((r) => {
          const tall = { minHeight: Math.min(104, Math.max(46, r.mins * 0.62)) };
          return (
            <li key={r.key} className="grid grid-cols-[58px_minmax(0,1fr)] font-sans">
              <span className={cn("pt-3 text-[14px] tabular", r.s?.now ? "font-semibold text-gold" : "text-parchment-dim")}>{r.s?.now ? "Now" : at(Math.max(r.at, r.key === "gap" ? now : 0))}</span>
              {r.s ? (
                <Slot href={href} s={r.s} className={cn("px-3 py-3 text-[15px] font-semibold leading-tight", tone(r.s))} style={tall}>
                  {r.s.title}
                  <span className="mt-1 block text-[13px] font-normal">{r.s.now ? `until ${at(r.s.end)}` : `to ${at(r.s.end)}`}</span>
                </Slot>
              ) : "d" in r && r.d ? (
                <span className="bg-gold px-3 py-3 text-[15px] font-semibold leading-tight text-obsidian-950" style={tall}>
                  {r.d.title}
                </span>
              ) : (
                <span className="border-y-2 border-gold px-3 py-2.5 text-[15px] font-semibold leading-tight text-gold" style={tall}>
                  {gap!.before ? `Free for ${length(r.mins)}` : "Free after this"}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
