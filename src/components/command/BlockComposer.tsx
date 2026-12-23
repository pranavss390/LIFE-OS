"use client";

import { AlertTriangle } from "lucide-react";
import { useRef, useState } from "react";
import { useNow } from "@/hooks/useNow";
import { blockMins, blocksOn, CATEGORY, DAY_SHORT, filedAs, kindOf, prettyDate, WEEK_ORDER, weekdayOf, type Block, type Category } from "@/lib/plan";
import { clashes, datesFor, DAY_END, freeSpans, guessCategory, lastLike, parseBlock, recentTitles, suggestStart, toHHMM, type Parsed } from "@/lib/quickBlock";
import { cn, dayKey, formatTime12, toMinutes, uid } from "@/lib/utils";

const LENGTHS = [30, 45, 60, 90, 120, 180];
const STEP = 15;
const time = (m: number) => formatTime12(toHHMM(m));
const length = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`);

/** Set by hand; anything missing is read from the words or worked out. `days: null` means once. */
interface Chosen {
  start?: number;
  mins?: number;
  category?: Category;
  days?: number[] | null;
}

/** A plain text choice: the picked one is underlined in the accent. */
function Choice({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: React.ReactNode; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={cn("min-h-[36px] border-b-2 font-sans sm:min-h-[32px] text-[14px] transition-colors", on ? "border-gold font-semibold text-parchment" : "border-transparent text-parchment-dim hover:text-gold")}
    >
      {children}
    </button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-x-4 gap-y-0.5 sm:flex-nowrap sm:items-start">
      <span className="w-full shrink-0 font-sans text-[13px] text-parchment-muted sm:w-16 sm:pt-1.5">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-0.5">{children}</div>
    </div>
  );
}

/** The day as a strip: what's taken, and the new block, which drags to move and stretches at its end. */
function DayStrip({ busy, start, mins, category, nowMin, onChange }: { busy: Block[]; start: number; mins: number; category: Category; nowMin: number; onChange: (start: number, mins: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | "end"; grab: number } | null>(null);
  // the window holds still while dragging, so the strip doesn't slide under the finger
  const [held, setHeld] = useState<number | null>(null);
  const first = Math.min(6 * 60, start, ...busy.map((b) => toMinutes(b.start)));
  const lo = held ?? Math.floor(first / 60) * 60;
  const span = 1440 - lo;
  const pct = (m: number) => `${((m - lo) / span) * 100}%`;
  const at = (x: number) => {
    const r = ref.current!.getBoundingClientRect();
    return lo + ((x - r.left) / r.width) * span;
  };
  const edges = busy.flatMap((b) => [toMinutes(b.start), toMinutes(b.end)]);
  // quarter hours, but a neighbouring block's edge wins when it's closer
  const snap = (m: number) => {
    const edge = edges.find((e) => Math.abs(e - m) <= STEP / 2);
    return edge ?? Math.round(m / STEP) * STEP;
  };
  const move = (s: number) => onChange(Math.max(0, Math.min(DAY_END - mins, s)), mins);
  const stretch = (e: number) => onChange(start, Math.max(STEP, Math.min(DAY_END, e) - start));

  const down = (e: React.PointerEvent) => {
    if (e.button) return;
    const m = at(e.clientX);
    const mode = (e.target as HTMLElement).dataset.part === "end" ? "end" : "move";
    const inside = (e.target as HTMLElement).dataset.part !== undefined;
    drag.current = { mode, grab: mode === "end" ? m - (start + mins) : inside ? m - start : 0 };
    setHeld(lo);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!inside) move(snap(m));
  };
  const moveTo = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const m = snap(at(e.clientX) - d.grab);
    if (d.mode === "end") stretch(m);
    else move(m);
  };
  const up = () => {
    drag.current = null;
    setHeld(null);
  };
  const keys = (f: (n: number) => void, from: number) => (e: React.KeyboardEvent) => {
    const by = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    f(from + by);
  };
  const ticks = Array.from({ length: 9 }, (_, i) => i * 180).filter((t) => t >= lo && t < 1440);

  return (
    <div className="select-none">
      <div ref={ref} onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up} className="relative h-14 cursor-pointer touch-pan-y overflow-hidden border-y border-parchment/40">
        {ticks.map((t) => (
          <span key={t} className="pointer-events-none absolute inset-y-0 w-px bg-parchment/15" style={{ left: pct(t) }} />
        ))}
        {busy.map((b) => (
          <span
            key={b.id}
            title={`${b.title}, ${formatTime12(b.start)} – ${formatTime12(b.end)}`}
            className="pointer-events-none absolute inset-y-1.5 overflow-hidden border-l-2 border-parchment-muted bg-parchment/[0.12] px-1 pt-0.5 font-sans text-[13px] leading-tight text-parchment-dim"
            style={{ left: pct(toMinutes(b.start)), width: `${(blockMins(b) / span) * 100}%` }}
          >
            <span className="hidden sm:line-clamp-3">{b.title}</span>
          </span>
        ))}
        {nowMin >= lo && <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-gold" style={{ left: pct(nowMin) }} />}
        <span
          role="slider"
          tabIndex={0}
          aria-label="Start time"
          aria-valuemin={0}
          aria-valuemax={DAY_END}
          aria-valuenow={start}
          aria-valuetext={`${time(start)} to ${time(start + mins)}`}
          data-part="move"
          onKeyDown={keys(move, start)}
          className={cn("absolute inset-y-0 cursor-grab opacity-90 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-parchment active:cursor-grabbing", CATEGORY[category].dot)}
          style={{ left: pct(start), width: `${(mins / span) * 100}%`, minWidth: 12 }}
        >
          <span
            role="slider"
            tabIndex={0}
            aria-label="End time"
            aria-valuemin={start + STEP}
            aria-valuemax={DAY_END}
            aria-valuenow={start + mins}
            aria-valuetext={time(start + mins)}
            data-part="end"
            onKeyDown={keys(stretch, start + mins)}
            className="absolute inset-y-0 right-0 flex w-1/2 max-w-[14px] cursor-ew-resize items-center justify-center outline-none focus-visible:bg-parchment/40"
          >
            <span className="pointer-events-none h-5 w-0.5 bg-obsidian" />
          </span>
        </span>
      </div>
      <div className="relative h-5 font-sans text-[13px] tabular text-parchment-muted" aria-hidden>
        {ticks.map((t) => (
          <span key={t} className="absolute top-1" style={{ left: pct(t) }}>
            {time(t).replace(":00", "")}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Add a block by saying what it is: the day, time, length and kind are read from the words
 * or worked out from past blocks and the free time left, and each can be changed with a tap.
 */
export function BlockComposer({ blocks, date, edit, onSave, onClose }: { blocks: Block[]; date: string; edit?: Block; onSave: (b: Block, date: string) => void; onClose: () => void }) {
  const now = useNow(30_000) ?? new Date();
  const today = dayKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const read = (t: string): Parsed => (edit ? { title: t.trim() } : parseBlock(t, today, nowMin, date));

  const [text, setText] = useState(edit?.title ?? "");
  const [place, setPlace] = useState(edit?.place ?? "");
  const [set, setSet] = useState<Chosen>(edit ? { start: toMinutes(edit.start), mins: blockMins(edit), category: kindOf(edit), days: edit.date ? null : (edit.days ?? []) } : {});
  const [picking, setPicking] = useState(false);
  const others = edit ? blocks.filter((b) => b.id !== edit.id) : blocks;

  const said = read(text);
  const like = lastLike(others, said.title);
  const category = set.category ?? (like && kindOf(like)) ?? guessCategory(said.title);
  const days = set.days !== undefined ? set.days : (said.days ?? null);
  const on = said.date ?? date;
  const dates = datesFor(on, days ?? undefined);
  const wanted = set.mins ?? said.mins ?? (like ? blockMins(like) : 60);
  const after = !days && on === today ? Math.ceil((nowMin + 1) / STEP) * STEP : 0;
  const idea = suggestStart({ blocks: others, dates, mins: wanted, category, usual: like ? toMinutes(like.start) : undefined, after });
  const start = Math.max(0, Math.min(DAY_END - STEP, set.start ?? said.start ?? idea.start));
  const mins = Math.max(5, Math.min(DAY_END - start, wanted));
  const end = start + mins;
  const cutShort = !!said.overnight && set.mins === undefined && set.start === undefined;
  const guessed = set.start === undefined && said.start === undefined;
  const hit = clashes(others, dates, start, end);
  const free = freeSpans(others, dates, Math.max(6 * 60, after), DAY_END, Math.min(mins, 60)).slice(0, 5);
  const busy = [...new Map(dates.flatMap((d) => blocksOn(others, d)).map((b) => [b.id, b])).values()];
  const again = text.trim() || edit ? [] : recentTitles(blocks, 5);

  const change = (t: string) => {
    // newly typed details win over ones picked earlier
    const was = said;
    const next = read(t);
    setSet((s) => {
      const c = { ...s };
      if (next.start !== undefined && next.start !== was.start) delete c.start;
      if (next.mins !== undefined && next.mins !== was.mins) delete c.mins;
      if (next.days && next.days.join() !== was.days?.join()) delete c.days;
      return c;
    });
    setText(t);
  };
  const pick = (c: Chosen) => setSet((s) => ({ ...s, ...c }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!said.title) return;
    const b = filedAs({ ...edit, id: edit?.id ?? uid(), start: toHHMM(start), end: toHHMM(end), title: said.title, category }, category);
    delete b.date;
    delete b.days;
    delete b.place;
    if (place.trim()) b.place = place.trim();
    if (!days) {
      b.date = on;
      delete b.since;
    } else {
      if (days.length && days.length < 7) b.days = [...days].sort();
      // a new repeat starts now, so it doesn't count as missed on days before it existed
      if (!edit) b.since = on < today ? on : today;
    }
    // a repeating block lands on the first day it happens
    onSave(b, days ? (dates[0] ?? on) : on);
    onClose();
  };

  const weekdays = days?.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d));
  const some = picking || (!!days?.length && !weekdays);
  const starts = [...new Set([...Array.from({ length: 96 }, (_, i) => i * STEP), start])].sort((a, b) => a - b);
  const ends = [...new Set([...Array.from({ length: 32 }, (_, i) => start + (i + 1) * STEP), DAY_END, end])].filter((m) => m <= DAY_END).sort((a, b) => a - b);
  const picker = "cursor-pointer appearance-none border-0 border-b border-parchment/50 bg-transparent font-display text-[22px] font-bold tabular text-parchment outline-none hover:border-gold focus:border-gold [&>option]:bg-obsidian [&>option]:text-[15px] [&>option]:font-normal";

  return (
    <form onSubmit={save} onKeyDown={(e) => e.key === "Escape" && onClose()} className="mb-6 space-y-4 border-b border-parchment/40 pb-5">
      <div>
        <input autoFocus className="input text-[20px]" placeholder={edit ? "Title" : "Gym tomorrow 6–7pm"} aria-label={edit ? "Block title" : "What, and when if you know"} value={text} onChange={(e) => change(e.target.value)} />
        {again.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4">
            <span className="font-sans text-[13px] text-parchment-muted">Again?</span>
            {again.map((b) => (
              <Choice key={b.id} on={false} onClick={() => change(b.title)}>
                {b.title}
              </Choice>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-display text-[22px]">{days ? (!days.length ? "Every day" : weekdays ? "Mon–Fri" : WEEK_ORDER.filter((d) => days.includes(d)).map((d) => DAY_SHORT[d]).join(", ")) : on === today ? "Today" : `${DAY_SHORT[weekdayOf(on)]} ${prettyDate(on)}`},</span>
          <select aria-label="Starts" className={picker} value={start} onChange={(e) => pick({ start: +e.target.value, mins: Math.min(mins, DAY_END - +e.target.value) })}>
            {starts.map((m) => (
              <option key={m} value={m}>
                {time(m)}
              </option>
            ))}
          </select>
          <span aria-hidden>–</span>
          <select aria-label="Ends" className={picker} value={end} onChange={(e) => pick({ start, mins: +e.target.value - start })}>
            {ends.map((m) => (
              <option key={m} value={m}>
                {time(m)} ({length(m - start)})
              </option>
            ))}
          </select>
          {guessed && idea.why && <span className="font-sans text-[13px] text-parchment-muted">Picked for you: {idea.why}</span>}
        </div>
        <DayStrip busy={busy} start={start} mins={mins} category={category} nowMin={!days && on === today ? nowMin : -1} onChange={(s, m) => pick({ start: s, mins: m })} />
        {cutShort && (
          <p role="status" className="mt-2 text-[15px] text-gold">
            Blocks stop at midnight, so this one ends there. Add a second block for the hours after.
          </p>
        )}
        {hit.length > 0 && (
          <p role="status" className="mt-2 flex items-start gap-1.5 text-[15px] text-gold">
            <AlertTriangle size={15} className="mt-1 shrink-0" />
            <span>
              Overlaps {hit.slice(0, 2).map((b) => `${b.title} (${formatTime12(b.start)} – ${formatTime12(b.end)})`).join(" and ")}
              {hit.length > 2 ? ` and ${hit.length - 2} more` : ""}.
            </span>
          </p>
        )}
      </div>

      <div className="space-y-2">
        {free.length > 0 && (
          <Row label="Free">
            {free.map((f) => (
              <Choice key={f.from} on={start >= f.from && end <= f.to} onClick={() => pick({ start: f.from, mins: Math.min(mins, f.to - f.from) })}>
                {time(f.from)} – {f.to === DAY_END ? "midnight" : time(f.to)}
              </Choice>
            ))}
          </Row>
        )}
        <Row label="Length">
          {LENGTHS.map((m) => (
            <Choice key={m} on={mins === m} onClick={() => pick({ mins: m })}>
              {length(m)}
            </Choice>
          ))}
        </Row>
        <Row label="Kind">
          {(Object.keys(CATEGORY) as Category[]).map((c) => (
            <Choice key={c} on={category === c} onClick={() => pick({ category: c })}>
              <span className="flex items-center gap-1.5">
                <span className={cn("h-2 w-2 rounded-full", CATEGORY[c].dot)} />
                {CATEGORY[c].label}
              </span>
            </Choice>
          ))}
        </Row>
        <Row label="Repeats">
          <Choice on={!days && !picking} onClick={() => (setPicking(false), pick({ days: null }))}>
            Once
          </Choice>
          <Choice on={!!days && !days.length && !picking} onClick={() => (setPicking(false), pick({ days: [] }))}>
            Every day
          </Choice>
          <Choice on={!!weekdays && !picking} onClick={() => (setPicking(false), pick({ days: [1, 2, 3, 4, 5] }))}>
            Mon–Fri
          </Choice>
          <Choice on={some} onClick={() => (setPicking(true), pick({ days: days?.length ? days : [weekdayOf(on)] }))}>
            Some days
          </Choice>
        </Row>
        {some && (
          <Row label="On">
            {WEEK_ORDER.map((n) => (
              <Choice key={n} on={!!days?.includes(n)} onClick={() => pick({ days: days?.includes(n) ? (days.length > 1 ? days.filter((x) => x !== n) : days) : [...(days ?? []), n] })}>
                {DAY_SHORT[n]}
              </Choice>
            ))}
          </Row>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3 sm:flex-nowrap">
        <input className="input" placeholder="Place (optional)" aria-label="Place" value={place} onChange={(e) => setPlace(e.target.value)} />
        <button type="button" className="btn order-last shrink-0 px-2 text-parchment-dim sm:order-none hover:text-gold" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-gold shrink-0" type="submit" disabled={!said.title}>
          {edit ? "Save" : "Add block"}
        </button>
      </div>
      {edit && !edit.date && <p className="text-[14px] text-parchment-muted">This block repeats. Changes apply from today on.</p>}
    </form>
  );
}
