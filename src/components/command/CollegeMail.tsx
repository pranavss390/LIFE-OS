"use client";

import { CalendarPlus, CalendarX, Check, ExternalLink, Loader2, LogOut, Mail, MoveRight, RefreshCw, Settings2, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { KeyBox } from "@/components/ai/KeyBox";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { AiError, geminiModels, saveGeminiCfg, useAiConfig } from "@/lib/ai";
import {
  applySuggestion,
  builtInClientId,
  DEFAULT_SETTINGS,
  fetchMail,
  GMAIL_SETTINGS,
  GMAIL_STATE,
  gmailAddress,
  hasToken,
  searchQuery,
  signInGmail,
  signOutGmail,
  stillRelevant,
  summarise,
  type Digest,
  type GmailSettings,
  type Suggestion,
} from "@/lib/gmail";
import { prettyDate, SCHEDULE_SEED, type Block } from "@/lib/plan";
import type { TermEvent } from "@/components/command/TermPlanner";
import { cn, formatTime12 } from "@/lib/utils";

/** Local-only storage (not synced, not in backups), for mail-derived data. */
function useLocal<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setV({ ...initial, ...JSON.parse(raw) } as T);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const save = useCallback(
    (next: T) => {
      setV(next);
      try {
        if (next === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(next));
      } catch {}
    },
    [key],
  );
  return [v, save] as const;
}

const ICON = { cancel: CalendarX, move: MoveRight, add: CalendarPlus, event: CalendarPlus } as const;
const VERB = { cancel: "Cancel", move: "Move", add: "Add class", event: "Add date" } as const;

function describe(s: Suggestion, blocks: Block[]) {
  const b = blocks.find((x) => x.id === s.blockId);
  const t = s.start ? ` · ${formatTime12(s.start)}${s.end ? `–${formatTime12(s.end)}` : ""}` : "";
  if (s.kind === "cancel") return `${b?.title ?? s.title} on ${prettyDate(s.date, { weekday: "short", day: "numeric", month: "short" })}`;
  if (s.kind === "move") return `${b?.title ?? s.title}${s.from ? ` from ${prettyDate(s.from)}` : ""} to ${prettyDate(s.date, { weekday: "short", day: "numeric", month: "short" })}${t}`;
  return `${s.title} · ${prettyDate(s.date, { weekday: "short", day: "numeric", month: "short" })}${t}${s.place ? ` · ${s.place}` : ""}`;
}

/** College inbox: connect Gmail, get a summary, apply suggested schedule changes. */
export function CollegeMail() {
  const { gemini, chat, ready } = useAiConfig();
  const [settings, setSettings] = useLocal<GmailSettings>(GMAIL_SETTINGS, DEFAULT_SETTINGS);
  const [digest, setDigest] = useLocal<Digest | null>(GMAIL_STATE, null);
  const [blocks, setBlocks] = useLocalStorage<Block[]>("schedule", SCHEDULE_SEED);
  const [events, setEvents] = useLocalStorage<TermEvent[]>("term-events", []);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [showAll, setShowAll] = useState(false);

  const clientId = builtInClientId() || settings.clientId.trim();
  const hasAi = !!gemini || !!chat;

  const run = async () => {
    setError("");
    setNote("");
    try {
      if (!hasToken()) {
        setBusy("Waiting for Google…");
        await signInGmail(clientId, { hint: digest?.account, domain: settings.domain.trim() || undefined });
      }
      setBusy("Reading your mail…");
      const [account, mails] = await Promise.all([gmailAddress(), fetchMail(settings)]);
      if (!mails.length) {
        setDigest({ account, ranAt: new Date().toISOString(), overview: "No new college mail in this window.", mails: [], suggestions: [] });
        return;
      }
      setBusy(`Summarising ${mails.length} emails…`);
      const d = await summarise(mails, blocks, account);
      // keep earlier decisions on suggestions that come back again
      const seen = new Map((digest?.suggestions ?? []).filter((s) => s.status).map((s) => [`${s.kind}|${s.mailId}|${s.date}`, s.status]));
      d.suggestions = d.suggestions.map((s) => ({ ...s, ...(seen.get(`${s.kind}|${s.mailId}|${s.date}`) ? { status: seen.get(`${s.kind}|${s.mailId}|${s.date}`) } : {}) }));
      setDigest(d);
    } catch (e) {
      setError(e instanceof AiError || e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy("");
    }
  };

  const mark = (id: string, status: Suggestion["status"]) => digest && setDigest({ ...digest, suggestions: digest.suggestions.map((s) => (s.id === id ? { ...s, status } : s)) });

  const apply = (s: Suggestion) => {
    try {
      const r = applySuggestion(s, blocks, events);
      if (r.blocks !== blocks) setBlocks(r.blocks);
      if (r.events !== events) setEvents(r.events);
      mark(s.id, "applied");
      setNote(r.done);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't apply that.");
    }
  };

  const disconnect = async () => {
    await signOutGmail();
    setDigest(null);
    setNote("Disconnected and cleared the saved summaries from this browser.");
  };

  if (!ready) return <div />;

  const open = (digest?.suggestions ?? []).filter((s) => !s.status && stillRelevant(s, blocks));
  const mails = [...(digest?.mails ?? [])].sort((a, b) => Number(b.important) - Number(a.important) || b.date.localeCompare(a.date));
  const shown = showAll ? mails : mails.filter((m) => m.important).concat(mails.filter((m) => !m.important).slice(0, mails.some((m) => m.important) ? 0 : 6));
  const gmailLink = (threadId: string) => `https://mail.google.com/mail/?authuser=${encodeURIComponent(digest?.account ?? "")}#all/${threadId}`;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.5fr_1fr]">
      <Panel
        eyebrow={digest?.account ? `College mail · ${digest.account}` : "College mail"}
        icon={Mail}
        title={digest ? "This week in your inbox" : "Summarise your college mail"}
        action={
          <div className="flex items-center gap-1">
            <a href="#command-settings" className="icon-btn" aria-label="Mail settings" title="Mail settings">
              <Settings2 size={16} />
            </a>
            {digest && (
              <button className="icon-btn" aria-label="Disconnect Gmail and clear summaries" title="Disconnect and clear" onClick={disconnect}>
                <LogOut size={16} />
              </button>
            )}
          </div>
        }
      >
        {!clientId ? (
          <MailSettings onSaved={setSettings} />
        ) : !hasAi ? (
          <KeyBox
            intro="Summaries run on your own AI key, in this browser. Gemini is free and handles long mail well. (If you already set a key for the assistant, that works too.)"
            steps={["Open the Google AI Studio link below and sign in.", 'Click "Create API key" and copy it.', "Paste it here."]}
            link={{ href: "https://aistudio.google.com/apikey", label: "aistudio.google.com/apikey" }}
            test={(key) => geminiModels(key, true)}
            onSave={(key) => saveGeminiCfg({ key })}
          />
        ) : (
          <div className="space-y-4">
            {!digest && (
              <p className="text-sm text-parchment-dim">
                Connect the Google account you use for college. Sepra reads the last {settings.days} days of mail (read-only), summarises it with your AI key and suggests changes to your schedule. Your mail and its summaries stay in this browser; nothing is sent to Sepra&apos;s servers.
              </p>
            )}
            {digest?.overview && <p className="font-display text-[17px] leading-relaxed">{digest.overview}</p>}
            {error && <p className="rounded-lg border border-oxblood-500/40 bg-oxblood-700/20 px-3 py-2 text-sm text-parchment">{error}</p>}
            {note && <p className="text-sm text-racing-500">{note}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn-gold" disabled={!!busy} onClick={run}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : digest ? <RefreshCw size={15} /> : <Sparkles size={15} />}
                {busy || (digest ? "Check again" : "Connect Gmail and summarise")}
              </button>
              {digest && <span className="text-xs text-parchment-muted">Last checked {new Date(digest.ranAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}</span>}
            </div>

            {digest && (
              <div>
                <div className="mb-2 flex items-baseline justify-between border-b border-parchment/20 pb-1">
                  <p className="eyebrow">{mails.filter((m) => m.important).length} that matter · {mails.length} read</p>
                  {mails.length > shown.length || showAll ? (
                    <button className="text-xs text-parchment-dim underline-offset-2 hover:underline" onClick={() => setShowAll((v) => !v)}>
                      {showAll ? "Only what matters" : "Show all"}
                    </button>
                  ) : null}
                </div>
                {shown.length ? (
                  <ul className="divide-y divide-parchment/10">
                    {shown.map((m) => (
                      <li key={m.id} className="py-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{m.subject}</p>
                            <p className="truncate text-[11px] text-parchment-muted">
                              {m.from} · {new Date(m.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                            </p>
                          </div>
                          <a href={gmailLink(m.threadId)} target="_blank" rel="noopener noreferrer" className="icon-btn h-7 w-7 shrink-0" aria-label="Open in Gmail">
                            <ExternalLink size={13} />
                          </a>
                        </div>
                        <p className="mt-1 text-sm text-parchment-dim">{m.summary}</p>
                        {(m.action || m.due) && (
                          <p className="mt-1 text-xs text-gold">
                            {m.action}
                            {m.due ? `${m.action ? " · " : ""}by ${prettyDate(m.due, { weekday: "short", day: "numeric", month: "short" })}` : ""}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>Nothing that needs you.</Empty>
                )}
              </div>
            )}
          </div>
        )}
      </Panel>

      <Panel eyebrow="From your mail" title="Schedule changes" tone="oxblood">
        {!digest ? (
          <Empty>Once your mail is read, class cancellations, reschedules, extra sessions and deadlines show up here for you to apply.</Empty>
        ) : !open.length ? (
          <Empty>No schedule changes in your mail.</Empty>
        ) : (
          <ul className="space-y-3">
            {open.map((s) => {
              const Icon = ICON[s.kind];
              const mail = digest.mails.find((m) => m.id === s.mailId);
              return (
                <li key={s.id} className="border-b border-parchment/10 pb-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gold">
                    <Icon size={12} /> {VERB[s.kind]}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold">{describe(s, blocks)}</p>
                  <p className="mt-0.5 text-xs text-parchment-dim">{s.reason}</p>
                  {mail && <p className="mt-0.5 truncate text-[11px] italic text-parchment-muted">“{mail.subject}”</p>}
                  <div className="mt-2 flex gap-2">
                    <button className="btn-gold min-h-[32px] px-3 py-1 text-xs" onClick={() => apply(s)}>
                      <Check size={13} /> Apply
                    </button>
                    <button className="btn-ghost min-h-[32px] px-3 py-1 text-xs" onClick={() => mark(s.id, "dismissed")}>
                      <X size={13} /> Dismiss
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-[11px] leading-relaxed text-parchment-muted">Suggestions come from the AI reading your mail. Nothing changes until you press Apply; check the date against the email first.</p>
      </Panel>
    </div>
  );
}

/** Which mail to read and how far back. Lives in Command › Settings (and shows here before the first setup). */
export function MailSettings({ onSaved }: { onSaved?: (s: GmailSettings) => void }) {
  const [settings, setSettings] = useLocal<GmailSettings>(GMAIL_SETTINGS, DEFAULT_SETTINGS);
  const [draft, setDraft] = useState<GmailSettings>(settings);
  const [saved, setSaved] = useState(false);
  useEffect(() => setDraft(settings), [settings]);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const next = { ...draft, days: Math.max(1, Math.min(30, Number(draft.days) || 7)) };
        setSettings(next);
        onSaved?.(next);
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }}
    >
      {!builtInClientId() && (
        <label className="block">
          <span className="eyebrow">Google OAuth client ID</span>
          <input className="input mt-1 font-mono text-xs" spellCheck={false} autoComplete="off" placeholder="1234…apps.googleusercontent.com" value={draft.clientId} onChange={(e) => setDraft({ ...draft, clientId: e.target.value })} />
          <span className="mt-1 block text-[11px] text-parchment-muted">From Google Cloud → APIs &amp; Services → Credentials (type: Web application). The site owner can also set it once for everyone.</span>
        </label>
      )}
      <label className="block">
        <span className="eyebrow">College email domain (optional)</span>
        <input className="input mt-1" placeholder="e.g. nls.ac.in" value={draft.domain} onChange={(e) => setDraft({ ...draft, domain: e.target.value.replace(/^@/, "") })} />
        <span className="mt-1 block text-[11px] text-parchment-muted">Google will only offer accounts on this domain when you connect.</span>
      </label>
      <label className="block">
        <span className="eyebrow">Only mail matching (optional Gmail search)</span>
        <input className="input mt-1" placeholder="e.g. from:(@nls.ac.in) OR label:college" value={draft.filter} onChange={(e) => setDraft({ ...draft, filter: e.target.value })} />
      </label>
      <label className="block">
        <span className="eyebrow">Look back (days)</span>
        <input className="input mt-1 w-24" type="number" min={1} max={30} value={draft.days} onChange={(e) => setDraft({ ...draft, days: Number(e.target.value) })} />
      </label>
      <p className="text-[11px] text-parchment-muted">
        Search used: <code className="font-mono">{searchQuery(draft)}</code>
      </p>
      <div className="flex items-center gap-3">
        <button className="btn-gold" disabled={!builtInClientId() && !draft.clientId.trim()}>
          Save mail settings
        </button>
        {saved && <span className="font-sans text-[13px] font-semibold">Saved</span>}
      </div>
    </form>
  );
}
