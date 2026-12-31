"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, Send, Settings2, Sparkles, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/Auth";
import { usePro } from "@/components/pro/Pro";
import { CLOUD } from "@/lib/supabase";
import { AiError, CHAT_PROVIDERS, chatComplete, chatModels, saveChatCfg, useAiConfig, type ChatMsg, type ChatProviderId } from "@/lib/ai";
import { buildContext, runTool, SYSTEM_PROMPT, TOOLS } from "@/lib/aiTools";
import { canSee } from "@/lib/aiSite";
import { askAssistant } from "@/components/ui/Feedback";
import { cn } from "@/lib/utils";
import { KeyBox } from "./KeyBox";

interface Shown {
  role: "user" | "assistant";
  text: string;
  done?: string[];
  error?: boolean;
  /** Which assistant wrote it. Replies from before it could read the whole site aren't sent back to the AI. */
  v?: number;
}
const V = 2;

/** The little Markdown models use anyway: bold, and bullets. */
function Reply({ text }: { text: string }) {
  return text
    .replace(/^#{1,4}\s+(.+)$/gm, "**$1**")
    .replace(/^(\s*)[*-]\s+/gm, "$1• ")
    .split(/\*\*(.+?)\*\*/g)
    .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
}

const HISTORY = "lifeos-ai:history";
const SUGGEST = [
  "Add gym 7 to 8am and study 9 to 11:30 to my day",
  "Exam on Contract Law on 20 January, remind me 3 days before",
  "What do I have on this week?",
  "How many classes can I still miss in each course?",
];

function loadHistory(): Shown[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY) || "[]") as Shown[];
  } catch {
    return [];
  }
}

/** On a phone the button steps aside while the reader scrolls down, and returns when they scroll up. */
function useAwayOnScroll() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let quiet = 0;
    const onScroll = () => {
      const y = window.scrollY;
      // Opening a section moves the page by itself; that isn't reading on
      if (performance.now() < quiet || y < 80) setAway(false);
      else if (Math.abs(y - last) < 8) return;
      else setAway(y > last);
      last = y;
    };
    const onMove = () => {
      quiet = performance.now() + 900;
      setAway(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("hashchange", onMove);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("hashchange", onMove);
    };
  }, []);
  return away;
}

export function Assistant() {
  const { chat, ready } = useAiConfig();
  const { isPro } = usePro();
  const { session } = useAuth();
  const canEmail = CLOUD && !!session;
  const [open, setOpen] = useState(false);
  const away = useAwayOnScroll();
  const [settings, setSettings] = useState(false);
  const [provider, setProvider] = useState<ChatProviderId>("groq");
  const [msgs, setMsgs] = useState<Shown[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => setMsgs(loadHistory()), []);
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY, JSON.stringify(msgs.slice(-40)));
    } catch {}
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy, open, settings]);
  useEffect(() => {
    if (open && chat && !settings) setTimeout(() => box.current?.focus(), 150);
  }, [open, chat, settings]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    if (open) window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open]);

  const send = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || busy || !chat) return;
      setInput("");
      const history = [...msgs, { role: "user", text: q, v: V } as Shown];
      setMsgs(history);
      setBusy(true);
      const done: string[] = [];
      try {
        const convo: ChatMsg[] = [
          { role: "system", content: `${SYSTEM_PROMPT}\n\n<<<DATA\n${buildContext().replace(/<<<DATA|DATA>>>/g, "")}\nDATA>>>` },
          ...history.filter((m) => m.v === V && !m.error).slice(-10).map((m, i, all) => ({ role: m.role, content: i < all.length - 1 && m.text.length > 800 ? `${m.text.slice(0, 800)}…` : m.text }) as ChatMsg),
        ];
        let answer = "";
        for (let step = 0; step < 6; step++) {
          const m = await chatComplete(chat, convo, TOOLS);
          if (!m.tool_calls?.length) {
            answer = (m.content ?? "").trim();
            break;
          }
          convo.push({ role: "assistant", content: m.content ?? null, tool_calls: m.tool_calls });
          for (const call of m.tool_calls) {
            let args: Record<string, unknown> = {};
            try {
              args = JSON.parse(call.function.arguments || "{}");
            } catch {}
            const r = await runTool(call.function.name, args, { isPro, canEmail, confirm: askAssistant });
            if (r.done) done.push(r.done);
            convo.push({ role: "tool", tool_call_id: call.id, content: r.result });
          }
          if (step === 5) answer = done.length ? "I made the changes below, then ran out of steps. Tell me if something is left." : "That took more steps than I can do at once. Ask me for one part of it.";
        }
        setMsgs((all) => [...all, { role: "assistant", v: V, text: answer || (done.length ? "Done." : "I didn't have anything to add."), done }]);
      } catch (e) {
        const msg = e instanceof AiError || e instanceof Error ? e.message : "Something went wrong.";
        setMsgs((all) => [...all, { role: "assistant", text: msg, done, error: true }]);
        if (e instanceof AiError && e.kind === "key") setSettings(true);
      } finally {
        setBusy(false);
      }
    },
    [busy, chat, msgs, isPro, canEmail],
  );

  if (!ready) return null;
  const showSetup = !chat || settings;
  const p = CHAT_PROVIDERS[chat?.provider ?? provider];

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close assistant" : "Open assistant"}
        className={cn(
          "above-bar fixed right-5 z-[60] flex h-12 w-12 items-center justify-center border-[1.5px] border-parchment bg-parchment text-obsidian transition duration-200 hover:border-gold hover:bg-gold active:scale-90 focus-visible:!translate-y-0 focus-visible:!opacity-100",
          away && !open && "max-md:pointer-events-none max-md:translate-y-4 max-md:opacity-0",
        )}
      >
        {open ? <X size={20} /> : <Sparkles size={20} />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.section
            role="dialog"
            aria-label="Assistant"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            className="glass above-assistant fixed right-4 z-[60] flex h-[min(620px,calc(100dvh-7rem-var(--bar-h)))] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden !p-0"
          >
            <header className="flex items-center justify-between border-b border-parchment/[0.08] px-4 py-3">
              <div>
                <p className="eyebrow">Assistant</p>
                <p className="font-display text-xl leading-tight">Ask or tell me anything</p>
              </div>
              <div className="flex items-center gap-1">
                {chat && msgs.length > 0 && !settings && (
                  <button className="icon-btn" aria-label="Clear chat" title="Clear chat" onClick={() => setMsgs([])}>
                    <Trash2 size={15} />
                  </button>
                )}
                {chat && (
                  <button className={cn("icon-btn", settings && "text-gold")} aria-label="AI key settings" title="Key settings" onClick={() => setSettings((s) => !s)}>
                    <Settings2 size={15} />
                  </button>
                )}
              </div>
            </header>

            {showSetup ? (
              <div className="no-scrollbar flex-1 overflow-y-auto p-4">
                {chat && (
                  <div className="mb-4 rounded-xl border border-racing-500/40 bg-racing-700/20 p-3 text-xs text-parchment-dim">
                    Connected to <span className="text-gold-light">{p.name}</span>.
                    <button
                      className="ml-2 text-oxblood-500 underline"
                      onClick={() => {
                        saveChatCfg(null);
                        setSettings(false);
                      }}
                    >
                      Remove key
                    </button>
                  </div>
                )}
                <p className="eyebrow mb-1.5">Service</p>
                <div className="mb-4 grid gap-1.5">
                  {(Object.keys(CHAT_PROVIDERS) as ChatProviderId[]).map((id) => (
                    <button
                      key={id}
                      onClick={() => setProvider(id)}
                      className={cn("rounded-lg border px-3 py-2 text-left text-sm transition", provider === id ? "border-gold bg-gold/10" : "border-parchment/10 hover:border-gold/40")}
                      aria-pressed={provider === id}
                    >
                      <span className="font-medium">{CHAT_PROVIDERS[id].name}</span>
                      <span className="block text-[13px] text-parchment-muted">{CHAT_PROVIDERS[id].blurb}</span>
                    </button>
                  ))}
                </div>
                <KeyBox
                  key={provider}
                  intro={<>This assistant runs on your own {CHAT_PROVIDERS[provider].name} key, so it has its own allowance and costs you nothing on the free plan.</>}
                  steps={[`Open the ${CHAT_PROVIDERS[provider].name} link below and sign in.`, 'Click "Create API key" and copy it.', "Paste it here."]}
                  link={{ href: CHAT_PROVIDERS[provider].keyUrl, label: CHAT_PROVIDERS[provider].keyLabel }}
                  test={(key) => chatModels({ provider, key }, true)}
                  onSave={(key) => {
                    saveChatCfg({ provider, key });
                    setSettings(false);
                  }}
                />
              </div>
            ) : (
              <>
                <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-4 py-4">
                  {msgs.length === 0 && (
                    <div className="space-y-2">
                      <p className="text-sm text-parchment-dim">
                        Ask me about anything you've saved here, from attendance and notes to cases and workouts, or tell me what to add or change. What I read to answer you goes to the AI service you linked.
                      </p>
                      <p className="text-sm font-semibold">{canSee()}</p>
                      {SUGGEST.map((s) => (
                        <button key={s} className="block w-full rounded-lg border border-parchment/10 px-3 py-2 text-left text-xs text-parchment-dim transition hover:border-gold/40 hover:text-parchment" onClick={() => void send(s)}>
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                  {msgs.map((m, i) => (
                    <div key={i} className={cn("flex flex-col gap-1.5", m.role === "user" ? "items-end" : "items-start")}>
                      <div
                        className={cn(
                          "max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
                          m.role === "user" ? "bg-gold/15 text-parchment" : m.error ? "border border-oxblood-500/50 text-oxblood-500" : "bg-obsidian-950/60 text-parchment-dim",
                        )}
                      >
                        {m.role === "assistant" ? <Reply text={m.text} /> : m.text}
                      </div>
                      {m.done?.map((d) => (
                        <span key={d} className="flex max-w-[88%] items-start gap-1.5 rounded-lg border border-racing-500/40 bg-racing-700/20 px-2.5 py-1 text-[13px] text-parchment-dim">
                          <Check size={12} className="mt-0.5 shrink-0 text-racing-500" /> {d}
                        </span>
                      ))}
                    </div>
                  ))}
                  {busy && (
                    <div className="flex items-center gap-2 text-xs text-parchment-muted">
                      <Loader2 size={13} className="animate-spin" /> Working…
                    </div>
                  )}
                  <div ref={end} />
                </div>
                <form
                  className="flex items-end gap-2 border-t border-parchment/[0.08] p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send(input);
                  }}
                >
                  <textarea
                    ref={box}
                    className="input max-h-28 min-h-[40px] flex-1 resize-none py-2 text-sm"
                    rows={1}
                    placeholder="e.g. add a moot court deadline on 3 Feb"
                    aria-label="Message"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void send(input);
                      }
                    }}
                  />
                  <button className="btn-gold h-10 w-10 shrink-0 !p-0" disabled={busy || !input.trim()} aria-label="Send">
                    <Send size={15} />
                  </button>
                </form>
              </>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
