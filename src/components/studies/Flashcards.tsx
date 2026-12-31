"use client";

import { motion } from "framer-motion";
import { Layers, Plus, RotateCcw, Shuffle, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty, focusField } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { dropItem } from "@/components/ui/Feedback";
import { cn, uid } from "@/lib/utils";

export interface Card {
  id: string;
  deck: string;
  front: string;
  back: string;
  box: number; // Leitner box 1 (new / shaky) … 5 (mastered)
}


const BOX_LABEL = ["", "New", "Learning", "Familiar", "Strong", "Mastered"];

export function Flashcards() {
  const [cards, setCards] = useLocalStorage<Card[]>("flashcards", []);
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
    <div className="grid gap-x-16 gap-y-14 xl:grid-cols-[1.4fr_1fr]">
      <Panel
        title="Recitation"
        eyebrow={`${queue.length} ${queue.length === 1 ? "card" : "cards"}, ${Math.round(mastery * 100)}% mastered`}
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
        <div className="mb-5 flex flex-wrap gap-x-5 gap-y-1">
          {decks.map((d) => (
            <button
              key={d}
              onClick={() => { setDeck(d); setPos(0); setOrder(null); setFlipped(false); }}
              aria-pressed={d === deck}
              className="pick"
            >
              {d} {d !== "All" && <span className="opacity-60">{cards.filter((c) => c.deck === d).length}</span>}
            </button>
          ))}
        </div>

        {!card ? (
          <Empty art="cards" title="No cards yet." action={{ label: "Write your first card", onClick: () => focusField("Question or prompt") }}>
            Put a question on one side and its answer on the other.
          </Empty>
        ) : (
          <>
            <button
              key={card.id + pos}
              type="button"
              onClick={() => setFlipped((f) => !f)}
              aria-expanded={flipped}
              className="flex min-h-[300px] w-full flex-col items-start bg-obsidian-700/70 p-6 text-left md:min-h-[380px] md:p-9"
            >
              <span className="flex w-full justify-between gap-3 font-sans text-[14px] text-parchment-dim">
                <span className="min-w-0 truncate font-semibold text-parchment">{card.deck}</span>
                <span className="shrink-0">{BOX_LABEL[card.box]}</span>
              </span>
              <span className={cn("mt-7 block w-full font-headline leading-[1.02] [overflow-wrap:anywhere]", card.front.length > 90 ? "text-[28px] md:text-[34px]" : "text-[36px] md:text-[52px]")}>{card.front}</span>
              {flipped ? (
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="mt-6 block w-full whitespace-pre-line text-[21px] leading-[1.42] md:text-[23px]">
                  {card.back}
                </motion.span>
              ) : (
                <span className="mt-auto pt-8 font-sans text-[15px] font-semibold underline decoration-[1.5px] underline-offset-[5px]">Show the answer</span>
              )}
            </button>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
              <span className="font-sans text-[14px] tabular text-parchment-dim">
                Card {(pos % queue.length) + 1} of {queue.length}. This sitting: {session.good} known, {session.again} to repeat.
              </span>
              <div className="flex gap-3 max-sm:w-full max-sm:[&>button]:flex-1">
                <button className="btn-ghost" onClick={() => grade(false)} disabled={!flipped}>
                  Again
                </button>
                <button className="btn-gold" onClick={() => grade(true)} disabled={!flipped}>
                  Knew it
                </button>
              </div>
            </div>
          </>
        )}
      </Panel>

      <div className="space-y-14">
        <Panel title="Write a card" icon={Plus} delay={0.05}>
          <form onSubmit={add} className="space-y-4">
            <input className="input" list="decks" placeholder="Deck (e.g. Contracts)" aria-label="Deck" value={draft.deck} onChange={(e) => setDraft({ ...draft, deck: e.target.value })} />
            <datalist id="decks">
              {decks.filter((d) => d !== "All").map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
            <textarea className="input min-h-[64px] resize-none font-display" placeholder="Question or prompt" aria-label="Question or prompt" value={draft.front} onChange={(e) => setDraft({ ...draft, front: e.target.value })} />
            <textarea className="input min-h-[80px] resize-none font-serif text-[15px]" placeholder="Answer" aria-label="Answer" value={draft.back} onChange={(e) => setDraft({ ...draft, back: e.target.value })} />
            <button type="submit" className="btn-gold w-full">
              Add to deck
            </button>
          </form>
        </Panel>
        <Panel title="How well you know them" eyebrow="Know a card and it moves right. Miss it and it starts again." icon={Layers} delay={0.1}>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((b) => {
              const n = pool.filter((c) => c.box === b).length;
              return (
                <div key={b} className="text-center">
                  <div className="flex h-24 items-end">
                    <motion.div
                      className="min-h-[3px] w-full bg-parchment"
                      initial={{ height: 0 }}
                      animate={{ height: `${pool.length ? (n / pool.length) * 100 : 0}%` }}
                      transition={{ duration: 0.6 }}
                    />
                  </div>
                  <p className="mt-2 font-headline text-[26px] leading-none">{n}</p>
                  <p className="font-sans text-[13px] text-parchment-muted">{BOX_LABEL[b]}</p>
                </div>
              );
            })}
          </div>
          <ul className="mt-5 max-h-52 space-y-1 overflow-y-auto pr-1 text-sm">
            {pool.map((c) => (
              <li key={c.id} className="group flex items-center gap-2 rounded px-1 py-1 hover:bg-parchment/[0.05]">
                <span className="flex-1 truncate text-parchment-dim">{c.front}</span>
                <button className="icon-btn h-6 w-6 transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0" aria-label="Delete card" onClick={() => dropItem("flashcards", c.id, c.front)}>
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
