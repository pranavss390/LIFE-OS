"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Gavel, Library, Lock, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cn, uid } from "@/lib/utils";
import { FiracDialog, type FiracResult } from "@/components/ai/FiracDialog";
import { LockedModule, usePro } from "@/components/pro/Pro";
import { CITATION_SEED, Citations, type Citation } from "./Citations";
import { firacToBlocks, oldFiracToBlocks, type BriefFirac } from "@/lib/firac";

type Status = "to-brief" | "briefed" | "reviewed";

interface Brief {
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
  briefed: { label: "Briefed", cls: "border-gold/50 text-gold" },
  reviewed: { label: "Reviewed", cls: "border-racing-500/60 text-racing-500" },
};
const NEXT: Record<Status, Status> = { "to-brief": "briefed", briefed: "reviewed", reviewed: "to-brief" };

const SEED: Brief[] = [
  {
    id: "c1",
    name: "Hadley v Baxendale",
    citation: "(1854) 9 Exch 341",
    course: "Contracts",
    facts: "Mill's crankshaft broke; carrier delayed delivery of the shaft to the engineers, and the mill stood idle.",
    issue: "Are lost profits recoverable where the carrier was not told the mill would be idle?",
    holding: "No. Damages limited to those arising naturally, or in the reasonable contemplation of both parties at contracting.",
    reasoning: "Foreseeability as the limit on contractual damages; special circumstances must be communicated.",
    status: "briefed",
  },
  {
    id: "c2",
    name: "Donoghue v Stevenson",
    citation: "[1932] AC 562",
    course: "Torts",
    facts: "Snail allegedly found in an opaque bottle of ginger beer; consumer fell ill.",
    issue: "Does a manufacturer owe a duty of care to the ultimate consumer absent contract?",
    holding: "Yes — the neighbour principle.",
    reasoning: "One must take reasonable care to avoid acts or omissions that can reasonably be foreseen to injure one's neighbour.",
    status: "reviewed",
  },
  { id: "c3", name: "Palsgraf v Long Island R.R.", citation: "248 N.Y. 339 (1928)", course: "Torts", facts: "", issue: "", holding: "", reasoning: "", status: "to-brief" },
];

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

/** A text box that grows to fit what's in it, so long notes never need a scrollbar. */
function GrowArea({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 2 + "px";
  };
  useLayoutEffect(fit, [value]);
  useEffect(() => {
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return <textarea ref={ref} aria-label={label} className="input mt-1 min-h-[170px] resize-y overflow-hidden font-serif text-[15px] leading-relaxed" value={value} onChange={(e) => onChange(e.target.value)} />;
}

/** Case briefs and authorities in one place: one search, one row of filters. */
export function CaseBriefs() {
  const { isPro, status: proStatus } = usePro();
  const [briefs, setBriefs, { hydrated }] = useLocalStorage<Brief[]>("briefs", SEED);
  const [cites, setCites] = useLocalStorage<Citation[]>("citations", CITATION_SEED);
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
      title="The Casebook"
      eyebrow="Briefs · Authorities"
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
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1 basis-full sm:basis-0">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-parchment-muted" />
          <input className="input pl-8" aria-label="Search cases and authorities" placeholder="Search cases, citations, courses, notes" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {(["all", "to-brief", "briefed", "reviewed", "authorities"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            aria-pressed={filter === s}
            className={cn(
              "chip transition",
              filter === s ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-muted hover:text-parchment",
            )}
          >
            {s === "all" ? `All ${total}` : s === "authorities" ? `Authorities${isPro ? ` ${cites.length}` : ""}` : `${STATUS[s].label} ${counts(s)}`}
            {s === "authorities" && !isPro && proStatus !== "checking" && <Lock size={10} aria-label="Pro" />}
          </button>
        ))}
      </div>

      {!showBriefs ? null : visible.length === 0 ? (
        <Empty>No cases match.</Empty>
      ) : (
        <ul className="space-y-2">
          {visible.map((b) => {
            const isOpen = open === b.id;
            return (
              <motion.li layout key={b.id} className="overflow-hidden rounded-xl border border-parchment/[0.08] bg-obsidian-950/30">
                <div className="flex items-center gap-3 px-4 py-3">
                  <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpen(isOpen ? null : b.id)}>
                    <motion.span animate={{ rotate: isOpen ? 0 : -90 }} className="text-gold/60">
                      <ChevronDown size={16} />
                    </motion.span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-lg italic leading-tight">{b.name}</p>
                      <p className="truncate text-xs text-parchment-muted">
                        {b.citation || "No citation"}
                        {b.course && ` · ${b.course}`}
                      </p>
                    </div>
                  </button>
                  <button
                    className={cn("chip shrink-0", STATUS[b.status].cls)}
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
                      <div className="space-y-3 border-t border-parchment/[0.08] px-4 py-4">
                        <div className="grid gap-2 sm:grid-cols-3">
                          <input className="input font-display italic" value={b.name} onChange={(e) => update(b.id, { name: e.target.value })} placeholder="Case name" />
                          <input className="input" value={b.citation} onChange={(e) => update(b.id, { citation: e.target.value })} placeholder="Citation" />
                          <input className="input" value={b.course} onChange={(e) => update(b.id, { course: e.target.value })} placeholder="Course" />
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          {FIELDS.map((f) => (
                            <label key={f.key} className="block">
                              <span className="eyebrow">{f.label}</span>
                              <GrowArea label={f.label} value={b[f.key]} onChange={(v) => update(b.id, { [f.key]: v })} />
                            </label>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            className="btn-ghost text-xs"
                            title="Read a case PDF or pasted text and fill Facts, Issue, Holding and Reasoning"
                            onClick={() => {
                              if ((b.facts || b.issue || b.holding || b.reasoning).trim() && !confirm("Replace the Facts, Issue, Holding and Reasoning with AI-written text?")) return;
                              setFiracFor(b.id);
                            }}
                          >
                            <Sparkles size={13} /> Fill from PDF or text
                          </button>
                          <button className="btn-ghost text-xs" onClick={() => setBriefs((all) => all.filter((x) => x.id !== b.id))}>
                            <Trash2 size={13} /> Remove brief
                          </button>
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
