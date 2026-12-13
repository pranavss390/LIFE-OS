"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Gavel, Plus, Scale, Search, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cn, uid } from "@/lib/utils";
import { FiracDialog, type FiracResult } from "@/components/ai/FiracDialog";
import { EMPTY_FIRAC, firacToBrief, type BriefFirac } from "@/lib/firac";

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
  /** optional short FIRAC */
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

const FIELDS: { key: keyof Pick<Brief, "facts" | "issue" | "holding" | "reasoning">; label: string }[] = [
  { key: "facts", label: "Facts" },
  { key: "issue", label: "Issue" },
  { key: "holding", label: "Holding" },
  { key: "reasoning", label: "Reasoning" },
];

const FIRAC_FIELDS: { key: keyof BriefFirac; label: string }[] = [
  { key: "facts", label: "Facts" },
  { key: "issue", label: "Issue" },
  { key: "rule", label: "Rule" },
  { key: "application", label: "Application" },
  { key: "conclusion", label: "Conclusion" },
];
const hasFirac = (b: Brief) => !!b.firac && Object.values(b.firac).some((v) => v.trim());

export function CaseBriefs() {
  const [briefs, setBriefs] = useLocalStorage<Brief[]>("briefs", SEED);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Status | "all">("all");
  const [firacFor, setFiracFor] = useState<string | null>(null);
  const [firacShown, setFiracShown] = useState<Record<string, boolean>>({});

  const update = (id: string, patch: Partial<Brief>) => setBriefs((all) => all.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const add = () => {
    const b: Brief = { id: uid(), name: "Untitled case", citation: "", course: "", facts: "", issue: "", holding: "", reasoning: "", status: "to-brief" };
    setBriefs((all) => [b, ...all]);
    setOpen(b.id);
  };

  const applyFirac = ({ firac }: FiracResult) => {
    const id = firacFor;
    if (!firac) return;
    setFiracFor(null);
    if (!id) return;
    const b = briefs.find((x) => x.id === id);
    if (!b) return;
    update(id, {
      firac: firacToBrief(firac),
      ...(b.name === "Untitled case" && firac.caseName ? { name: firac.caseName } : {}),
      ...(!b.citation && firac.citation ? { citation: firac.citation } : {}),
    });
    setFiracShown((m) => ({ ...m, [id]: true }));
  };

  const visible = briefs.filter(
    (b) =>
      (filter === "all" || b.status === filter) &&
      `${b.name} ${b.citation} ${b.course}`.toLowerCase().includes(query.toLowerCase()),
  );
  const counts = (s: Status) => briefs.filter((b) => b.status === s).length;

  return (
    <Panel
      title="Case Briefs"
      eyebrow="Facts · Issue · Holding · Reasoning"
      icon={Gavel}
      action={
        <button className="btn-gold" onClick={add}>
          <Plus size={15} /> Case
        </button>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-parchment-muted" />
          <input className="input pl-8" placeholder="Search cases, citations, courses" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {(["all", "to-brief", "briefed", "reviewed"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={cn(
              "chip transition",
              filter === s ? "border-gold bg-gold/15 text-gold-light" : "border-gold/15 text-parchment-muted hover:text-parchment",
            )}
          >
            {s === "all" ? `All ${briefs.length}` : `${STATUS[s].label} ${counts(s)}`}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <Empty>No cases match.</Empty>
      ) : (
        <ul className="space-y-2">
          {visible.map((b) => {
            const isOpen = open === b.id;
            return (
              <motion.li layout key={b.id} className="overflow-hidden rounded-xl border border-gold/10 bg-obsidian-950/30">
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
                  {hasFirac(b) && <span className="chip hidden shrink-0 border-gold/25 text-parchment-muted sm:inline-flex">FIRAC</span>}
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
                      <div className="space-y-3 border-t border-gold/10 px-4 py-4">
                        <div className="grid gap-2 sm:grid-cols-3">
                          <input className="input font-display italic" value={b.name} onChange={(e) => update(b.id, { name: e.target.value })} placeholder="Case name" />
                          <input className="input" value={b.citation} onChange={(e) => update(b.id, { citation: e.target.value })} placeholder="Citation" />
                          <input className="input" value={b.course} onChange={(e) => update(b.id, { course: e.target.value })} placeholder="Course" />
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          {FIELDS.map((f) => (
                            <label key={f.key} className="block">
                              <span className="eyebrow">{f.label}</span>
                              <textarea
                                className="input mt-1 min-h-[72px] resize-y font-serif text-[15px]"
                                value={b[f.key]}
                                onChange={(e) => update(b.id, { [f.key]: e.target.value })}
                              />
                            </label>
                          ))}
                        </div>
                        <div className="rounded-xl border border-gold/10">
                          <div className="flex items-center justify-between gap-2 px-3 py-2">
                            <button
                              className="flex items-center gap-2 text-left text-sm text-parchment-dim hover:text-parchment"
                              aria-expanded={!!(firacShown[b.id] ?? hasFirac(b))}
                              onClick={() => setFiracShown((m) => ({ ...m, [b.id]: !(m[b.id] ?? hasFirac(b)) }))}
                            >
                              <Scale size={14} className="text-gold/70" />
                              <span className="eyebrow">Short FIRAC</span>
                              <span className="text-[11px] text-parchment-muted">optional</span>
                            </button>
                            <button
                              className="btn-ghost py-1 text-xs"
                              onClick={() => {
                                if (hasFirac(b) && !confirm("Replace the FIRAC below with a new one?")) return;
                                setFiracFor(b.id);
                              }}
                            >
                              <Sparkles size={12} /> Fill from PDF or text
                            </button>
                          </div>
                          {(firacShown[b.id] ?? hasFirac(b)) && (
                            <div className="grid gap-3 border-t border-gold/10 px-3 py-3 md:grid-cols-2">
                              {FIRAC_FIELDS.map((f) => (
                                <label key={f.key} className={cn("block", f.key === "conclusion" && "md:col-span-2")}>
                                  <span className="eyebrow">{f.label}</span>
                                  <textarea
                                    className="input mt-1 min-h-[56px] resize-y font-serif text-[15px]"
                                    value={b.firac?.[f.key] ?? ""}
                                    onChange={(e) => update(b.id, { firac: { ...EMPTY_FIRAC, ...b.firac, [f.key]: e.target.value } })}
                                  />
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex justify-end">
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
      {firacFor && <FiracDialog mode="brief" onResult={applyFirac} onClose={() => setFiracFor(null)} />}
    </Panel>
  );
}
