"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Layers, Plus, RotateCcw, Shuffle, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cn, uid } from "@/lib/utils";

interface Card {
  id: string;
  deck: string;
  front: string;
  back: string;
  box: number; // Leitner box 1 (new / shaky) … 5 (mastered)
}

const SEED: Card[] = [
  { id: "f1", deck: "Contracts", front: "What are the elements of a valid contract?", back: "Offer, acceptance, consideration, intention to create legal relations, and capacity (plus certainty of terms).", box: 2 },
  { id: "f2", deck: "Contracts", front: "The postal (mailbox) rule", back: "Acceptance by post is effective when posted, not when received — Adams v Lindsell (1818).", box: 1 },
  { id: "f3", deck: "Contracts", front: "Hadley v Baxendale — two limbs of remoteness", back: "Losses arising naturally from the breach, and losses within the reasonable contemplation of both parties at contracting.", box: 3 },
  { id: "f4", deck: "Torts", front: "Elements of negligence", back: "Duty of care, breach of that duty, causation (factual and legal), and damage that is not too remote.", box: 2 },
  { id: "f5", deck: "Torts", front: "Palsgraf v Long Island R.R. — holding", back: "Duty is owed only to foreseeable plaintiffs within the zone of danger (Cardozo, C.J.).", box: 1 },
  { id: "f6", deck: "Evidence", front: "Define hearsay", back: "An out-of-court statement offered to prove the truth of the matter asserted.", box: 1 },
];

const BOX_LABEL = ["", "New", "Learning", "Familiar", "Strong", "Mastered"];

export function Flashcards() {
  const [cards, setCards] = useLocalStorage<Card[]>("flashcards", SEED);
  const [deck, setDeck] = useState<string>("All");
  const [order, setOrder] = useState<string[] | null>(null);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [draft, setDraft] = useState({ deck: "", front: "", back: "" });
  const [session, setSession] = useState({ good: 0, again: 0 });

  const decks = useMemo(() => ["All", ...Array.from(new Set(cards.map((c) => c.deck)))], [cards]);
  const pool = cards.filter((c) => deck === "All" || c.deck === deck);
  // weakest boxes first unless shuffled
  const queue = (order ? order.map((id) => pool.find((c) => c.id === id)).filter(Boolean) : [...pool].sort((a, b) => a.box - b.box)) as Card[];
  const card = queue[pos % Math.max(1, queue.length)];
  const mastery = pool.length ? pool.reduce((s, c) => s + c.box - 1, 0) / (pool.length * 4) : 0;

  const grade = (good: boolean) => {
    if (!card) return;
    setCards((all) => all.map((c) => (c.id === card.id ? { ...c, box: good ? Math.min(5, c.box + 1) : 1 } : c)));
    setSession((s) => (good ? { ...s, good: s.good + 1 } : { ...s, again: s.again + 1 }));
    setFlipped(false);
    setTimeout(() => setPos((p) => p + 1), 180);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.front.trim() || !draft.back.trim()) return;
    setCards((all) => [...all, { id: uid(), deck: draft.deck.trim() || (deck !== "All" ? deck : "General"), front: draft.front.trim(), back: draft.back.trim(), box: 1 }]);
    setDraft((d) => ({ ...d, front: "", back: "" }));
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
      <Panel
        title="Recitation"
        eyebrow={`${queue.length} cards · ${Math.round(mastery * 100)}% mastery`}
        icon={Layers}
        action={
          <div className="flex gap-1">
            <button className="icon-btn" title="Shuffle" aria-label="Shuffle" onClick={() => { setOrder([...pool].sort(() => Math.random() - 0.5).map((c) => c.id)); setPos(0); setFlipped(false); }}>
              <Shuffle size={15} />
            </button>
            <button className="icon-btn" title="Weakest first" aria-label="Weakest first" onClick={() => { setOrder(null); setPos(0); setFlipped(false); setSession({ good: 0, again: 0 }); }}>
              <RotateCcw size={15} />
            </button>
          </div>
        }
      >
        <div className="mb-4 flex flex-wrap gap-1.5">
          {decks.map((d) => (
            <button
              key={d}
              onClick={() => { setDeck(d); setPos(0); setOrder(null); setFlipped(false); }}
              className={cn("chip", d === deck ? "border-gold bg-gold/15 text-gold-light" : "border-gold/15 text-parchment-muted hover:text-parchment")}
            >
              {d} {d !== "All" && <span className="opacity-60">{cards.filter((c) => c.deck === d).length}</span>}
            </button>
          ))}
        </div>
        <ProgressBar value={mastery} tone="green" className="mb-5" />

        {!card ? (
          <Empty>No cards in this deck yet. Write one on the right.</Empty>
        ) : (
          <>
            <div className="[perspective:1400px]">
              <AnimatePresence mode="wait">
                <motion.button
                  key={card.id + pos}
                  onClick={() => setFlipped((f) => !f)}
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0, rotateY: flipped ? 180 : 0 }}
                  exit={{ opacity: 0, x: -40 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="relative block h-64 w-full [transform-style:preserve-3d]"
                  aria-label={flipped ? "Show question" : "Reveal answer"}
                >
                  <div className="absolute inset-0 flex flex-col rounded-2xl border border-gold/30 bg-gradient-to-br from-obsidian-700 to-obsidian-950 p-6 text-left shadow-glass [backface-visibility:hidden]">
                    <div className="flex justify-between">
                      <span className="eyebrow">{card.deck}</span>
                      <span className="text-[11px] text-parchment-muted">{BOX_LABEL[card.box]}</span>
                    </div>
                    <p className="my-auto font-display text-2xl leading-snug md:text-3xl">{card.front}</p>
                    <p className="text-center text-[11px] text-parchment-muted">Tap to reveal</p>
                  </div>
                  <div className="absolute inset-0 flex flex-col rounded-2xl border border-racing-500/50 bg-gradient-to-br from-racing-700/80 to-racing-deep p-6 text-left shadow-glass [backface-visibility:hidden] [transform:rotateY(180deg)]">
                    <span className="eyebrow">Answer</span>
                    <p className="my-auto font-serif text-xl leading-relaxed md:text-2xl">{card.back}</p>
                  </div>
                </motion.button>
              </AnimatePresence>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs tabular text-parchment-muted">
                Card {(pos % queue.length) + 1} of {queue.length} · this sitting {session.good} ✓ {session.again} ↺
              </span>
              <div className="flex gap-2">
                <button className="btn-oxblood" onClick={() => grade(false)} disabled={!flipped}>
                  Again
                </button>
                <button className="btn-green" onClick={() => grade(true)} disabled={!flipped}>
                  Knew it
                </button>
              </div>
            </div>
          </>
        )}
      </Panel>

      <div className="space-y-6">
        <Panel title="Write a Card" eyebrow="Question · answer" icon={Plus} tone="green" delay={0.05}>
          <form onSubmit={add} className="space-y-2">
            <input className="input" list="decks" placeholder="Deck (e.g. Contracts)" value={draft.deck} onChange={(e) => setDraft({ ...draft, deck: e.target.value })} />
            <datalist id="decks">
              {decks.filter((d) => d !== "All").map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
            <textarea className="input min-h-[64px] resize-none font-display" placeholder="Question or prompt" value={draft.front} onChange={(e) => setDraft({ ...draft, front: e.target.value })} />
            <textarea className="input min-h-[80px] resize-none font-serif text-[15px]" placeholder="Answer" value={draft.back} onChange={(e) => setDraft({ ...draft, back: e.target.value })} />
            <button type="submit" className="btn-gold w-full">
              Add to deck
            </button>
          </form>
        </Panel>
        <Panel title="The Boxes" eyebrow="Leitner system" icon={Layers} delay={0.1}>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((b) => {
              const n = pool.filter((c) => c.box === b).length;
              return (
                <div key={b} className="text-center">
                  <div className="flex h-24 items-end justify-center rounded-lg border border-gold/10 bg-obsidian-950/40 p-1">
                    <motion.div
                      className="w-full rounded bg-gradient-to-t from-gold-dark to-gold-light"
                      initial={{ height: 0 }}
                      animate={{ height: `${pool.length ? (n / pool.length) * 100 : 0}%` }}
                      transition={{ duration: 0.6 }}
                    />
                  </div>
                  <p className="mt-1 font-display text-lg tabular">{n}</p>
                  <p className="text-[10px] text-parchment-muted">{BOX_LABEL[b]}</p>
                </div>
              );
            })}
          </div>
          <ul className="mt-5 max-h-52 space-y-1 overflow-y-auto pr-1 text-sm">
            {pool.map((c) => (
              <li key={c.id} className="group flex items-center gap-2 rounded px-1 py-1 hover:bg-white/[0.02]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold" style={{ opacity: 0.2 + c.box * 0.16 }} />
                <span className="flex-1 truncate text-parchment-dim">{c.front}</span>
                <button className="icon-btn h-6 w-6 opacity-0 group-hover:opacity-100" aria-label="Delete card" onClick={() => setCards((all) => all.filter((x) => x.id !== c.id))}>
                  <Trash2 size={12} />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
