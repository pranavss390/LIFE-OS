"use client";

import { Pin, Trash2 } from "lucide-react";
import { useState } from "react";
import { Empty, focusField } from "@/components/ui/Empty";
import { dropItem } from "@/components/ui/Feedback";
import { cn } from "@/lib/utils";
import { useInbox } from "./jottings";
import type { Course } from "./store";

/** Jotted thoughts, waiting to be filed to a course as pages. */
export function Inbox({ courses, file, open }: { courses: Course[]; file: (text: string, courseId: string) => string | null; open: (pageId: string) => void }) {
  const { items, setItems, add } = useInbox();
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  const [filed, setFiled] = useState<{ page: string; course: string } | null>(null);
  const sorted = [...items].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  const save = () => {
    if (!text.trim()) return;
    add(text);
    setText("");
  };

  return (
    <div>
      <h2 className="font-display text-[34px] font-extrabold leading-none tracking-[-0.025em]">Inbox</h2>
      <p className="mt-2 text-parchment-dim">Thoughts you jotted down, ready to file to a course.</p>
      <textarea
        aria-label="New note"
        className="input mt-5 min-h-[84px] resize-y"
        placeholder="A thought, a citation, an errand…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
        }}
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="font-sans text-[13px] text-parchment-muted">Ctrl or ⌘ + Enter saves.</p>
        <button className="btn-gold" onClick={save} disabled={!text.trim()}>
          Save
        </button>
      </div>
      {filed && (
        <p role="status" className="mt-3 font-sans text-[14px] font-semibold">
          Filed to {filed.course}.{" "}
          <button className="underline underline-offset-4" onClick={() => open(filed.page)}>
            Open the page
          </button>
        </p>
      )}
      {failed && <p className="mt-3 text-sm text-oxblood-500">This device&apos;s storage is full, so that note stayed in the inbox. Export or delete some pages first.</p>}
      <div className="mt-6 border-t-2 border-parchment">
        {sorted.length === 0 ? (
          <div className="pt-4">
            <Empty art="note" title="Nothing waiting." action={{ label: "Jot something down", onClick: () => focusField("New note") }}>
              Write above, or press Jot at the top of any page.
            </Empty>
          </div>
        ) : (
          <ul className="divide-y divide-parchment/20">
            {sorted.map((n) => (
              <li key={n.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3.5">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="whitespace-pre-wrap break-words text-[17px] leading-snug">{n.text}</p>
                  <p className="mt-1 font-sans text-[13px] text-parchment-muted" suppressHydrationWarning>
                    {new Date(n.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                    {n.pinned && ", pinned"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  {courses.length > 0 && (
                    <select
                      aria-label="File to a course"
                      className="input h-9 w-auto max-w-[170px] py-0 font-sans text-[14px] font-semibold"
                      value=""
                      onChange={(e) => {
                        const page = file(n.text, e.target.value);
                        setFailed(!page);
                        setFiled(page ? { page, course: courses.find((c) => c.id === e.target.value)?.name ?? "" } : null);
                        if (page) setItems((all) => all.filter((x) => x.id !== n.id));
                      }}
                    >
                      <option value="" disabled>
                        File to…
                      </option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button className={cn("icon-btn", n.pinned && "text-gold")} aria-pressed={n.pinned} aria-label="Pin note" title={n.pinned ? "Unpin" : "Pin"} onClick={() => setItems((all) => all.map((x) => (x.id === n.id ? { ...x, pinned: !x.pinned } : x)))}>
                    <Pin size={15} />
                  </button>
                  <button className="icon-btn" aria-label="Delete note" title="Delete" onClick={() => dropItem("notes", n.id, n.text)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
