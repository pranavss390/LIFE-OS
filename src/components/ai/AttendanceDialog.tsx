"use client";

import { motion } from "framer-motion";
import { AlignLeft, ImageUp, Loader2, Settings2, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AiError, geminiModels, saveGeminiCfg, useAiConfig } from "@/lib/ai";
import { readAttendance, type FoundCourse } from "@/lib/attendanceImport";
import { cn } from "@/lib/utils";
import { KeyBox } from "./KeyBox";

/** Read a DigiCampus attendance screenshot or PDF with Gemini, check it, then save the totals. */
export function AttendanceDialog({ onApply, onClose }: { onApply: (courses: FoundCourse[]) => void; onClose: () => void }) {
  const { gemini, ready } = useAiConfig();
  const [tab, setTab] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [keys, setKeys] = useState(false);
  const [found, setFound] = useState<FoundCourse[] | null>(null);
  const [off, setOff] = useState<number[]>([]);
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
      setFound(await readAttendance(gemini.key, { file: tab === "file" ? file : null, text: tab === "text" ? text : "" }));
      setOff([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
      if (e instanceof AiError && e.kind === "key") setKeys(true);
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === "undefined" || !ready) return null;
  const chosen = (found ?? []).filter((_, i) => !off.includes(i));

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 px-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <motion.div role="dialog" aria-label="Import attendance" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="glass no-scrollbar max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
        <div className="mb-3 flex items-start justify-between">
          <div>
            <p className="eyebrow mb-0.5">AI · Gemini</p>
            <h2 className="font-display text-2xl">Import attendance</h2>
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
            intro="Reading attendance screenshots uses Google Gemini, which can read photos and PDFs. It runs on your own free key, stored only in this browser."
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
            <p className="mb-2 text-sm text-parchment-dim">Found {found.length} course{found.length === 1 ? "" : "s"}. Untick any that are wrong. These become each course&apos;s totals as of today.</p>
            <ul className="mb-3 max-h-[40vh] space-y-1.5 overflow-y-auto no-scrollbar">
              {found.map((c, i) => (
                <li key={i}>
                  <label className="flex cursor-pointer items-start gap-2.5 border border-parchment/20 px-3 py-2">
                    <input type="checkbox" className="mt-1" checked={!off.includes(i)} onChange={() => setOff((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]))} />
                    <span className="min-w-0 text-sm">
                      <span className="block truncate">{c.name}</span>
                      <span className="block text-[11px] text-parchment-muted">
                        {c.attended} of {c.held} attended · {c.held ? Math.round((c.attended / c.held) * 100) : 0}%
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <button className="btn-ghost" onClick={() => setFound(null)}>
                Back
              </button>
              <button className="btn-gold flex-1" disabled={!chosen.length} onClick={() => onApply(chosen)}>
                Save {chosen.length} course{chosen.length === 1 ? "" : "s"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-3 text-sm text-parchment-dim">Open the attendance page in DigiCampus (or any college portal), take a screenshot or download the report, and add it here.</p>
            <div className="mb-3 grid grid-cols-2 gap-1.5">
              {(
                [
                  ["file", "Screenshot or PDF", ImageUp],
                  ["text", "Paste text", AlignLeft],
                ] as const
              ).map(([k, l, Icon]) => (
                <button key={k} onClick={() => setTab(k)} className={cn("flex items-center justify-center gap-2 border px-3 py-2 text-sm transition", tab === k ? "border-parchment bg-parchment text-obsidian" : "border-parchment/30 text-parchment-dim hover:border-parchment")}>
                  <Icon size={14} /> {l}
                </button>
              ))}
            </div>
            {tab === "file" ? (
              <>
                <input ref={pick} type="file" accept="image/*,application/pdf" aria-label="Attendance file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <button className="mb-3 flex w-full items-center justify-center gap-2 border border-dashed border-parchment/40 px-4 py-6 text-sm text-parchment-dim hover:border-parchment" onClick={() => pick.current?.click()}>
                  <ImageUp size={16} /> {file ? file.name : "Choose a screenshot or PDF"}
                </button>
              </>
            ) : (
              <textarea className="input mb-3 min-h-[120px]" aria-label="Attendance text" placeholder="Paste the attendance table here…" value={text} onChange={(e) => setText(e.target.value)} />
            )}
            {error && <p className="mb-3 border border-oxblood-500/60 px-3 py-2 text-sm text-parchment">{error}</p>}
            <button className="btn-gold w-full" disabled={!ok || busy} onClick={run}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {busy ? "Reading your attendance…" : "Read my attendance"}
            </button>
          </>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}
