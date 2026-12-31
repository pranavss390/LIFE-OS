"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Gavel, Library, Lock, Plus, Search } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { ask, dropItem } from "@/components/ui/Feedback";
import { cn, uid } from "@/lib/utils";
import { FiracDialog, type FiracResult } from "@/components/ai/FiracDialog";
import { LockedModule, usePro } from "@/components/pro/Pro";
import { Citations, type Citation } from "./Citations";
import { firacToBlocks, oldFiracToBlocks, type BriefFirac } from "@/lib/firac";

export type Status = "to-brief" | "briefed" | "reviewed";

export interface Brief {
  id: string;
  name: string;
  citation: string;
  course: string;
  facts: string;
  issue: string;
  holding: string;
  reasoning: string;
  status: Status;
  /** older separate FIRAC box; moved into the four blocks above and then removed */
  firac?: BriefFirac;
}

const STATUS: Record<Status, { label: string; cls: string }> = {
  "to-brief": { label: "To brief", cls: "border-oxblood-500/50 text-oxblood-500" },
  briefed: { label: "Briefed", cls: "border-parchment/50 text-parchment" },
  reviewed: { label: "Reviewed", cls: "border-racing-500/60 text-racing-500" },
};
const NEXT: Record<Status, Status> = { "to-brief": "briefed", briefed: "reviewed", reviewed: "to-brief" };


type Filter = Status | "all" | "authorities";

/** Authorities stay a Pro section; without a pass their filter shows this lock. */
const AUTHORITIES = {
  id: "citations",
  label: "Authorities",
  icon: Library,
  blurb: "Your private repository of citations and why they matter.",
  Component: () => <></>,
};

const FIELDS: { key: keyof Pick<Brief, "facts" | "issue" | "holding" | "reasoning">; label: string }[] = [
  { key: "facts", label: "Facts" },
  { key: "issue", label: "Issue" },
  { key: "holding", label: "Holding" },
  { key: "reasoning", label: "Reasoning" },
];

const HINT: Record<string, string> = {
  Facts: "What happened, in a few lines",
  Issue: "The question the court had to answer",
  Holding: "What the court decided",
  Reasoning: "Why it decided that",
};

/** A text box that grows to fit what's in it, so long notes never need a scrollbar. */
function GrowArea({ label, holding, value, onChange }: { label: string; holding?: boolean; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 1 + "px";
  };
  useLayoutEffect(fit, [value]);
  useEffect(() => {
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={label}
      placeholder={HINT[label]}
      // the holding is the one line to remember, so it is set as a headline
      className={cn(
        "mt-1 block w-full resize-none overflow-hidden border-0 border-b border-transparent bg-transparent p-0 pb-1 outline-none placeholder:text-parchment-muted hover:border-parchment/30 focus:border-gold",
        holding ? "font-headline text-[30px] leading-[1.06] text-gold md:text-[40px]" : "text-[19px] leading-[1.5] md:text-[20px]",
      )}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** Case briefs and authorities in one place: one search, one row of filters. */
export function CaseBriefs() {
  const { isPro, status: proStatus } = usePro();
  const [briefs, setBriefs, { hydrated }] = useLocalStorage<Brief[]>("briefs", []);
  const [cites, setCites] = useLocalStorage<Citation[]>("citations", []);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [firacFor, setFiracFor] = useState<string | null>(null);

  // Old links and bookmarks to the separate Authorities section open its filter
  useEffect(() => {
    const read = () => {
      if (window.location.hash === "#studies-citations") setFilter("authorities");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  // Earlier versions had a separate FIRAC box. Fold its text into the four blocks, then drop it.
  useEffect(() => {
    if (!hydrated || !briefs.some((b) => b.firac)) return;
    setBriefs((all) =>
      all.map((b) => {
        if (!b.firac) return b;
        const m = oldFiracToBlocks(b.firac);
        const join = (cur: string, add: string) => (!add.trim() ? cur : !cur.trim() ? add : cur.includes(add) ? cur : `${cur}\n\n${add}`);
        const { firac: _old, ...rest } = b;
        void _old;
        return { ...rest, facts: join(b.facts, m.facts), issue: join(b.issue, m.issue), holding: join(b.holding, m.holding), reasoning: join(b.reasoning, m.reasoning) };
      }),
    );
  }, [hydrated, briefs, setBriefs]);

  const update = (id: string, patch: Partial<Brief>) => setBriefs((all) => all.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const add = () => {
    const b: Brief = { id: uid(), name: "Untitled case", citation: "", course: "", facts: "", issue: "", holding: "", reasoning: "", status: "to-brief" };
    setBriefs((all) => [b, ...all]);
    setQuery("");
    setFilter("all");
    setOpen(b.id);
  };

  const applyFirac = ({ firac }: FiracResult) => {
    const id = firacFor;
    setFiracFor(null);
    if (!id || !firac) return;
    const b = briefs.find((x) => x.id === id);
    if (!b) return;
    const m = firacToBlocks(firac);
    update(id, {
      ...m,
      ...(b.name === "Untitled case" && firac.caseName ? { name: firac.caseName } : {}),
      ...(!b.citation && firac.citation ? { citation: firac.citation } : {}),
    });
  };

  const visible = briefs.filter(
    (b) =>
      (filter === "all" || b.status === filter) &&
      `${b.name} ${b.citation} ${b.course}`.toLowerCase().includes(query.toLowerCase()),
  );
  const showBriefs = filter !== "authorities";
  const showAuthorities = isPro && (filter === "all" || filter === "authorities");
  const total = briefs.length + (isPro ? cites.length : 0);
  const counts = (s: Status) => briefs.filter((b) => b.status === s).length;

  return (
    <Panel
      icon={Gavel}
      action={
        <div className="flex flex-wrap justify-end gap-2">
          {isPro && (
            <button className="btn-ghost" onClick={() => setFilter("authorities")}>
              <Plus size={15} /> Authority
            </button>
          )}
          <button className="btn-gold" onClick={add}>
            <Plus size={15} /> Case
          </button>
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="relative min-w-[180px] flex-1 basis-full sm:basis-0">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-parchment-muted" />
          <input className="input pl-8" aria-label="Search cases and authorities" placeholder="Search cases, citations, courses, notes" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {(["all", "to-brief", "briefed", "reviewed", "authorities"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            aria-pressed={filter === s}
            className="pick"
          >
            {s === "all" ? `All ${total}` : s === "authorities" ? `Authorities${isPro ? ` ${cites.length}` : ""}` : `${STATUS[s].label} ${counts(s)}`}
            {s === "authorities" && !isPro && proStatus !== "checking" && <Lock size={10} aria-label="Pro" />}
          </button>
        ))}
      </div>

      {!showBriefs ? null : visible.length === 0 ? (
        briefs.length ? (
          <Empty>No cases match.</Empty>
        ) : (
          <Empty art="scales" title="No cases yet." action={{ label: "Add your first case", onClick: add }}>
            Add one and brief it as you read.
          </Empty>
        )
      ) : (
        <ul className="mt-3">
          {visible.map((b) => {
            const isOpen = open === b.id;
            return (
              <motion.li layout="position" key={b.id} className="overflow-hidden">
                <div className="flex items-baseline gap-6 py-3.5">
                  <button className="group flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : b.id)}>
                    <div className="min-w-0">
                      <p className={cn("font-headline leading-[0.98] transition-[font-size] duration-200 group-hover:text-gold [overflow-wrap:anywhere]", isOpen ? "text-[clamp(40px,6.4vw,84px)]" : "text-[27px]")}>{b.name.trim() || "Untitled case"}</p>
                      <p className="font-sans truncate text-xs text-parchment-muted">
                        {b.citation || "No citation"}
                        {b.course && ` · ${b.course}`}
                      </p>
                    </div>
                  </button>
                  <button
                    className={cn("chip tap shrink-0", STATUS[b.status].cls)}
                    title="Click to advance status"
                    onClick={() => update(b.id, { status: NEXT[b.status] })}
                  >
                    {STATUS[b.status].label}
                  </button>
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3 }}
                    >
                      <div className="grid gap-x-14 gap-y-8 pb-14 pt-6 lg:grid-cols-[220px_1fr]">
                        <div className="space-y-4">
                          <input aria-label="Case name" className="input" value={b.name} onChange={(e) => update(b.id, { name: e.target.value })} onBlur={() => !b.name.trim() && update(b.id, { name: "Untitled case" })} placeholder="Case name" />
                          <input aria-label="Citation" className="input" value={b.citation} onChange={(e) => update(b.id, { citation: e.target.value })} placeholder="Citation" />
                          <input aria-label="Course" className="input" value={b.course} onChange={(e) => update(b.id, { course: e.target.value })} placeholder="Course" />
                          <div className="flex flex-col items-start gap-4 pt-3">
                            <button
                              className="link text-left"
                              title="Read a case PDF or pasted text and fill Facts, Issue, Holding and Reasoning"
                              onClick={async () => {
                                if ((b.facts || b.issue || b.holding || b.reasoning).trim() && !(await ask("Replace what you wrote?", "The Facts, Issue, Holding and Reasoning will be written again by the AI.", "Replace", "Keep mine"))) return;
                                setFiracFor(b.id);
                              }}
                            >
                              Fill from PDF or text
                            </button>
                            <button className="link" onClick={() => dropItem("briefs", b.id, b.name || "Untitled brief")}>
                              Remove brief
                            </button>
                          </div>
                        </div>
                        <div className="max-w-[720px] space-y-7">
                          {FIELDS.map((f) => (
                            <label key={f.key} className="block">
                              <span className="font-sans text-[14px] font-semibold">{f.label}</span>
                              <GrowArea label={f.label} holding={f.key === "holding"} value={b[f.key]} onChange={(v) => update(b.id, { [f.key]: v })} />
                            </label>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </ul>
      )}
      {showAuthorities && (
        <Citations items={cites} setItems={setCites} query={query} adding={filter === "authorities"} heading={filter === "all"} />
      )}
      {filter === "authorities" && !isPro && proStatus !== "checking" && <div className="pt-4"><LockedModule mod={AUTHORITIES} /></div>}
      {firacFor && <FiracDialog mode="brief" onResult={applyFirac} onClose={() => setFiracFor(null)} />}
    </Panel>
  );
}
