"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Copy, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Empty } from "@/components/ui/Empty";
import { cn, uid } from "@/lib/utils";

export interface Citation {
  id: string;
  cite: string;
  note: string;
  tags: string[];
}

export const CITATION_SEED: Citation[] = [
  { id: "q1", cite: "Carlill v Carbolic Smoke Ball Co [1893] 1 QB 256", note: "Unilateral offer to the world; performance as acceptance; no need to notify.", tags: ["contracts", "offer"] },
  { id: "q2", cite: "U.S. Const. amend. XIV, § 1", note: "Due process & equal protection — incorporation doctrine hinges here.", tags: ["conlaw"] },
  { id: "q3", cite: "Restatement (Second) of Contracts § 90", note: "Promissory estoppel — reliance as substitute for consideration.", tags: ["contracts", "consideration"] },
];

/** The authorities half of the casebook. The search box above it is shared with the briefs. */
export function Citations({
  items,
  setItems,
  query,
  adding,
  heading,
}: {
  items: Citation[];
  setItems: (fn: (all: Citation[]) => Citation[]) => void;
  query: string;
  /** Show the form for filing a new one */
  adding: boolean;
  /** Title the group, when briefs are listed above it */
  heading: boolean;
}) {
  const [tag, setTag] = useState<string | null>(null);
  const [draft, setDraft] = useState({ cite: "", note: "", tags: "" });
  const [copied, setCopied] = useState<string | null>(null);

  const allTags = Array.from(new Set(items.flatMap((c) => c.tags))).sort();
  // Deleting the last authority with a tag also drops that tag as a filter
  const activeTag = tag && allTags.includes(tag) ? tag : null;
  const visible = items.filter(
    (c) => (!activeTag || c.tags.includes(activeTag)) && `${c.cite} ${c.note} ${c.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase()),
  );

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.cite.trim()) return;
    const tags = draft.tags
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    setItems((all) => [{ id: uid(), cite: draft.cite.trim(), note: draft.note.trim(), tags }, ...all]);
    setDraft({ cite: "", note: "", tags: "" });
  };

  const copy = async (c: Citation) => {
    try {
      await navigator.clipboard.writeText(c.cite);
      setCopied(c.id);
      setTimeout(() => setCopied(null), 1400);
    } catch {}
  };

  return (
    <section className={cn(heading && "mt-8 border-t border-parchment/40 pt-4")} aria-label="Authorities">
      {heading && <h3 className="mb-3 font-display text-[22px] font-extrabold leading-none tracking-[-0.02em]">Authorities</h3>}
      {adding && <form onSubmit={add} className="mb-4 space-y-2 rounded-xl border border-parchment/[0.08] bg-obsidian-950/30 p-3">
        <input className="input font-serif text-[15px] italic" placeholder="Citation — e.g. 347 U.S. 483 (1954)" value={draft.cite} onChange={(e) => setDraft({ ...draft, cite: e.target.value })} />
        <textarea className="input min-h-[56px] resize-none" placeholder="Why it matters…" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
        <div className="flex gap-2">
          <input className="input" placeholder="tags, comma, separated" value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} />
          <button className="btn-gold shrink-0" type="submit">
            <Plus size={14} /> File
          </button>
        </div>
      </form>}

      {allTags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {allTags.map((t) => (
            <button
              key={t}
              onClick={() => setTag(activeTag === t ? null : t)}
              className={cn(
                "chip",
                activeTag === t ? "border-racing-500 bg-racing-700/50 text-parchment" : "border-racing-700/60 text-parchment-muted hover:text-parchment",
              )}
            >
              #{t}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2">
        {visible.length === 0 ? (
          <Empty>Nothing filed under that.</Empty>
        ) : (
          <AnimatePresence initial={false}>
            {visible.map((c) => (
              <motion.div
                key={c.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="group rounded-lg border-l-2 border-gold/40 bg-parchment/[0.05] px-3 py-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-serif text-[15px] italic text-gold-light">{c.cite}</p>
                  <div className="flex shrink-0 transition focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
                    <button className="icon-btn h-6 w-6" aria-label="Copy citation" onClick={() => copy(c)}>
                      <Copy size={12} />
                    </button>
                    <button className="icon-btn h-6 w-6" aria-label="Delete" onClick={() => setItems((all) => all.filter((x) => x.id !== c.id))}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                {c.note && <p className="mt-0.5 text-sm text-parchment-dim">{c.note}</p>}
                <div className="mt-1 flex flex-wrap gap-1">
                  {c.tags.map((t) => (
                    <span key={t} className="text-[10px] text-racing-500">
                      #{t}
                    </span>
                  ))}
                  {copied === c.id && <span className="text-[10px] text-gold">copied</span>}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
