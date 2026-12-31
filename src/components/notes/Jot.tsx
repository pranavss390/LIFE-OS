"use client";

import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { alertAt, needsServer, saveServerReminder, type Reminder } from "@/components/command/reminderCore";
import type { Task } from "@/components/command/PriorityTasks";
import { useAuth } from "@/components/auth/Auth";
import { usePro } from "@/components/pro/Pro";
import { putBack, undoBar } from "@/components/ui/Feedback";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { useNow } from "@/hooks/useNow";
import { get, put } from "@/lib/aiStore";
import { blockOf, readLine, spell, type Line } from "@/lib/firstLine";
import { atHalf } from "@/lib/front";
import { addDays, DAY_LONG, parseKey, type Block } from "@/lib/plan";
import { clashes, datesFor, freeSpans, lastLike } from "@/lib/quickBlock";
import { cn, dayKey, uid } from "@/lib/utils";
import type { Jotting } from "./jottings";

type Kind = "todo" | "plan" | "note" | "reminder" | "class";
const NAMES: Record<Kind, string> = { todo: "A thing to do", plan: "Time on your schedule", note: "A note", reminder: "A reminder", class: "A class" };
const ORDER: Kind[] = ["todo", "plan", "note", "reminder", "class"];
const LONG = 90; // more than a line is something to keep, not something to do

const dayName = (key: string, today: string) =>
  key === today ? "Today" : key === addDays(today, 1) ? "Tomorrow" : parseKey(key).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

/** "Tomorrow" and "Every Tuesday" inside a sentence; a named weekday keeps its capital. */
const lower = (s: string) => s.replace(/^(Today|Tomorrow|Every)/, (w) => w.toLowerCase());

function whenOf(line: Line, today: string) {
  const day = line.days ? (!line.days.length || line.days.length === 7 ? "Every day" : `Every ${line.days.map((d) => DAY_LONG[d]).join(", ")}`) : dayName(line.date, today);
  return line.start === undefined ? day : `${day}, ${atHalf(line.start)}`;
}

/** One line does everything: type it as you would text a friend, see how Sepra reads it, and add it. */
export function JotButton() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex h-10 items-center gap-1.5 px-2 font-sans text-[14px] font-semibold text-parchment transition-colors hover:text-gold">
        <Plus size={16} /> Jot
      </button>
      {open && createPortal(<Jot onClose={close} />, document.body)}
    </>
  );
}

let unfinished = ""; // closing by mistake must not lose what was typed

function Jot({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState(unfinished);
  const [picked, setPicked] = useState<Kind | null>(null);
  const [error, setError] = useState("");
  const now = useNow(30_000);
  const { isPro, openDialog } = usePro();
  const { session } = useAuth();
  const field = useRef<HTMLTextAreaElement>(null);
  const box = useDialogFocus<HTMLDivElement>(true);

  useEffect(() => {
    field.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const today = now ? dayKey(now) : "";
  const read = now ? readLine(text, now) : null;
  const said = text.trim();
  const blocks = get<Block[]>("schedule", []);
  const like = read ? lastLike(blocks, read.title) : undefined;
  const timed = read?.start !== undefined;
  const guess: Kind = said.length > LONG || said.includes("\n") ? "note" : !timed ? "todo" : read!.category === "class" || (like && like.kind === "class") ? "class" : "plan";
  const kind = picked ?? guess;
  const needsTime = !timed && (kind === "plan" || kind === "reminder" || kind === "class");
  const ready = !!said && (kind === "note" || !!read) && !needsTime;
  const clash = timed && (kind === "plan" || kind === "class") ? clashes(blocks, datesFor(read!.date, read!.days), read!.start!, read!.end!)[0] : undefined;

  // the longest open stretches of that day, so a day with no time, or a clash, has somewhere to go
  const free =
    read && !read.days && (kind === "plan" || kind === "class") && (needsTime || clash)
      ? freeSpans(blocks, [read.date], read.date === today && now ? Math.max(480, now.getHours() * 60 + now.getMinutes()) : 480, 1320, 60)
          .sort((a, b) => b.to - b.from - (a.to - a.from))
          .slice(0, 2)
          .sort((a, b) => a.from - b.from)
      : [];

  const change = (t: string) => {
    unfinished = t;
    setText(t);
    setError("");
  };

  const add = () => {
    if (!ready || !read) return;
    const drop = (key: string, id: string) => put(key, get<{ id: string }[]>(key, []).filter((x) => x.id !== id));
    const file = <T extends { id: string }>(key: string, item: T, first: boolean, told: string) => {
      putBack(key, item, first ? 0 : Infinity);
      undoBar(told, () => drop(key, item.id));
    };
    const title = read.title;
    try {
      if (kind === "note") file<Jotting>("notes", { id: uid(), text: said, createdAt: new Date().toISOString(), pinned: false }, true, "Kept in your Notes inbox");
      else if (kind === "todo") {
        // the list has no dates, so the day goes in the words, spelled out: "tomorrow" is wrong by the morning
        const on = read.date === today ? "" : `, ${parseKey(read.date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`;
        const words = read.days ? said : `${title}${on}${timed ? `${on ? "" : ","} ${atHalf(read.start!)}` : ""}`;
        file<Task>("tasks", { id: uid(), text: words, priority: "A", done: false }, true, `“${words}” is on your list`);
      } else if (kind === "reminder") {
        if (!isPro) return openDialog();
        const due = parseKey(read.date);
        due.setHours(0, read.start!, 0, 0);
        const every = read.days ? (read.days.length === 1 ? "weekly" : "daily") : "none";
        if (read.days?.length === 1) while (due.getDay() !== read.days[0]) due.setDate(due.getDate() + 1);
        const r: Reminder = { id: uid(), title, note: "", dueAt: due.toISOString(), channel: "push", repeat: every, fired: false, lead: 0, alert: true, hook: false, email: false };
        if (alertAt(r) <= Date.now() && every === "none") return setError("That time has already gone. Say a later one, or “tomorrow”.");
        file("reminders", r, false, `Reminder set for ${lower(whenOf(read, today))}`);
        if (session && needsServer(r)) void saveServerReminder(r);
      } else file("schedule", blockOf({ ...read, category: kind === "class" ? "class" : read.category }), false, `“${title}” is on your schedule, ${lower(whenOf(read, today))}`);
    } catch (e) {
      return setError(e instanceof Error ? e.message : "That could not be saved.");
    }
    unfinished = "";
    onClose();
  };

  const rows: [string, string][] = !read
    ? []
    : [
        ["What", kind === "note" ? "Your words, as they are" : read.title],
        ["Kept as", NAMES[kind]],
        ...(kind === "note" || (kind === "todo" && !timed && !read.days && read.date === today) ? [] : [["When", whenOf(read, today)] as [string, string]]),
        ...(kind === "plan" || kind === "class" ? (timed ? [["For", spell(read.end! - read.start!)] as [string, string]] : []) : []),
        ...(free.length ? [["Free that day", free.map((s) => `${atHalf(s.from)} to ${atHalf(s.to)}`).join(", ")] as [string, string]] : []),
      ];
  const size = text.length <= 24 ? "text-[44px]" : text.length <= 60 ? "text-[34px]" : "text-[25px]";

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/60 md:px-4 md:pt-[9vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="jot-title" data-lenis-prevent className="jot-in h-[100dvh] w-full overflow-y-auto bg-obsidian px-4 pb-8 pt-4 md:h-auto md:max-h-[82vh] md:max-w-[620px] md:border-[1.5px] md:border-parchment md:px-8 md:pt-6">
        <div className="flex items-center justify-between">
          <h2 id="jot-title" className="font-headline text-[30px] font-normal leading-none">
            Jot
          </h2>
          <button type="button" className="min-h-11 px-1 font-sans text-[15px] font-semibold hover:text-gold" onClick={onClose}>
            Close
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <label htmlFor="jot-line" className="mt-5 block font-sans text-[15px] text-parchment-dim">
            Type it as you would to a friend
          </label>
          <div className={cn("relative mt-2 border-b-[3px] border-parchment pb-3 font-headline leading-[1.04]", size)}>
            <span aria-hidden className="invisible block min-h-[1.04em] whitespace-pre-wrap [overflow-wrap:anywhere]">
              {`${text || "Torts memo friday 5pm"}\u200b`}
            </span>
            <textarea
              id="jot-line"
              ref={field}
              rows={1}
              enterKeyHint="done"
              placeholder="Torts memo friday 5pm"
              value={text}
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                add();
              }}
              className="absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent p-0 text-parchment caret-gold outline-none [font:inherit] [overflow-wrap:anywhere] placeholder:text-parchment-muted/50"
            />
          </div>

          <div className="min-h-[190px]">
            {said && read ? (
              <>
                <p className="mt-5 font-sans text-[15px] text-parchment-dim">Sepra reads this as</p>
                <dl aria-live="polite" className="divide-y divide-parchment/25 border-b border-parchment/25">
                  {rows.map(([k, v]) => (
                    <div key={k} className="flex items-baseline justify-between gap-6 py-3">
                      <dt className="shrink-0 font-sans text-[15px] text-parchment-dim">{k}</dt>
                      <dd className="line-clamp-2 text-right text-[20px] leading-tight [overflow-wrap:anywhere]">{v}</dd>
                    </div>
                  ))}
                </dl>
                {clash && <p className="mt-3 font-sans text-[14px] text-gold">{clash.title} is already there. You can still add it.</p>}
                {needsTime && <p className="mt-3 font-sans text-[14px] text-parchment-dim">Add a time to the line, like “at 5”, and it can be {NAMES[kind].toLowerCase()}.</p>}
              </>
            ) : (
              <p className="mt-5 text-[18px] leading-snug text-parchment-dim">A class every Tuesday at 10. A call to make. A thought from a lecture. Say when, if it has a time, and Sepra finds its place.</p>
            )}
            {error && (
              <p role="alert" className="mt-3 font-sans text-[14px] text-oxblood-500">
                {error}
              </p>
            )}
          </div>

          <button type="submit" className="btn btn-gold mt-5 min-h-[52px] w-full text-[16px]" disabled={!ready}>
            Add it
          </button>
        </form>
        {said && read && (
          <div className="mt-5">
            <p id="jot-as" className="font-sans text-[15px] text-parchment-dim">
              Or keep it as
            </p>
            <div role="group" aria-labelledby="jot-as" className="mt-1 flex flex-wrap gap-x-6">
              {ORDER.filter((k) => k !== kind).map((k) => (
                <button key={k} type="button" className="link min-h-11" onClick={() => (setPicked(k), field.current?.focus())}>
                  {NAMES[k]}
                  {k === "reminder" && !isPro ? " (Pro)" : ""}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
