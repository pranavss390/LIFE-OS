"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, ListChecks, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty, focusField } from "@/components/ui/Empty";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { addDone, removeDoneRef } from "@/lib/done";
import { dropItem } from "@/components/ui/Feedback";
import { Struck, Tick } from "@/components/ui/Tick";
import { cn, uid } from "@/lib/utils";
import { alertAt, type Reminder } from "./reminderCore";

export type Priority = "A" | "B" | "C";
export interface Task {
  id: string;
  text: string;
  priority: Priority;
  done: boolean;
}

const PRIORITY: Record<Priority, string> = {
  A: "border-oxblood-500/60 bg-oxblood-700/30 text-parchment",
  B: "border-parchment/40 text-parchment",
  C: "border-racing-500/50 bg-racing-700/30 text-parchment-dim",
};


/** `onRemind` adds a bell to each open task; it is left out without Pro. */
export function PriorityTasks({ onRemind }: { onRemind?: (t: Task) => void }) {
  const [reminders] = useLocalStorage<Reminder[]>("reminders", []);
  const reminderOf = (id: string) => reminders.filter((r) => r.taskId === id && !r.fired).sort((a, b) => alertAt(a) - alertAt(b))[0];
  const [tasks, setTasks] = useLocalStorage<Task[]>("tasks", []);
  const [text, setText] = useState("");
  const tickedAt = useRef(0);
  const [priority, setPriority] = useState<Priority>("A");

  const sorted = [...tasks].sort((a, b) => Number(a.done) - Number(b.done) || a.priority.localeCompare(b.priority));
  const done = tasks.filter((t) => t.done).length;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setTasks((t) => [{ id: uid(), text: text.trim(), priority, done: false }, ...t]);
    setText("");
  };

  return (
    <Panel
      title="To do"
      eyebrow="Most important first"
      icon={ListChecks}
      delay={0.05}
      action={
        <span className="text-xs tabular text-parchment-muted">
          {done}/{tasks.length}
        </span>
      }
    >
      <ProgressBar value={tasks.length ? done / tasks.length : 0} tone="green" className="mb-4" />
      <form onSubmit={add} className="mb-4 flex gap-2">
        <div className="flex shrink-0 rounded-lg border border-parchment/10 p-0.5">
          {(["A", "B", "C"] as Priority[]).map((p) => (
            <button
              key={p}
              type="button"
              aria-label={`Priority ${p}`}
              aria-pressed={priority === p}
              onClick={() => setPriority(p)}
              className={cn(
                "h-8 w-7 rounded-md font-display text-sm transition",
                priority === p ? "bg-gold text-obsidian" : "text-parchment-muted hover:text-parchment",
              )}
            >
              {p}
            </button>
          ))}
        </div>
        <input className="input" placeholder="Add a task and press Enter" aria-label="Add a task" value={text} onChange={(e) => setText(e.target.value)} />
      </form>

      {sorted.length === 0 ? (
        <Empty art="list" title="Nothing on the list." action={{ label: "Add your first task", onClick: () => focusField("Add a task") }}>
          Start with the one thing that matters most today.
        </Empty>
      ) : (
        <ul className="space-y-1.5">
          <AnimatePresence initial={false}>
            {sorted.map((t) => (
              <motion.li
                key={t.id}
                layout
                // let the pen stroke finish before the list re-sorts
                transition={{ duration: 0.25, delay: Date.now() - tickedAt.current < 100 ? 0.3 : 0 }}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="group flex items-center gap-3 px-2 py-1.5 hover:bg-parchment/[0.05]"
              >
                <button
                  onClick={() => {
                    tickedAt.current = Date.now();
                    if (t.done) removeDoneRef(t.id);
                    else addDone({ kind: "task", title: t.text, refId: t.id });
                    setTasks((all) => all.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)));
                  }}
                  aria-label={t.done ? "Mark incomplete" : "Mark complete"}
                  className="relative shrink-0 after:absolute after:-inset-2.5 after:content-['']"
                >
                  <Tick on={t.done} />
                </button>
                <span className={cn("chip font-display", PRIORITY[t.priority])}>{t.priority}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[16px] leading-snug", t.done && "text-parchment-muted")}>
                    <Struck on={t.done}>{t.text}</Struck>
                  </span>
                  {!t.done && onRemind && reminderOf(t.id) && (
                    <span className="mt-0.5 block font-sans text-[13px] text-parchment-muted" suppressHydrationWarning>
                      Reminder {new Date(alertAt(reminderOf(t.id))).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </span>
                  )}
                </span>
                {!t.done && onRemind && (
                  <button className="icon-btn transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0" aria-label={`Set a reminder for ${t.text}`} title="Set a reminder" onClick={() => onRemind(t)}>
                    <Bell size={14} />
                  </button>
                )}
                <button
                  className="icon-btn transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                  aria-label="Delete task"
                  onClick={() => dropItem("tasks", t.id, t.text)}
                >
                  <Trash2 size={14} />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </Panel>
  );
}
