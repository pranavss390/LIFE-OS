"use client";

import { Bell, CalendarPlus, CalendarX, Check, EyeOff, ExternalLink, Loader2, LogOut, Mail, MoveRight, RefreshCw, Settings2, Sparkles, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { KeyBox } from "@/components/ai/KeyBox";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { AiError, geminiModels, saveGeminiCfg, useAiConfig } from "@/lib/ai";
import {
  applySuggestion,
  AUTO_KINDS,
  builtInClientId,
  DEFAULT_SETTINGS,
  fetchMail,
  GMAIL_SETTINGS,
  GMAIL_STATE,
  mailCount,
  MAX_MAILS,
  MIN_MAILS,
  gmailAddress,
  hasToken,
  searchQuery,
  signInGmail,
  signOutGmail,
  stillRelevant,
  suggestionKey,
  summarise,
  undoSuggestion,
  type Digest,
  mailKind,
  type MailKind,
  type MailNote,
  type GmailSettings,
  type Suggestion,
} from "@/lib/gmail";
import { prettyDate, type Block } from "@/lib/plan";
import { REMIND_DAYS, reminderFor, reminderId, type TermEvent } from "@/components/command/termCore";
import { MailReminder, useReminderStore } from "./MailReminder";
import { cn, formatTime12 } from "@/lib/utils";

/** Local-only storage (not synced, not in backups), for mail-derived data. */
function useLocal<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setV((initial && typeof initial === "object" ? { ...initial, ...JSON.parse(raw) } : JSON.parse(raw)) as T);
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

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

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
  const [blocks, setBlocks] = useLocalStorage<Block[]>("schedule", []);
  const [events, setEvents] = useLocalStorage<TermEvent[]>("term-events", []);
  const store = useReminderStore();
  // days before, per suggested date; missing or -1 = no reminder
  const [remindDays, setRemindDays] = useState<Record<string, number>>({});
  const [remindEmail, setRemindEmail] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [showHidden, setShowHidden] = useState(false);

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
      const d = await summarise(mails, blocks, account, settings);
      // keep earlier decisions (applied, undone, dismissed) on changes that come back again
      const seen = new Map((digest?.suggestions ?? []).filter((s) => s.status).map((s) => [suggestionKey(s), s]));
      d.suggestions = d.suggestions.map((s) => {
        const old = seen.get(suggestionKey(s));
        return old ? { ...s, status: old.status, auto: old.auto, undo: old.undo } : s;
      });
      // auto-add: class changes from mail meant for this student go straight into the schedule
      let bs = blocks;
      const added: string[] = [];
      if (settings.autoAdd) {
        const forMe = new Set(d.mails.filter((m) => m.forMe !== false).map((m) => m.id));
        d.suggestions = d.suggestions.map((s) => {
          if (s.status || !AUTO_KINDS.includes(s.kind) || !forMe.has(s.mailId) || !stillRelevant(s, bs)) return s;
          try {
            const r = applySuggestion(s, bs, events);
            bs = r.blocks;
            added.push(r.done);
            return { ...s, status: "applied" as const, auto: true, undo: r.undo };
          } catch {
            return s;
          }
        });
        if (bs !== blocks) setBlocks(bs);
      }
      setDigest(d);
      if (added.length) setNote(added.length === 1 ? added[0] : `Put ${added.length} class changes in your schedule.`);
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
      const days = remindDays[s.id] ?? -1;
      const added = r.events.find((e) => e.id === r.undo.addedEvent);
      const event = added && days >= 0 && store.isPro ? { ...added, remind: { days, alert: true, email: store.canEmail && !!remindEmail[s.id] } } : null;
      if (r.events !== events) setEvents(event ? r.events.map((e) => (e.id === event.id ? event : e)) : r.events);
      const reminder = event && reminderFor(event);
      if (reminder) void store.put(reminder);
      if (digest) setDigest({ ...digest, suggestions: digest.suggestions.map((x) => (x.id === s.id ? { ...x, status: "applied", undo: r.undo } : x)) });
      setNote(reminder ? `${r.done} Reminder set.` : r.done);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't apply that.");
    }
  };

  const undo = (s: Suggestion) => {
    const r = undoSuggestion(s, blocks, events);
    if (s.undo?.addedEvent) store.remove(reminderId(s.undo.addedEvent));
    if (r.blocks !== blocks) setBlocks(r.blocks);
    if (r.events !== events) setEvents(r.events);
    // dismissed, so the next check doesn't put it back
    if (digest) setDigest({ ...digest, suggestions: digest.suggestions.map((x) => (x.id === s.id ? { ...x, status: "dismissed", auto: false, undo: undefined } : x)) });
    setNote("Undone. Your schedule is back as it was for that class.");
  };

  const disconnect = async () => {
    await signOutGmail();
    setDigest(null);
    setNote("Disconnected and cleared the saved summaries from this browser.");
  };

  if (!ready) return <div />;

  const mine = (id: string) => !settings.onlyMine || digest?.mails.find((m) => m.id === id)?.forMe !== false;
  const open = (digest?.suggestions ?? []).filter((s) => !s.status && mine(s.mailId) && stillRelevant(s, blocks));
  const applied = (digest?.suggestions ?? []).filter((s) => s.status === "applied" && s.undo && Object.keys(s.undo).length > 0);
  // Relevant: notices and events meant for this student. Everything else sits behind one link.
  const hiddenWhy = (m: MailNote) => (settings.onlyMine && m.forMe === false ? `For ${m.audience || "others"}` : mailKind(m) === "chatter" ? "Student chatter" : mailKind(m) === "promo" ? "Spam or promo" : "");
  const RANK: Record<MailKind, number> = { notice: 0, event: 1, chatter: 2, promo: 3 };
  const sorted = [...(digest?.mails ?? [])].sort((a, b) => Number(!!hiddenWhy(a)) - Number(!!hiddenWhy(b)) || RANK[mailKind(a)] - RANK[mailKind(b)] || Number(b.important) - Number(a.important) || b.date.localeCompare(a.date));
  const relevant = sorted.filter((m) => !hiddenWhy(m));
  const hidden = sorted.filter((m) => hiddenWhy(m));
  const shown = showHidden ? sorted : relevant;
  const hiddenLabel = (() => {
    const n = (k: string) => hidden.filter((m) => hiddenWhy(m) === k).length;
    const parts = [n("Student chatter") && `${n("Student chatter")} student chatter`, n("Spam or promo") && `${n("Spam or promo")} spam`, hidden.length - n("Student chatter") - n("Spam or promo") && `${hidden.length - n("Student chatter") - n("Spam or promo")} for others`].filter(Boolean);
    return parts.join(", ");
  })();
  const gmailLink = (threadId: string) => `https://mail.google.com/mail/?authuser=${encodeURIComponent(digest?.account ?? "")}#all/${threadId}`;

  return (
    <div className="grid items-start gap-x-16 gap-y-14 xl:grid-cols-[1.5fr_1fr]">
      <Panel
        eyebrow={digest?.account ? `College mail · ${digest.account}` : "College mail"}
        icon={Mail}
        title={digest ? "This week in your inbox" : "Summarise your college mail"}
        action={
          <div className="flex items-center gap-1">
            <a href="#settings" className="icon-btn" aria-label="Mail settings" title="Mail settings">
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
        {!digest && (
          <p className="mb-5 max-w-[40em] text-[17px] leading-snug text-parchment-dim">
            For invited testers only, for now. Google turns away any account that is not on our test list. You also need your own free AI key, and your mail goes from this browser to that AI service to be summarised.
          </p>
        )}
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
              <p className="text-[19px] leading-relaxed text-parchment-dim">
                Connect the Google account you use for college. Sepra reads up to {mailCount(settings)} of your newest emails from the last {settings.days} days (read-only), summarises it with your AI key and suggests changes to your schedule. Your mail and its summaries stay in this browser; nothing is sent to Sepra&apos;s servers.
              </p>
            )}
            {!settings.section.trim() && (
              <p className="font-sans text-xs text-parchment-dim">
                Add your section in <a href="#settings" className="underline underline-offset-2">Settings › Paper</a> so mail for other sections is left out.
              </p>
            )}
            {digest?.overview && <p className="text-[23px] leading-[1.4]">{digest.overview}</p>}
            {error && <p className=" px-3 py-2 text-sm text-parchment bg-obsidian-700/70">{error}</p>}
            {note && <p className="text-sm text-racing-500">{note}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn-gold" disabled={!!busy} onClick={run}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : digest ? <RefreshCw size={15} /> : <Sparkles size={15} />}
                {busy || (digest ? "Check again" : "Connect Gmail and summarise")}
              </button>
              {digest && <span className="font-sans text-xs text-parchment-muted">Last checked {new Date(digest.ranAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}</span>}
            </div>

            {digest && (
              <div>
                <div className="mb-4 mt-10 flex items-baseline justify-between">
                  <p className="eyebrow">
                    {plural(relevant.filter((m) => mailKind(m) === "notice").length, "notice")}, {plural(relevant.filter((m) => mailKind(m) === "event").length, "event")}, from {digest.mails.length} read
                  </p>
                  {hidden.length > 0 && (
                    <button className="inline-flex items-center gap-1 font-sans text-xs text-parchment-dim underline-offset-2 hover:underline" onClick={() => setShowHidden((v) => !v)}>
                      <EyeOff size={12} /> {showHidden ? "Hide" : "Show"} {hidden.length} hidden ({hiddenLabel})
                    </button>
                  )}
                </div>
                {shown.length ? (
                  <ul className="space-y-8">
                    {shown.map((m) => (
                      <li key={m.id} className={cn(hiddenWhy(m) && "opacity-60")}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-headline text-[26px] leading-[1.08] [overflow-wrap:anywhere]">{m.subject}</p>
                            <p className="mt-1 font-sans text-[14px] text-parchment-dim">
                              {hiddenWhy(m) ? <span className="mr-1 font-semibold text-oxblood-500">{hiddenWhy(m)}, </span> : <span className="mr-1 font-semibold">{mailKind(m) === "notice" ? "Notice" : "Event"}, </span>}
                              {m.forMe !== false && m.audience ? `${m.audience}, ` : ""}
                              {m.from}, {new Date(m.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                            </p>
                          </div>
                          <a href={gmailLink(m.threadId)} target="_blank" rel="noopener noreferrer" className="icon-btn shrink-0" aria-label="Open in Gmail">
                            <ExternalLink size={13} />
                          </a>
                        </div>
                        <p className="mt-2 text-[19px] leading-snug">{m.summary}</p>
                        {(m.action || m.due) && (
                          <p className="mt-1.5 text-[17px] font-semibold">
                            {m.action}
                            {m.due ? `${m.action ? ", " : ""}by ${prettyDate(m.due, { weekday: "short", day: "numeric", month: "short" })}` : ""}
                          </p>
                        )}
                        <MailReminder mail={m} store={store} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>Nothing that needs you{hidden.length ? `. ${hidden.length} other emails are hidden.` : "."}</Empty>
                )}
              </div>
            )}
          </div>
        )}
      </Panel>

      <Panel eyebrow="From your mail" title="Schedule changes">
        {!digest ? (
          <Empty>
            {settings.autoAdd
              ? "Once your mail is read, extra, moved and cancelled classes go straight into your schedule. Exams and deadlines wait here for your OK."
              : "Once your mail is read, class cancellations, reschedules, extra sessions and deadlines show up here for you to apply."}
          </Empty>
        ) : (
          <div className="space-y-5">
            {applied.length > 0 && (
              <div>
                <p className="eyebrow mb-2">In your schedule</p>
                <ul className="space-y-2.5">
                  {applied.map((s) => {
                    const Icon = ICON[s.kind];
                    return (
                      <li key={s.id} className="flex items-start justify-between gap-3 pb-2.5">
                        <div className="min-w-0">
                          <p className="font-sans flex items-center gap-1.5 text-[13px] font-semibold text-racing-500">
                            <Icon size={12} /> {VERB[s.kind]}, {s.auto ? "added from mail" : "applied"}
                          </p>
                          <p className="mt-1 text-[21px] leading-tight">{describe(s, blocks)}</p>
                          <p className="mt-1 text-[17px] text-parchment-dim">{s.reason}</p>
                        </div>
                        <button className="font-sans btn-ghost shrink-0" onClick={() => undo(s)}>
                          <Undo2 size={13} /> Undo
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {open.length > 0 ? (
              <div>
                {applied.length > 0 && <p className="eyebrow mb-2">Needs your OK</p>}
                <ul className="space-y-3">
                  {open.map((s) => {
                    const Icon = ICON[s.kind];
                    const mail = digest.mails.find((m) => m.id === s.mailId);
                    return (
                      <li key={s.id} className="pb-5">
                        <p className="font-sans flex items-center gap-1.5 text-[13px] font-semibold text-parchment-dim">
                          <Icon size={12} /> {VERB[s.kind]}
                        </p>
                        <p className="mt-1 text-[21px] leading-tight">{describe(s, blocks)}</p>
                        <p className="mt-1 text-[17px] text-parchment-dim">{s.reason}</p>
                        {mail && <p className="font-sans mt-0.5 truncate text-[14px] text-parchment-muted">“{mail.subject}”</p>}
                        {s.kind === "event" && store.isPro && (
                          <div className="font-sans mt-2 flex flex-wrap items-center gap-2 text-[13px] text-parchment-muted">
                            <Bell size={13} /> Remind me
                            <select
                              className="font-sans input w-auto py-1 text-[13px]"
                              aria-label={`Remind me about ${s.title}`}
                              value={remindDays[s.id] ?? -1}
                              onChange={(e) => setRemindDays({ ...remindDays, [s.id]: Number(e.target.value) })}
                            >
                              <option value={-1}>No reminder</option>
                              {REMIND_DAYS.map(([d, l]) => (
                                <option key={d} value={d}>
                                  {l}
                                </option>
                              ))}
                            </select>
                            {(remindDays[s.id] ?? -1) >= 0 && store.canEmail && (
                              <label className="flex items-center gap-1.5">
                                <input type="checkbox" checked={!!remindEmail[s.id]} onChange={(e) => setRemindEmail({ ...remindEmail, [s.id]: e.target.checked })} /> Email me too
                              </label>
                            )}
                          </div>
                        )}
                        <div className="mt-2 flex gap-2">
                          <button className="font-sans btn-gold text-[14px]" onClick={() => apply(s)}>
                            <Check size={13} /> Apply
                          </button>
                          <button className="font-sans btn-ghost text-[14px]" onClick={() => mark(s.id, "dismissed")}>
                            <X size={13} /> Dismiss
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              !applied.length && <Empty>No schedule changes in your mail.</Empty>
            )}
          </div>
        )}
        <p className="font-sans mt-4 text-[13px] leading-relaxed text-parchment-muted">
          {settings.autoAdd
            ? "The AI reads the changes from your mail, so check them against the email. Undo puts the class back as it was. Turn auto-add off in Settings › Paper."
            : "Suggestions come from the AI reading your mail. Nothing changes until you press Apply; check the date against the email first."}
        </p>
      </Panel>
    </div>
  );
}

/** Which mail to read and how far back. Lives in Settings › Paper (and shows here before the first setup). */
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
        const next = { ...draft, days: Math.max(1, Math.min(30, Number(draft.days) || 7)), max: mailCount(draft) };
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
          <span className="font-sans mt-1 block text-[13px] text-parchment-muted">From Google Cloud → APIs &amp; Services → Credentials (type: Web application). The site owner can also set it once for everyone.</span>
        </label>
      )}
      <label className="block">
        <span className="eyebrow">Your section</span>
        <input className="input mt-1 w-32" placeholder="e.g. B" value={draft.section} onChange={(e) => setDraft({ ...draft, section: e.target.value })} />
        <span className="font-sans mt-1 block text-[13px] text-parchment-muted">Mail for other sections is hidden and never changes your schedule.</span>
      </label>
      <label className="block">
        <span className="eyebrow">Anything else that decides which mail is yours (optional)</span>
        <input className="input mt-1" placeholder="e.g. 2nd year BA LLB, electives: Competition Law, Moot society" value={draft.about} onChange={(e) => setDraft({ ...draft, about: e.target.value })} />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={draft.onlyMine} onChange={(e) => setDraft({ ...draft, onlyMine: e.target.checked })} />
        <span>Only show mail meant for me</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={draft.autoAdd} onChange={(e) => setDraft({ ...draft, autoAdd: e.target.checked })} />
        <span>
          Add extra, moved and cancelled classes to my schedule automatically
          <span className="font-sans block text-[13px] text-parchment-muted">Each one can be undone. Exams and deadlines still ask first.</span>
        </span>
      </label>
      <label className="block">
        <span className="eyebrow">College email domain (optional)</span>
        <input className="input mt-1" placeholder="e.g. nls.ac.in" value={draft.domain} onChange={(e) => setDraft({ ...draft, domain: e.target.value.replace(/^@/, "") })} />
        <span className="font-sans mt-1 block text-[13px] text-parchment-muted">Google will only offer accounts on this domain when you connect.</span>
      </label>
      <label className="block">
        <span className="eyebrow">Only mail matching (optional Gmail search)</span>
        <input className="input mt-1" placeholder="e.g. from:(@nls.ac.in) OR label:college" value={draft.filter} onChange={(e) => setDraft({ ...draft, filter: e.target.value })} />
      </label>
      <label className="block">
        <span className="eyebrow">Look back (days)</span>
        <input className="input mt-1 w-24" type="number" min={1} max={30} value={draft.days} onChange={(e) => setDraft({ ...draft, days: Number(e.target.value) })} />
      </label>
      <label className="block">
        <span className="eyebrow">Emails per check</span>
        <input className="input mt-1 w-24" type="number" min={MIN_MAILS} max={MAX_MAILS} step={5} value={draft.max} onChange={(e) => setDraft({ ...draft, max: Number(e.target.value) })} />
        <span className="font-sans mt-1 block text-[13px] text-parchment-muted">The newest matching emails, {MIN_MAILS} to {MAX_MAILS}. More takes a little longer to read and summarise.</span>
      </label>
      <p className="font-sans text-[13px] text-parchment-muted">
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
