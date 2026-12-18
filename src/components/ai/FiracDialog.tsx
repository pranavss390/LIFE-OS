"use client";

import { motion } from "framer-motion";
import { FileText, Loader2, PenLine, Scale, Settings2, Sparkles, Upload, X, AlignLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AiError, geminiModels, saveGeminiCfg, useAiConfig } from "@/lib/ai";
import { makeFirac, makeNotes, MAX_PDF_MB, type Firac, type GenNotes, type NotesStyle } from "@/lib/firac";
import { cn } from "@/lib/utils";
import { KeyBox } from "./KeyBox";

export interface FiracResult {
  /** set for a FIRAC */
  firac?: Firac;
  /** set for a summary or custom notes */
  notes?: GenNotes;
  source: string;
  /** notes only */
  dest: "new" | "append";
}

/** Turns a case PDF or pasted text into a FIRAC. Used by Notes (full) and Case Briefs (short). */
export function FiracDialog({
  mode,
  pageText,
  onResult,
  onClose,
}: {
  mode: "notes" | "brief";
  /** text of the page being viewed, offered as a source in Notes */
  pageText?: string;
  onResult: (r: FiracResult) => void;
  onClose: () => void;
}) {
  const { gemini, ready } = useAiConfig();
  const [tab, setTab] = useState<"pdf" | "text">("pdf");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [extra, setExtra] = useState("");
  const [dest, setDest] = useState<"new" | "append">("new");
  const [fast, setFast] = useState(true);
  const [style, setStyle] = useState<NotesStyle>("firac");
  const [prompt, setPrompt] = useState("");
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [keys, setKeys] = useState(false);
  const pick = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [busy, onClose]);

  useEffect(() => {
    if (!busy) return setSecs(0);
    const t = setInterval(() => setSecs((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const mkStyle: NotesStyle = mode === "brief" ? "firac" : style;
  const ok = (tab === "pdf" ? !!file : text.trim().length > 40) && (mkStyle !== "custom" || prompt.trim().length > 2);

  const run = async () => {
    if (!gemini || !ok) return;
    setBusy(true);
    setError("");
    try {
      const src = { pdf: tab === "pdf" ? file : null, text: tab === "text" ? text : "", fast };
      const source = tab === "pdf" ? (file?.name ?? "your PDF") : "pasted text";
      if (mkStyle === "firac") {
        const firac = await makeFirac(gemini.key, { ...src, short: mode === "brief", extra });
        onResult({ firac, source, dest });
      } else {
        const notes = await makeNotes(gemini.key, { ...src, style: mkStyle, extra, prompt });
        onResult({ notes, source, dest });
      }
    } catch (e) {
      setError(e instanceof AiError || e instanceof Error ? e.message : "That didn't work. Try again.");
      if (e instanceof AiError && e.kind === "key") setKeys(true);
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === "undefined" || !ready) return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 px-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <motion.div
        role="dialog"
        aria-label={mode === "brief" ? "Fill this case brief" : "Make notes"}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass no-scrollbar max-h-[90vh] w-full max-w-lg overflow-y-auto p-6"
      >
        <div className="mb-3 flex items-start justify-between">
          <div>
            <p className="eyebrow mb-0.5">AI · Gemini</p>
            <h2 className="font-display text-2xl">{mode === "brief" ? "Fill this case brief" : "Make notes"}</h2>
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
          <>
            {gemini && (
              <div className="mb-4 rounded-xl border border-racing-500/40 bg-racing-700/20 p-3 text-xs text-parchment-dim">
                Connected to Gemini.
                <button
                  className="ml-2 text-oxblood-500 underline"
                  onClick={() => {
                    saveGeminiCfg(null);
                    setKeys(false);
                  }}
                >
                  Remove key
                </button>
              </div>
            )}
            <KeyBox
              intro="The FIRAC maker uses Google Gemini, which can read whole case PDFs. It runs on your own free key, separate from the assistant's, so each has its own daily allowance."
              steps={["Open the Google AI Studio link below and sign in with a Google account.", 'Click "Create API key" and copy it.', "Paste it here."]}
              link={{ href: "https://aistudio.google.com/apikey", label: "aistudio.google.com/apikey" }}
              test={(key) => geminiModels(key, true)}
              onSave={(key) => {
                saveGeminiCfg({ key });
                setKeys(false);
              }}
            />
          </>
        ) : (
          <>
            <div className="mb-3 grid grid-cols-2 gap-1.5">
              {(
                [
                  ["pdf", "Case PDF", Upload],
                  ["text", "Paste text", FileText],
                ] as const
              ).map(([id, label, Icon]) => (
                <button key={id} onClick={() => setTab(id)} aria-pressed={tab === id} className={cn("flex items-center justify-center gap-1.5 rounded-lg border py-2 text-sm transition", tab === id ? "border-gold bg-gold/10 text-gold-light" : "border-parchment/10 text-parchment-muted hover:text-parchment")}>
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>

            {tab === "pdf" ? (
              <>
                <input
                  ref={pick}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  aria-label="Case PDF"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.target.value = "";
                    if (f && f.size > MAX_PDF_MB * 1024 * 1024) return setError(`That PDF is over ${MAX_PDF_MB} MB. Paste the relevant text instead.`);
                    setError("");
                    setFile(f);
                  }}
                />
                <button
                  className="flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-gold/30 px-4 py-6 text-sm text-parchment-dim transition hover:border-gold/60"
                  onClick={() => pick.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f?.type === "application/pdf" || f?.name.toLowerCase().endsWith(".pdf")) setFile(f);
                  }}
                >
                  <Upload size={20} className="text-gold/70" />
                  {file ? (
                    <span className="text-gold-light">
                      {file.name} · {(file.size / 1048576).toFixed(1)} MB
                    </span>
                  ) : (
                    <span>Choose or drop a case PDF (up to {MAX_PDF_MB} MB)</span>
                  )}
                </button>
              </>
            ) : (
              <>
                <textarea className="input min-h-[150px] resize-y text-sm" placeholder="Paste the judgment or your case notes here…" aria-label="Case text" value={text} onChange={(e) => setText(e.target.value)} />
                {mode === "notes" && pageText && pageText.trim().length > 40 && (
                  <button className="mt-1.5 text-xs text-gold hover:text-gold-light" onClick={() => setText(pageText)}>
                    Use this page's text
                  </button>
                )}
              </>
            )}

            {mode === "notes" && (
              <div className="mt-4">
                <p className="eyebrow mb-1.5">What should I make?</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ["firac", "FIRAC", "Facts, Issue, Rule, Application, Conclusion", Scale],
                      ["summary", "Summary", "Short overview and key points", AlignLeft],
                      ["custom", "Custom", "Tell me what you want", PenLine],
                    ] as const
                  ).map(([id, label, hint, Icon]) => (
                    <button
                      key={id}
                      aria-pressed={style === id}
                      onClick={() => setStyle(id)}
                      className={cn("rounded-lg border px-2 py-2 text-left transition", style === id ? "border-gold bg-gold/10" : "border-parchment/10 hover:border-gold/40")}
                    >
                      <span className={cn("flex items-center gap-1.5 text-sm", style === id ? "text-gold-light" : "text-parchment-dim")}>
                        <Icon size={13} /> {label}
                      </span>
                      <span className="mt-0.5 block text-[10px] leading-snug text-parchment-muted">{hint}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mkStyle === "custom" ? (
              <textarea
                className="input mt-3 min-h-[84px] resize-y text-sm"
                placeholder="e.g. List every defence mentioned, with the paragraph where it appears. Or: make revision flashcard-style Q&A."
                aria-label="Your prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
            ) : (
              <input className="input mt-3 text-sm" placeholder="Optional: e.g. focus on the contract issues" aria-label="Extra instruction" value={extra} onChange={(e) => setExtra(e.target.value)} />
            )}

            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-parchment-muted">Speed</span>
              {(
                [
                  [true, "Fast"],
                  [false, "More careful"],
                ] as const
              ).map(([v, label]) => (
                <button key={label} aria-pressed={fast === v} onClick={() => setFast(v)} className={cn("chip", fast === v ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-muted")}>
                  {label}
                </button>
              ))}
            </div>

            {mode === "notes" && (
              <div className="mt-3 flex gap-1.5 text-xs">
                {(
                  [
                    ["new", "Make a new page"],
                    ["append", "Add to this page"],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} aria-pressed={dest === id} onClick={() => setDest(id)} className={cn("chip", dest === id ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-muted")}>
                    {label}
                  </button>
                ))}
              </div>
            )}

            {error && <p className="mt-3 rounded-lg border border-oxblood-500/50 px-3 py-2 text-xs text-oxblood-500">{error}</p>}

            <button className="btn-gold mt-4 w-full" disabled={!ok || busy} onClick={run}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Scale size={15} />} {busy ? `Working… ${secs}s` : mode === "brief" ? "Fill the brief" : mkStyle === "firac" ? "Make FIRAC notes" : mkStyle === "summary" ? "Make summary" : "Make notes"}
            </button>
            {busy && (
              <p className="mt-2 text-[11px] text-parchment-muted">
                {secs < 8 ? "Sending the case to Gemini." : secs < 40 ? "Gemini is reading it. Long cases take a while." : "Still reading. A big or scanned PDF can take a minute or two; pasting just the key pages is much faster."}
              </p>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-parchment-muted">
              The case is sent to Google to be read; it isn't stored by Sepra OS. On the free tier Google may use it to improve its products, so avoid confidential files. AI can misread a case: always check the result against the original.
            </p>
          </>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}
