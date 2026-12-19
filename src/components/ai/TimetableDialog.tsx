"use client";

import { motion } from "framer-motion";
import { AlignLeft, ImageUp, Loader2, Settings2, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AiError, geminiModels, saveGeminiCfg, useAiConfig } from "@/lib/ai";
import { readTimetable } from "@/lib/timetable";
import { CATEGORY, repeatLabel, type Block } from "@/lib/plan";
import { cn, formatTime12 } from "@/lib/utils";
import { KeyBox } from "./KeyBox";

/** Upload a class timetable, check what the AI read, then put it into the week. */
export function TimetableDialog({ hasImported, onApply, onClose }: { hasImported: boolean; onApply: (blocks: Block[], replace: boolean) => void; onClose: () => void }) {
  const { gemini, ready } = useAiConfig();
  const [tab, setTab] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [keys, setKeys] = useState(false);
  const [found, setFound] = useState<Block[] | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const [replace, setReplace] = useState(true);
  const pick = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [busy, onClose]);

  const ok = tab === "file" ? !!file : text.trim().length > 10;
  const run = async () => {
    if (!gemini || !ok) return;
    setBusy(true);
    setError("");
    try {
      setFound(await readTimetable(gemini.key, { file: tab === "file" ? file : null, text: tab === "text" ? text : "", extra }));
      setOff([]);
    } catch (e) {
      setError(e instanceof AiError || e instanceof Error ? e.message : "That didn't work. Try again.");
      if (e instanceof AiError && e.kind === "key") setKeys(true);
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === "undefined" || !ready) return null;
  const chosen = (found ?? []).filter((b) => !off.includes(b.id));

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 px-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <motion.div role="dialog" aria-label="Import timetable" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="glass no-scrollbar max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
        <div className="mb-3 flex items-start justify-between">
          <div>
            <p className="eyebrow mb-0.5">AI · Gemini</p>
            <h2 className="font-display text-2xl">Import your timetable</h2>
          </div>
          <div className="flex items-center gap-1">
            {gemini && (
              <button className={cn("icon-btn", keys && "text-gold")} aria-label="Gemini key settings" onClick={() => setKeys((k) => !k)}>
                <Settings2 size={16} />
              </button>
            )}
            <button className="icon-btn" aria-label="Close" onClick={onClose} disabled={busy}>
              <X size={16} />
            </button>
          </div>
        </div>

        {!gemini || keys ? (
          <KeyBox
            intro="Timetable reading uses Google Gemini, which can read photos and PDFs. It runs on your own free key, kept in this browser and synced to your other devices with Pro."
            steps={["Open the Google AI Studio link below and sign in with a Google account.", 'Click "Create API key" and copy it.', "Paste it here."]}
            link={{ href: "https://aistudio.google.com/apikey", label: "aistudio.google.com/apikey" }}
            test={(key) => geminiModels(key, true)}
            onSave={(key) => {
              saveGeminiCfg({ key });
              setKeys(false);
            }}
          />
        ) : found ? (
          <>
            <p className="mb-2 text-sm text-parchment-dim">
              Found {found.length} class{found.length === 1 ? "" : "es"}. Untick any that are wrong.
            </p>
            <ul className="mb-3 max-h-[40vh] space-y-1.5 overflow-y-auto no-scrollbar">
              {found.map((b) => (
                <li key={b.id}>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-parchment/[0.08] bg-obsidian-950/30 px-3 py-2">
                    <input type="checkbox" className="mt-1" checked={!off.includes(b.id)} onChange={() => setOff((o) => (o.includes(b.id) ? o.filter((x) => x !== b.id) : [...o, b.id]))} />
                    <span className="min-w-0 text-sm">
                      <span className="block truncate">{b.title}</span>
                      <span className="block text-[11px] text-parchment-muted">
                        {repeatLabel(b)} · {formatTime12(b.start)} – {formatTime12(b.end)} · {CATEGORY[b.category].label}
                        {b.place ? ` · ${b.place}` : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {hasImported && (
              <label className="mb-3 flex items-center gap-2 text-sm text-parchment-dim">
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                Replace the classes I imported before
              </label>
            )}
            <div className="flex gap-2">
              <button className="btn-ghost" onClick={() => setFound(null)}>
                Back
              </button>
              <button className="btn-gold flex-1" disabled={!chosen.length} onClick={() => onApply(chosen, replace)}>
                Put {chosen.length} in my week
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-3 text-sm text-parchment-dim">Upload your weekly class timetable and I&apos;ll add each class to the days it meets, every week. Add an instruction if you want it changed.</p>
            <div className="mb-3 grid grid-cols-2 gap-1.5">
              {(
                [
                  ["file", "Photo or PDF", ImageUp],
                  ["text", "Paste text", AlignLeft],
                ] as const
              ).map(([k, l, Icon]) => (
                <button key={k} onClick={() => setTab(k)} className={cn("flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm transition", tab === k ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-dim hover:border-gold/40")}>
                  <Icon size={14} /> {l}
                </button>
              ))}
            </div>
            {tab === "file" ? (
              <>
                <input ref={pick} type="file" accept="image/*,application/pdf" aria-label="Timetable file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <button className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-gold/30 px-4 py-6 text-sm text-parchment-dim hover:border-gold" onClick={() => pick.current?.click()}>
                  <ImageUp size={16} /> {file ? file.name : "Choose a photo, screenshot or PDF"}
                </button>
              </>
            ) : (
              <textarea className="input mb-3 min-h-[120px]" aria-label="Timetable text" placeholder="Paste your timetable here…" value={text} onChange={(e) => setText(e.target.value)} />
            )}
            <label className="mb-3 block">
              <span className="eyebrow">Anything to change? (optional)</span>
              <input className="input mt-1" aria-label="Instruction" placeholder="e.g. skip Friday labs, only this semester's classes" value={extra} onChange={(e) => setExtra(e.target.value)} />
            </label>
            {error && <p className="mb-3 rounded-lg border border-oxblood-500/40 bg-oxblood-700/20 px-3 py-2 text-sm text-parchment">{error}</p>}
            <button className="btn-gold w-full" disabled={!ok || busy} onClick={run}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {busy ? "Reading your timetable…" : "Read my timetable"}
            </button>
          </>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}
